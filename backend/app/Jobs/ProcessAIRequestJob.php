<?php

namespace App\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class ProcessAIRequestJob implements ShouldQueue
{
  use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

  public int $tries = 3;
  public int $timeout = 300;

  public function __construct(private readonly string $requestId) {}

  public function handle(): void
  {
    $request = DB::table('ai_requests')->where('id', $this->requestId)->first();
    if (!$request) {
      return;
    }

    if (in_array($request->status, ['succeeded', 'blocked_moderation', 'cancelled'], true)) {
      return;
    }

    $startedAt = now();
    DB::table('ai_requests')
      ->where('id', $this->requestId)
      ->update([
        'status' => 'processing',
        'attempts' => (int) $request->attempts + 1,
        'started_at' => $startedAt,
        'updated_at' => now(),
      ]);

    $aiServiceUrl = rtrim((string) config('services.ai.url', env('AI_SERVICE_URL', 'http://ai-service:8001')), '/');
    $aiEnabled = filter_var(config('services.ai.enabled', env('AI_ENABLED', true)), FILTER_VALIDATE_BOOLEAN);

    if (!$aiEnabled || !$aiServiceUrl) {
      $this->markFailed($request, 'AI service disabled or URL not configured');
      return;
    }

    try {
      $requestPayload = $this->redactSensitiveData($this->decodeJson($request->request_payload));
      $contextPayload = $this->redactSensitiveData($this->decodeJson($request->context_payload));
      [$endpoint, $body] = $this->buildAiRequestBody($request->feature_type, $requestPayload, $contextPayload);

      $httpStart = microtime(true);
      $response = Http::timeout(130)
        ->retry(2, 3000, function ($exception, $pendingRequest) {
          return true;
        }, false)
        ->post($aiServiceUrl . $endpoint, $body);
      $elapsedMs = (int) ((microtime(true) - $httpStart) * 1000);

      if (!$response->successful()) {
        $errorMessage = 'AI service error ' . $response->status() . ': ' . mb_substr($response->body(), 0, 1000);
        if ($this->tryDeterministicFallback($request, $errorMessage, $elapsedMs)) {
          return;
        }
        $this->markFailed($request, $errorMessage, $elapsedMs);
        return;
      }

      $data = $response->json();
      $normalizedProvider = $this->normalizeProviderResponse($request->feature_type, is_array($data) ? $data : []);
      $payload = [
        'provider_response' => $normalizedProvider,
        'message' => $normalizedProvider['response'] ?? $normalizedProvider['message'] ?? null,
        'model' => $normalizedProvider['model'] ?? null,
        'tokens' => $normalizedProvider['tokens'] ?? null,
        'cached' => $normalizedProvider['cached'] ?? false,
        'fallback' => false,
      ];

      DB::table('ai_requests')
        ->where('id', $this->requestId)
        ->update([
          'status' => 'succeeded',
          'response_payload' => json_encode($payload),
          'error_message' => null,
          'completed_at' => now(),
          'updated_at' => now(),
        ]);

      if (!empty($request->usage_log_id)) {
        DB::table('ai_usage_logs')
          ->where('id', $request->usage_log_id)
          ->update([
            'was_successful' => true,
            'model_used' => $payload['model'] ?? 'ai-service',
            'response_time_ms' => $elapsedMs,
            'updated_at' => now(),
          ]);
      }
    } catch (\Throwable $e) {
      Log::warning('ProcessAIRequestJob failed', [
        'request_id' => $this->requestId,
        'error' => $e->getMessage(),
      ]);

      if ($this->tryDeterministicFallback($request, $e->getMessage())) {
        return;
      }

      $this->markFailed($request, $e->getMessage());
    }
  }

  private function markFailed(object $request, string $errorMessage, ?int $elapsedMs = null): void
  {
    DB::table('ai_requests')
      ->where('id', $this->requestId)
      ->update([
        'status' => 'failed_final',
        'error_message' => mb_substr($errorMessage, 0, 2000),
        'completed_at' => now(),
        'updated_at' => now(),
      ]);

    if (!empty($request->usage_log_id)) {
      DB::table('ai_usage_logs')
        ->where('id', $request->usage_log_id)
        ->update([
          'was_successful' => false,
          'response_time_ms' => $elapsedMs,
          'updated_at' => now(),
        ]);
    }
  }

  private function decodeJson(mixed $value): array
  {
    if (is_array($value)) {
      return $value;
    }

    if (!is_string($value) || trim($value) === '') {
      return [];
    }

    $decoded = json_decode($value, true);
    return is_array($decoded) ? $decoded : [];
  }

  private function redactSensitiveData(array $data): array
  {
    $sensitiveKeys = [
      'password',
      'password_confirmation',
      'token',
      'access_token',
      'refresh_token',
      'authorization',
      'secret',
      'api_key',
      'openrouter_api_key',
      'email',
      'ip_address',
      'user_agent',
      'phone',
      'address',
    ];

    $redacted = [];
    foreach ($data as $key => $value) {
      $normalizedKey = strtolower((string) $key);
      if (in_array($normalizedKey, $sensitiveKeys, true)) {
        $redacted[$key] = '[REDACTED]';
        continue;
      }

      if (is_array($value)) {
        $redacted[$key] = $this->redactSensitiveData($value);
        continue;
      }

      if (is_string($value)) {
        $redacted[$key] = $this->redactSensitiveText($value);
        continue;
      }

      $redacted[$key] = $value;
    }

    return $redacted;
  }

  private function redactSensitiveText(string $text): string
  {
    $redacted = $text;
    $redacted = preg_replace('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', '[REDACTED_EMAIL]', $redacted) ?? $redacted;
    $redacted = preg_replace('/\b(?:\d{1,3}\.){3}\d{1,3}\b/', '[REDACTED_IP]', $redacted) ?? $redacted;
    $redacted = preg_replace('/\b(?:\+?62|0)\d{8,13}\b/', '[REDACTED_PHONE]', $redacted) ?? $redacted;

    return $redacted;
  }

  private function normalizeProviderResponse(string $featureType, array $data): array
  {
    // For quiz generation, enforce strict JSON structure to avoid unsafe/ambiguous parsing.
    if ($featureType === 'quiz_generator') {
      $raw = $data['response'] ?? $data['message'] ?? null;
      if (!is_string($raw) || trim($raw) === '') {
        throw new \RuntimeException('Invalid quiz response: missing JSON payload');
      }

      $decoded = json_decode($raw, true);
      if (!is_array($decoded) || !isset($decoded['questions']) || !is_array($decoded['questions'])) {
        throw new \RuntimeException('Invalid quiz response: malformed questions schema');
      }

      $questions = [];
      foreach ($decoded['questions'] as $item) {
        if (!is_array($item)) {
          continue;
        }

        $question = trim((string) ($item['question'] ?? ''));
        if ($question === '') {
          continue;
        }

        $options = [];
        if (isset($item['options']) && is_array($item['options'])) {
          $options = array_values(array_map(fn($v) => (string) $v, $item['options']));
        }

        $questions[] = [
          'question' => $question,
          'options' => $options,
          'correct_answer' => (string) ($item['correct_answer'] ?? ''),
          'explanation' => (string) ($item['explanation'] ?? ''),
        ];
      }

      if (empty($questions)) {
        throw new \RuntimeException('Invalid quiz response: no valid questions generated');
      }

      return array_merge($data, [
        'questions' => $questions,
      ]);
    }

    return $data;
  }

  private function tryDeterministicFallback(object $request, string $reason, ?int $elapsedMs = null): bool
  {
    $fallback = $this->buildDeterministicFallbackPayload($request->feature_type, $this->decodeJson($request->request_payload));
    if ($fallback === null) {
      return false;
    }

    $payload = [
      'provider_response' => $fallback,
      'message' => $fallback['message'] ?? null,
      'model' => 'deterministic-fallback',
      'tokens' => null,
      'cached' => false,
      'fallback' => true,
      'fallback_reason' => mb_substr($reason, 0, 500),
    ];

    DB::table('ai_requests')
      ->where('id', $this->requestId)
      ->update([
        'status' => 'succeeded',
        'response_payload' => json_encode($payload),
        'error_message' => null,
        'completed_at' => now(),
        'updated_at' => now(),
      ]);

    if (!empty($request->usage_log_id)) {
      DB::table('ai_usage_logs')
        ->where('id', $request->usage_log_id)
        ->update([
          'was_successful' => true,
          'model_used' => 'deterministic-fallback',
          'response_time_ms' => $elapsedMs,
          'context_metadata' => json_encode([
            'fallback' => true,
            'reason' => mb_substr($reason, 0, 500),
          ]),
          'updated_at' => now(),
        ]);
    }

    return true;
  }

  private function buildDeterministicFallbackPayload(string $featureType, array $requestPayload): ?array
  {
    return match ($featureType) {
      'quiz_generator' => [
        'topic' => (string) ($requestPayload['topic'] ?? 'Topik umum'),
        'difficulty' => (string) ($requestPayload['difficulty'] ?? 'medium'),
        'questions' => [
          [
            'question' => 'Jelaskan konsep inti dari topik ini dengan kata-kata Anda sendiri.',
            'options' => [],
            'correct_answer' => '',
            'explanation' => 'Gunakan contoh nyata untuk menunjukkan pemahaman konsep.',
          ],
        ],
        'message' => 'LLM tidak tersedia. Sistem memberikan fallback quiz berbasis template aman.',
      ],
      'content_generator' => [
        'content' => 'LLM tidak tersedia. Silakan gunakan outline pembelajaran standar: tujuan, konsep kunci, contoh, latihan, refleksi.',
        'message' => 'Fallback konten deterministik digunakan karena layanan AI tidak tersedia.',
      ],
      'concept_explanation' => [
        'explanation' => 'Layanan AI sedang tidak tersedia. Pelajari konsep dari definisi, rumus/aturan, lalu latihan bertahap dari mudah ke sulit.',
        'message' => 'Fallback penjelasan deterministik digunakan.',
      ],
      'practice_questions' => [
        'problem' => 'Buat 3 soal latihan mandiri dari materi terakhir yang dipelajari dan jelaskan langkah penyelesaiannya.',
        'hints' => ['Identifikasi konsep utama.', 'Tulis langkah penyelesaian.', 'Periksa kembali hasil.'],
        'message' => 'Fallback latihan deterministik digunakan.',
      ],
      'study_planner', 'study_help', 'auto_grading' => [
        'message' => 'Layanan AI tidak tersedia. Gunakan panduan belajar standar: tentukan tujuan, pecah materi per sesi, latihan, evaluasi.',
      ],
      default => null,
    };
  }

  private function buildAiRequestBody(string $featureType, array $payload, array $context): array
  {
    return match ($featureType) {
      'quiz_generator' => [
        '/api/v1/ai/generate-quiz',
        [
          'topic' => $payload['topic'] ?? '',
          'num_questions' => (int) ($payload['num_questions'] ?? 5),
          'difficulty' => $payload['difficulty'] ?? 'medium',
          'question_type' => 'multiple_choice',
          'context' => $context['guided_context'] ?? null,
        ],
      ],
      'content_generator' => [
        '/api/v1/ai/generate-content',
        [
          'topic' => $payload['topic'] ?? '',
          'content_type' => $this->mapContentType((string) ($payload['content_type'] ?? 'summary')),
          'target_level' => $payload['level'] ?? 'intermediate',
          'additional_instructions' => $payload['additional_instructions'] ?? null,
        ],
      ],
      'concept_explanation' => [
        '/api/v1/ai/explain-concept',
        [
          'concept' => $payload['concept'] ?? '',
          'level' => $payload['detail_level'] ?? 'intermediate',
        ],
      ],
      'auto_grading' => [
        '/api/v1/ai/study-help',
        [
          'question' => $this->buildSubmissionPrompt($payload),
          'course_context' => $context['guided_context'] ?? null,
        ],
      ],
      'practice_questions' => [
        '/api/v1/ai/study-help',
        [
          'question' => sprintf(
            'Buat latihan soal %s untuk topik %s beserta petunjuk pengerjaan.',
            $payload['difficulty'] ?? 'medium',
            $payload['subject'] ?? 'umum'
          ),
          'course_context' => $context['guided_context'] ?? null,
        ],
      ],
      'study_planner' => [
        '/api/v1/ai/study-help',
        [
          'question' => sprintf(
            'Berikan tips belajar untuk mata pelajaran %s dengan gaya belajar %s.',
            $payload['subject'] ?? 'umum',
            $payload['learning_style'] ?? 'visual'
          ),
          'course_context' => $context['guided_context'] ?? null,
        ],
      ],
      'study_help' => [
        '/api/v1/ai/study-help',
        [
          'question' => $payload['prompt'] ?? '',
          'course_context' => $context['guided_context'] ?? null,
        ],
      ],
      default => throw new \RuntimeException('Unsupported AI feature type: ' . $featureType),
    };
  }

  private function mapContentType(string $type): string
  {
    return match ($type) {
      'lesson', 'explanation' => 'study_guide',
      'activity', 'discussion' => 'examples',
      default => 'summary',
    };
  }

  private function buildSubmissionPrompt(array $payload): string
  {
    $submissions = $payload['submissions'] ?? [];
    if (!is_array($submissions) || empty($submissions)) {
      return 'Berikan kerangka penilaian tugas siswa secara objektif.';
    }

    $snippet = [];
    foreach (array_slice($submissions, 0, 10) as $item) {
      $name = $item['student_name'] ?? 'Siswa';
      $content = mb_substr((string) ($item['content'] ?? ''), 0, 400);
      $snippet[] = "- {$name}: {$content}";
    }

    return "Analisis submission berikut dan berikan rekomendasi penilaian, kekuatan, serta area perbaikan:\n" . implode("\n", $snippet);
  }
}
