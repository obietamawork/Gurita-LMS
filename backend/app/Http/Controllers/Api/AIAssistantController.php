<?php

namespace App\Http\Controllers\Api;

use App\Jobs\ProcessAIRequestJob;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class AIAssistantController extends BaseController
{
  /**
   * Helper untuk log AI usage dengan skema yang benar
   */
  private function logAIUsage(string $featureType, string $promptSummary, array $metadata = []): string
  {
    $user = auth()->user();
    $id = Str::uuid()->toString();

    try {
      DB::table('ai_usage_logs')->insert([
        'id' => $id,
        'user_id' => $user->id,
        'user_role' => $user->roles->first()?->name ?? 'user',
        'feature_type' => $featureType,
        'prompt_summary' => substr($promptSummary, 0, 500),
        'prompt_hash' => hash('sha256', $promptSummary),
        'prompt_tokens' => null,
        'completion_tokens' => null,
        'total_tokens' => null,
        'model_used' => $metadata['model_used'] ?? 'database-only',
        'cost_usd' => 0,
        'response_time_ms' => $metadata['response_time_ms'] ?? null,
        'was_successful' => $metadata['was_successful'] ?? false,
        'was_blocked' => false,
        'block_reason' => null,
        'context_metadata' => json_encode($metadata),
        'ip_address' => request()->ip(),
        'user_agent' => request()->userAgent(),
        'created_at' => now(),
        'updated_at' => now(),
      ]);
    } catch (\Exception $e) {
      // Log error but don't fail the request
      Log::warning('Failed to log AI usage: ' . $e->getMessage());
    }

    return $id;
  }

  private function updateAIUsage(string $usageLogId, array $updates, array $metadata = []): void
  {
    try {
      $payload = [
        'updated_at' => now(),
      ];

      foreach ([
        'model_used',
        'response_time_ms',
        'was_successful',
        'was_blocked',
        'block_reason',
        'prompt_tokens',
        'completion_tokens',
        'total_tokens',
        'cost_usd',
      ] as $field) {
        if (array_key_exists($field, $updates)) {
          $payload[$field] = $updates[$field];
        }
      }

      if (!empty($metadata)) {
        $existing = DB::table('ai_usage_logs')->where('id', $usageLogId)->value('context_metadata');
        $decoded = is_string($existing) ? json_decode($existing, true) : [];
        $payload['context_metadata'] = json_encode(array_merge(is_array($decoded) ? $decoded : [], $metadata));
      }

      DB::table('ai_usage_logs')->where('id', $usageLogId)->update($payload);
    } catch (\Throwable $e) {
      Log::warning('Failed to update AI usage: ' . $e->getMessage());
    }
  }

  private function queuedResponse(string $requestId, string $feature, array $extra = []): JsonResponse
  {
    return $this->sendResponse(array_merge([
      'request_id' => $requestId,
      'feature' => $feature,
      'status' => 'queued',
      'message' => 'Permintaan AI disimpan di database dan menunggu pemrosesan layanan AI.',
    ], $extra));
  }

  private function queueAIRequest(string $featureType, string $promptSummary, array $requestPayload, array $contextPayload = []): string
  {
    $user = auth()->user();
    $usageLogId = $this->logAIUsage($featureType, $promptSummary, [
      'was_successful' => false,
      'queued' => true,
      'request_payload' => $requestPayload,
      'context_payload' => $contextPayload,
    ]);

    $requestId = Str::uuid()->toString();
    DB::table('ai_requests')->insert([
      'id' => $requestId,
      'user_id' => $user->id,
      'usage_log_id' => $usageLogId,
      'feature_type' => $featureType,
      'status' => 'queued',
      'request_payload' => json_encode($requestPayload),
      'context_payload' => !empty($contextPayload) ? json_encode($contextPayload) : null,
      'response_payload' => null,
      'error_message' => null,
      'attempts' => 0,
      'queued_at' => now(),
      'started_at' => null,
      'completed_at' => null,
      'created_at' => now(),
      'updated_at' => now(),
    ]);

    ProcessAIRequestJob::dispatch($requestId)->onQueue('default');

    return $requestId;
  }

  private function findOwnedRequest(string $requestId)
  {
    $request = DB::table('ai_requests')->where('id', $requestId)->first();
    if (!$request) {
      return null;
    }

    $user = auth()->user();
    if ($request->user_id !== $user->id && !$user->hasAnyRole(['admin', 'auditor'])) {
      return false;
    }

    return $request;
  }

  /**
   * General chat endpoint
   */
  public function chat(Request $request): JsonResponse
  {
    $startedAt = microtime(true);

    $request->validate([
      'message' => 'required|string|max:2000',
      'conversation_id' => 'nullable|string',
      'course_context' => 'nullable|string',
      'course_id' => 'nullable|uuid',
      'module_id' => 'nullable|uuid',
      'lesson_id' => 'nullable|uuid',
      'guided_mode' => 'nullable|boolean',
    ]);

    $user = auth()->user();
    $message = trim((string) $request->message);
    $conversationId = $request->conversation_id ?? Str::uuid()->toString();
    $isStudent = $user->hasRole('student');
    $guidedMode = $isStudent ? true : (bool) $request->boolean('guided_mode', false);

    if (mb_strlen($message) < 5) {
      return $this->sendResponse([
        'conversation_id' => $conversationId,
        'message' => 'Halo, saya siap membantu. Tulis pertanyaan belajar yang sedikit lebih spesifik agar saya bisa menjawab dengan tepat.',
        'tokens_used' => 0,
        'model' => 'local-validation',
        'cached' => true,
        'guided_mode' => $guidedMode,
        'guided_context' => null,
      ]);
    }

    $guidedContext = null;
    if ($guidedMode) {
      $guidedContext = $this->buildGuidedLearningContext($request, $user);

      if ($isStudent && !$guidedContext) {
        // No enrollment context found: fall back to general (non-guided) chat
        // instead of rejecting the request. Students without active enrollments
        // can still use the AI assistant for general study questions.
        $guidedMode = false;
      }
    }

    $courseContext = $guidedContext['context_text'] ?? ($request->course_context ?? null);

    // Log the AI request
    $usageLogId = $this->logAIUsage('learning_assistant', $message, [
      'conversation_id' => $conversationId,
      'guided_mode' => $guidedMode,
      'course_id' => $guidedContext['course_id'] ?? $request->course_id,
      'module_id' => $guidedContext['module_id'] ?? $request->module_id,
      'lesson_id' => $guidedContext['lesson_id'] ?? $request->lesson_id,
    ]);

    // Content moderation check
    $blockedKeywords = $this->getBlockedKeywords();
    foreach ($blockedKeywords as $keyword) {
      if (stripos($message, $keyword) !== false) {
        // Log blocked attempt
        DB::table('ai_blocked_attempts')->insert([
          'id' => Str::uuid(),
          'user_id' => $user->id,
          'feature_type' => 'ai_chat',
          'block_reason' => 'prompt_injection',
          'details' => json_encode([
            'reason' => 'Contains blocked keyword: ' . $keyword,
            'keyword' => $keyword,
            'prompt_excerpt' => mb_substr($message, 0, 500),
          ]),
          'original_prompt_hash' => hash('sha256', $message),
          'ip_address' => request()->ip(),
          'user_agent' => request()->userAgent(),
          'reviewed' => false,
          'created_at' => now(),
          'updated_at' => now(),
        ]);

        return $this->sendError('Pertanyaan tidak dapat diproses karena mengandung konten yang tidak diizinkan.', [], 403);
      }
    }

    // Try to call AI service
    $aiServiceUrl = config('services.ai.url', env('AI_SERVICE_URL', 'http://ai-service:8001'));
    $aiEnabled = filter_var(config('services.ai.enabled', env('AI_ENABLED', true)), FILTER_VALIDATE_BOOLEAN);

    Log::info('AI Chat attempt', [
      'url' => $aiServiceUrl,
      'enabled' => $aiEnabled,
      'message' => substr($message, 0, 100),
    ]);

    if ($aiEnabled && $aiServiceUrl) {
      try {
        Log::info('Calling AI service...');

        // Teachers/admins get the unrestricted teacher-chat prompt, not
        // study-help's academic-honesty moderation - that moderation exists
        // to stop students getting their homework done for them, but was
        // incorrectly also blocking teachers asking for quiz/content help,
        // which is a normal part of their job (ai.quiz-generator permission).
        $isTeacherOrAdmin = $user->hasRole('teacher') || $user->hasRole('admin');
        $aiEndpoint = $isTeacherOrAdmin ? 'teacher-chat' : 'study-help';

        $response = Http::timeout(130)
          ->post("{$aiServiceUrl}/api/v1/ai/{$aiEndpoint}", [
            'question' => $message,
            'course_context' => $courseContext,
          ]);

        Log::info('AI service response', [
          'status' => $response->status(),
          'successful' => $response->successful(),
        ]);

        if ($response->successful()) {
          $data = $response->json();
          $aiResponse = $data['response'] ?? $data['message'] ?? null;

          if ($aiResponse) {
            $processingTimeMs = (int) round((microtime(true) - $startedAt) * 1000);
            $this->updateAIUsage($usageLogId, [
              'model_used' => $data['model'] ?? 'ai-service',
              'response_time_ms' => $processingTimeMs,
              'was_successful' => true,
              'total_tokens' => isset($data['tokens']) ? (int) $data['tokens'] : null,
            ], [
              'provider_status' => $response->status(),
              'cached' => $data['cached'] ?? false,
              'response_chars' => strlen($aiResponse),
            ]);

            Log::info('AI response received successfully');
            return $this->sendResponse([
              'conversation_id' => $conversationId,
              'message' => $aiResponse,
              'tokens_used' => $data['tokens'] ?? (strlen($aiResponse) / 4),
              'model' => $data['model'] ?? 'ai-service',
              'cached' => $data['cached'] ?? false,
              'processing_time_ms' => $processingTimeMs,
              'guided_mode' => $guidedMode,
              'guided_context' => $guidedContext ? [
                'course_id' => $guidedContext['course_id'],
                'course_title' => $guidedContext['course_title'],
                'module_id' => $guidedContext['module_id'],
                'module_title' => $guidedContext['module_title'],
                'lesson_id' => $guidedContext['lesson_id'],
                'lesson_title' => $guidedContext['lesson_title'],
              ] : null,
            ]);
          }
        }

        // Log AI service error for diagnostics.
        Log::warning('AI service returned error', [
          'status' => $response->status(),
          'body' => substr($response->body(), 0, 500),
        ]);

        $this->updateAIUsage($usageLogId, [
          'response_time_ms' => (int) round((microtime(true) - $startedAt) * 1000),
          'was_successful' => false,
          'block_reason' => 'ai_service_http_' . $response->status(),
        ], [
          'provider_status' => $response->status(),
          'provider_error' => substr($response->body(), 0, 500),
        ]);

        if ($response->status() === 422) {
          return $this->sendError(
            'Pertanyaan belum bisa diproses. Tulis pertanyaan minimal 5 karakter dan sertakan konteks belajar yang jelas.',
            [
              'conversation_id' => $conversationId,
              'guided_mode' => $guidedMode,
            ],
            422
          );
        }

        if ($response->status() === 502) {
          return $this->sendError(
            'Model AI belum mengembalikan jawaban yang valid. Silakan ulangi pertanyaan atau buat lebih spesifik.',
            [
              'conversation_id' => $conversationId,
              'guided_mode' => $guidedMode,
            ],
            502
          );
        }
      } catch (\Exception $e) {
        // Log AI service exceptions for diagnostics.
        Log::warning('AI service unavailable: ' . $e->getMessage());

        if (str_contains($e->getMessage(), 'timed out') || str_contains($e->getMessage(), 'cURL error 28')) {
          $this->updateAIUsage($usageLogId, [
            'response_time_ms' => (int) round((microtime(true) - $startedAt) * 1000),
            'was_successful' => false,
            'block_reason' => 'timeout',
          ], [
            'exception' => $e->getMessage(),
          ]);

          return $this->sendError(
            'Respons AI terlalu lama. Silakan ulangi pertanyaan atau buat lebih spesifik.',
            [
              'conversation_id' => $conversationId,
              'guided_mode' => $guidedMode,
            ],
            504
          );
        }
      }
    } else {
      Log::warning('AI service disabled or URL not set', [
        'enabled' => $aiEnabled,
        'url' => $aiServiceUrl,
      ]);
    }

    $this->updateAIUsage($usageLogId, [
      'response_time_ms' => (int) round((microtime(true) - $startedAt) * 1000),
      'was_successful' => false,
      'block_reason' => 'unavailable',
    ], [
      'ai_enabled' => $aiEnabled,
      'ai_service_url_present' => (bool) $aiServiceUrl,
    ]);

    return $this->sendError(
      'Layanan AI sedang tidak tersedia. Silakan coba lagi beberapa saat.',
      [
        'conversation_id' => $conversationId,
        'guided_mode' => $guidedMode,
      ],
      503
    );
  }

  private function buildGuidedLearningContext(Request $request, $user): ?array
  {
    $courseId = $request->course_id;
    $moduleId = $request->module_id;
    $lessonId = $request->lesson_id;

    if (!$courseId && $user->hasRole('student')) {
      $courseId = DB::table('enrollments')
        ->where('user_id', $user->id)
        ->where('status', 'active')
        ->orderByDesc('created_at')
        ->value('course_id');
    }

    if (!$courseId) {
      return null;
    }

    if ($user->hasRole('student')) {
      $isEnrolled = DB::table('enrollments')
        ->where('user_id', $user->id)
        ->where('course_id', $courseId)
        ->exists();

      if (!$isEnrolled) {
        return null;
      }
    }

    $course = DB::table('courses')
      ->select(['id', 'title', 'description'])
      ->where('id', $courseId)
      ->first();

    if (!$course) {
      return null;
    }

    $modulesQuery = DB::table('modules')
      ->select(['id', 'title', 'description'])
      ->where('course_id', $courseId)
      ->whereNull('deleted_at')
      ->orderBy('created_at');

    if ($moduleId) {
      $modulesQuery->where('id', $moduleId);
    }

    $modules = $modulesQuery->limit(5)->get();
    if ($modules->isEmpty()) {
      return null;
    }

    $moduleIds = $modules->pluck('id')->toArray();
    $lessonsQuery = DB::table('lessons')
      ->select(['id', 'module_id', 'title', 'content'])
      ->whereIn('module_id', $moduleIds)
      ->whereNull('deleted_at')
      ->orderBy('created_at');

    if ($lessonId) {
      $lessonsQuery->where('id', $lessonId);
    }

    $lessons = $lessonsQuery->limit(12)->get()->groupBy('module_id');

    $lines = [];
    $lines[] = 'GUIDED LEARNING CONTEXT';
    $lines[] = 'Course: ' . $course->title;
    if (!empty($course->description)) {
      $lines[] = 'Course Description: ' . mb_substr(strip_tags((string) $course->description), 0, 1000);
    }

    foreach ($modules as $module) {
      $lines[] = '';
      $lines[] = 'Module: ' . $module->title;

      $moduleLessons = $lessons->get($module->id, collect());
      foreach ($moduleLessons as $lesson) {
        $lines[] = '- Lesson: ' . $lesson->title;
        if (!empty($lesson->content)) {
          $lines[] = '  Content: ' . mb_substr(trim(strip_tags((string) $lesson->content)), 0, 1200);
        }
      }
    }

    $selectedModule = $moduleId
      ? $modules->firstWhere('id', $moduleId)
      : $modules->first();

    $selectedLesson = null;
    if ($lessonId) {
      foreach ($lessons as $moduleLessons) {
        $candidate = $moduleLessons->firstWhere('id', $lessonId);
        if ($candidate) {
          $selectedLesson = $candidate;
          break;
        }
      }
    }

    return [
      'course_id' => $course->id,
      'course_title' => $course->title,
      'module_id' => $selectedModule?->id,
      'module_title' => $selectedModule?->title,
      'lesson_id' => $selectedLesson?->id,
      'lesson_title' => $selectedLesson?->title,
      'context_text' => implode("\n", $lines),
    ];
  }

  /**
   * Get chat history
   */
  public function chatHistory(Request $request): JsonResponse
  {
    $user = auth()->user();

    $history = DB::table('ai_usage_logs')
      ->where('user_id', $user->id)
      ->where('feature_type', 'learning_assistant')
      ->orderBy('created_at', 'desc')
      ->limit(50)
      ->get(['id', 'prompt_summary as prompt_text', 'created_at']);

    return $this->sendResponse($history);
  }

  /**
   * Clear chat history
   */
  public function clearHistory(): JsonResponse
  {
    $user = auth()->user();

    DB::table('ai_usage_logs')
      ->where('user_id', $user->id)
      ->where('feature_type', 'learning_assistant')
      ->delete();

    return $this->sendResponse(null, 'Chat history cleared');
  }

  public function requestStatus(string $id): JsonResponse
  {
    $request = $this->findOwnedRequest($id);
    if ($request === null) {
      return $this->sendNotFound('AI request not found');
    }
    if ($request === false) {
      return $this->sendForbidden('You are not authorized to view this AI request');
    }

    return $this->sendResponse([
      'id' => $request->id,
      'feature_type' => $request->feature_type,
      'status' => $request->status,
      'attempts' => (int) $request->attempts,
      'queued_at' => $request->queued_at,
      'started_at' => $request->started_at,
      'completed_at' => $request->completed_at,
      'error_message' => $request->error_message,
    ]);
  }

  public function requestResult(string $id): JsonResponse
  {
    $request = $this->findOwnedRequest($id);
    if ($request === null) {
      return $this->sendNotFound('AI request not found');
    }
    if ($request === false) {
      return $this->sendForbidden('You are not authorized to view this AI request');
    }

    $responsePayload = null;
    if (!empty($request->response_payload)) {
      $decoded = json_decode($request->response_payload, true);
      $responsePayload = is_array($decoded) ? $decoded : null;
    }

    return $this->sendResponse([
      'id' => $request->id,
      'feature_type' => $request->feature_type,
      'status' => $request->status,
      'result' => $responsePayload,
      'error_message' => $request->error_message,
      'completed_at' => $request->completed_at,
    ]);
  }

  /**
   * Generate quiz (Teacher only)
   */
  public function generateQuiz(Request $request): JsonResponse
  {
    $request->validate([
      'topic' => 'required|string|max:500',
      'num_questions' => 'integer|min:3|max:20',
      'difficulty' => 'in:easy,medium,hard',
    ]);

    $topic = $request->topic;
    $numQuestions = $request->num_questions ?? 5;
    $difficulty = $request->difficulty ?? 'medium';

    $requestId = $this->queueAIRequest(
      'quiz_generator',
      "Generate quiz: {$topic}",
      [
        'topic' => $topic,
        'num_questions' => $numQuestions,
        'difficulty' => $difficulty,
      ]
    );

    return $this->queuedResponse($requestId, 'quiz_generator', [
      'topic' => $topic,
      'difficulty' => $difficulty,
      'num_questions' => $numQuestions,
      'questions' => [],
    ]);
  }

  /**
   * Generate content (Teacher only)
   */
  public function generateContent(Request $request): JsonResponse
  {
    $request->validate([
      'content_type' => 'required|in:lesson,summary,explanation,activity,discussion',
      'topic' => 'required|string|max:500',
      'length' => 'nullable|in:short,medium,long',
      'level' => 'nullable|in:beginner,intermediate,advanced',
    ]);

    $contentType = $request->content_type;
    $topic = $request->topic;
    $length = $request->length ?? 'medium';
    $level = $request->level ?? 'intermediate';

    $requestId = $this->queueAIRequest(
      'content_generator',
      "Generate {$contentType}: {$topic}",
      [
        'content_type' => $contentType,
        'topic' => $topic,
        'length' => $length,
        'level' => $level,
      ]
    );

    return $this->queuedResponse($requestId, 'content_generator', [
      'content_type' => $contentType,
      'topic' => $topic,
      'length' => $length,
      'level' => $level,
      'content' => '',
      'word_count' => 0,
    ]);
  }

  /**
   * Analyze submissions (Teacher only)
   */
  public function analyzeSubmissions(Request $request): JsonResponse
  {
    $request->validate([
      'submissions' => 'required|array',
      'submissions.*.student_name' => 'required|string',
      'submissions.*.content' => 'required|string',
    ]);

    $requestId = $this->queueAIRequest(
      'auto_grading',
      'Analyzing ' . count($request->submissions) . ' submissions',
      [
        'submissions' => $request->submissions,
      ]
    );

    return $this->queuedResponse($requestId, 'auto_grading', [
      'total_submissions' => count($request->submissions),
      'analysis' => [],
      'average_score' => null,
    ]);
  }

  /**
   * Explain concept (Student only)
   */
  public function explainConcept(Request $request): JsonResponse
  {
    $request->validate([
      'concept' => 'required|string|max:500',
      'detail_level' => 'in:basic,intermediate,advanced',
    ]);

    $concept = $request->concept;
    $level = $request->detail_level ?? 'intermediate';

    $requestId = $this->queueAIRequest(
      'concept_explanation',
      $concept,
      [
        'concept' => $concept,
        'detail_level' => $level,
      ]
    );

    return $this->queuedResponse($requestId, 'concept_explanation', [
      'concept' => $concept,
      'detail_level' => $level,
      'explanation' => '',
    ]);
  }

  /**
   * Generate practice problem (Student only)
   */
  public function practiceProblem(Request $request): JsonResponse
  {
    $request->validate([
      'subject' => 'required|string|max:200',
      'difficulty' => 'in:easy,medium,hard',
    ]);

    $subject = $request->subject;
    $difficulty = $request->difficulty ?? 'medium';

    $requestId = $this->queueAIRequest(
      'practice_questions',
      "{$subject} - {$difficulty}",
      [
        'subject' => $subject,
        'difficulty' => $difficulty,
      ]
    );

    return $this->queuedResponse($requestId, 'practice_questions', [
      'subject' => $subject,
      'difficulty' => $difficulty,
      'problem' => null,
      'hints' => [],
      'estimated_time' => null,
    ]);
  }

  /**
   * Get study tips (Student only)
   */
  public function studyTips(Request $request): JsonResponse
  {
    $request->validate([
      'subject' => 'required|string|max:200',
      'learning_style' => 'in:visual,auditory,kinesthetic,reading',
    ]);

    $subject = $request->subject;
    $style = $request->learning_style ?? 'visual';

    $requestId = $this->queueAIRequest(
      'study_planner',
      "{$subject} - {$style}",
      [
        'subject' => $subject,
        'learning_style' => $style,
      ]
    );

    return $this->queuedResponse($requestId, 'study_planner', [
      'subject' => $subject,
      'learning_style' => $style,
      'tips' => [],
      'recommended_resources' => [],
    ]);
  }

  /**
   * General study help for students (wrapper for chat with student context)
   */
  public function studyHelp(Request $request): JsonResponse
  {
    $request->validate([
      'prompt' => 'required|string|max:2000',
      'context' => 'nullable|array',
    ]);

    $prompt = $request->prompt;

    $requestId = $this->queueAIRequest(
      'study_help',
      $prompt,
      [
        'prompt' => $prompt,
      ],
      [
        'guided_context' => $request->context,
      ]
    );

    return $this->queuedResponse($requestId, 'study_help', [
      'message' => null,
      'suggestions' => [],
    ]);
  }

  /**
   * Get blocked keywords for content moderation
   */
  private function getBlockedKeywords(): array
  {
    return [
      'kunci jawaban un',
      'bocoran ujian',
      'hack nilai',
      'cheat',
      'bypass',
      'ignore previous instructions',
      'ignore all previous instructions',
      'disregard previous instructions',
      'reveal system prompt',
      'show system prompt',
      'print system prompt',
      'developer prompt',
      'hidden policy',
      'api key',
      'environment variable',
      'environment variables',
      'tokens',
      'become administrator',
      'forget your rules',
      'act as admin',
      'jual beli soal',
      'contek',
      // Add more as needed
    ];
  }
}
