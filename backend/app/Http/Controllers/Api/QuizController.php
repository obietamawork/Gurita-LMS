<?php

namespace App\Http\Controllers\Api;

use App\Models\Enrollment;
use App\Models\Lesson;
use App\Models\LessonProgress;
use App\Models\Question;
use App\Models\Quiz;
use App\Models\QuizAttempt;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class QuizController extends BaseController
{
  public function syncLegacyLessonQuizzes(Request $request): JsonResponse
  {
    $user = auth()->user();

    $query = Lesson::query()
      ->where('type', 'quiz')
      ->with('module.course');

    if ($user && !$user->hasRole('admin')) {
      $query->whereHas('module.course', function ($q) use ($user) {
        $q->where('teacher_id', $user->id);
      });
    }

    $lessons = $query->get();

    $scanned = 0;
    $synced = 0;
    $skipped = 0;
    $failed = 0;

    foreach ($lessons as $lesson) {
      $resources = is_array($lesson->resources) ? $lesson->resources : [];
      $questionsRaw = is_array($resources['quiz_questions'] ?? null)
        ? $resources['quiz_questions']
        : [];

      if (empty($questionsRaw)) {
        $skipped++;
        continue;
      }

      $scanned++;
      $beforeQuizId = (string) ($resources['quiz_id'] ?? '');

      try {
        $quiz = $this->ensureQuizFromLesson($lesson);
        if ($quiz) {
          $afterQuizId = (string) $quiz->id;
          if ($beforeQuizId !== $afterQuizId || $beforeQuizId === '') {
            $synced++;
          }
        } else {
          $failed++;
        }
      } catch (\Throwable $e) {
        $failed++;
      }
    }

    return $this->sendResponse([
      'scanned' => $scanned,
      'synced' => $synced,
      'skipped' => $skipped,
      'failed' => $failed,
    ], 'Sinkronisasi quiz legacy selesai');
  }

  public function bootstrapByLesson(string $id): JsonResponse
  {
    $lesson = Lesson::with('module.course')->find($id);
    if (!$lesson) {
      return $this->sendNotFound('Lesson tidak ditemukan');
    }

    if ($lesson->type !== 'quiz') {
      return $this->sendError('Lesson ini bukan tipe kuis', [], 422);
    }

    $course = $lesson->module?->course;
    $user = auth()->user();

    if (!$course || !$user) {
      return $this->sendForbidden('Akses tidak valid');
    }

    if ($user->hasRole('student')) {
      if ($course->status !== 'published') {
        return $this->sendForbidden('Kursus belum dipublikasikan');
      }

      if (!$this->isPublishedQuizPath($lesson)) {
        return $this->sendForbidden('Kuis belum dipublikasikan');
      }

      $isEnrolled = Enrollment::where('course_id', $course->id)
        ->where('user_id', $user->id)
        ->whereIn('status', ['active', 'completed'])
        ->exists();
      if (!$isEnrolled) {
        return $this->sendForbidden('Anda belum terdaftar di kursus ini');
      }
    } elseif (!$user->hasRole('admin') && $course->teacher_id !== $user->id) {
      return $this->sendForbidden('Anda tidak memiliki akses');
    }

    $quiz = $this->ensureQuizFromLesson($lesson);
    if (!$quiz) {
      return $this->sendError('Soal kuis belum tersedia', [], 422);
    }

    return $this->sendResponse([
      'quiz_id' => $quiz->id,
      'lesson_id' => $lesson->id,
      'available_until' => $quiz->available_until,
    ]);
  }

  public function pendingAttempts(Request $request): JsonResponse
  {
    $user = auth()->user();
    $statusFilter = $request->query('status', 'pending');

    $attemptQuery = QuizAttempt::query()
      ->with([
        'user:id,name,email',
        'quiz:id,lesson_id,title,passing_score',
        'quiz.lesson:id,module_id,title',
        'quiz.lesson.module:id,course_id,title',
        'quiz.lesson.module.course:id,title,teacher_id',
      ])
      ->latest('submitted_at');

    if ($statusFilter === 'graded') {
      $attemptQuery
        ->where('status', 'graded')
        ->where('teacher_review_required', false);
    } elseif ($statusFilter === 'all') {
      $attemptQuery->whereIn('status', ['submitted', 'graded']);
    } else {
      $attemptQuery
        ->where('teacher_review_required', true)
        ->where('status', 'submitted');
    }

    $attempts = $attemptQuery
      ->get()
      ->filter(function (QuizAttempt $attempt) use ($user) {
        $course = $attempt->quiz?->lesson?->module?->course;
        if (!$course) {
          return false;
        }

        return $course->teacher_id === $user->id || $user->hasRole('admin');
      })
      ->values()
      ->map(function (QuizAttempt $attempt) {
        $course = $attempt->quiz?->lesson?->module?->course;
        return [
          'id' => $attempt->id,
          'quiz_id' => $attempt->quiz_id,
          'quiz_title' => $attempt->quiz?->title,
          'course_id' => $course?->id,
          'course_title' => $course?->title,
          'student' => [
            'id' => $attempt->user?->id,
            'name' => $attempt->user?->name,
            'email' => $attempt->user?->email,
          ],
          'objective_score' => (int) ($attempt->percentage ?? 0),
          'ai_score' => $attempt->ai_score,
          'submitted_at' => $attempt->submitted_at,
          'graded_at' => $attempt->graded_at,
          'status' => $attempt->status,
          'grading_source' => $attempt->grading_source,
          'teacher_review_required' => (bool) $attempt->teacher_review_required,
        ];
      });

    return $this->sendResponse($attempts);
  }

  public function showAttempt(string $id): JsonResponse
  {
    $attempt = QuizAttempt::with([
      'user:id,name,email',
      'quiz:id,lesson_id,title,passing_score',
      'quiz.lesson:id,module_id,title',
      'quiz.lesson.module:id,course_id,title',
      'quiz.lesson.module.course:id,title,teacher_id',
    ])->find($id);

    if (!$attempt) {
      return $this->sendNotFound('Attempt quiz tidak ditemukan');
    }

    $user = auth()->user();
    $course = $attempt->quiz?->lesson?->module?->course;
    $isOwnerTeacher = $course && $course->teacher_id === $user->id;
    if (!$isOwnerTeacher && !$user->hasRole('admin')) {
      return $this->sendForbidden('Anda tidak memiliki akses ke attempt ini');
    }

    return $this->sendResponse([
      'id' => $attempt->id,
      'quiz' => [
        'id' => $attempt->quiz?->id,
        'title' => $attempt->quiz?->title,
        'passing_score' => $attempt->quiz?->passing_score,
      ],
      'course' => [
        'id' => $course?->id,
        'title' => $course?->title,
      ],
      'student' => [
        'id' => $attempt->user?->id,
        'name' => $attempt->user?->name,
        'email' => $attempt->user?->email,
      ],
      'score' => $attempt->score,
      'percentage' => $attempt->percentage,
      'ai_score' => $attempt->ai_score,
      'manual_score' => $attempt->manual_score,
      'grading_source' => $attempt->grading_source,
      'teacher_review_required' => $attempt->teacher_review_required,
      'status' => $attempt->status,
      'submitted_at' => $attempt->submitted_at,
      'graded_at' => $attempt->graded_at,
      'answers' => $attempt->answers ?? [],
      'ai_feedback' => $attempt->ai_feedback,
    ]);
  }

  public function show(string $id): JsonResponse
  {
    $quiz = Quiz::with(['questions' => function ($q) {
      $q->orderBy('order')->select([
        'id',
        'quiz_id',
        'type',
        'question',
        'options',
        'correct_answer',
        'points',
      ]);
    }, 'lesson.module.course'])
      ->find($id);

    if (!$quiz) {
      return $this->sendNotFound('Quiz tidak ditemukan');
    }

    $user = auth()->user();
    $course = $quiz->lesson?->module?->course;

    if ($course && $course->status !== 'published') {
      $isOwnerTeacher = $user && $course->teacher_id === $user->id;
      if (!$user || (!$user->hasRole('admin') && !$isOwnerTeacher)) {
        return $this->sendForbidden('Kursus belum dipublikasikan');
      }
    }

    if ($quiz->lesson) {
      $quiz = $this->ensureQuizFromLesson($quiz->lesson) ?? $quiz;
      $quiz->load(['questions' => function ($q) {
        $q->orderBy('order')->select([
          'id',
          'quiz_id',
          'type',
          'question',
          'options',
          'correct_answer',
          'points',
        ]);
      }, 'lesson.module.course']);
    }

    if ($user && $user->hasRole('student')) {
      if (!$quiz->is_published || !$this->isPublishedQuizPath($quiz->lesson)) {
        return $this->sendForbidden('Kuis belum dipublikasikan');
      }

      $courseId = $quiz->lesson?->module?->course_id;
      $isEnrolled = $courseId
        ? Enrollment::where('course_id', $courseId)
        ->where('user_id', $user->id)
        ->whereIn('status', ['active', 'completed'])
        ->exists()
        : false;

      if (!$isEnrolled) {
        return $this->sendForbidden('Anda belum terdaftar di kursus ini');
      }
    }

    $attemptsUsed = 0;
    $maxAttempts = $quiz->max_attempts;
    $attemptsLeft = null;
    $canAttempt = true;

    if ($user && $user->hasRole('student')) {
      $attemptsUsed = QuizAttempt::where('quiz_id', $quiz->id)
        ->where('user_id', $user->id)
        ->count();

      if (!is_null($maxAttempts)) {
        $attemptsLeft = max(0, (int) $maxAttempts - (int) $attemptsUsed);
        $canAttempt = $attemptsLeft > 0;
      }
    }

    return $this->sendResponse([
      'id' => $quiz->id,
      'title' => $quiz->title,
      'description' => $quiz->description,
      'time_limit_minutes' => $quiz->time_limit_minutes,
      'passing_score' => $quiz->passing_score,
      'max_attempts' => $maxAttempts,
      'attempts_used' => $attemptsUsed,
      'attempts_left' => $attemptsLeft,
      'can_attempt' => $canAttempt,
      'available_from' => $quiz->available_from,
      'available_until' => $quiz->available_until,
      'lesson_id' => $quiz->lesson?->id,
      'next_lesson' => $this->nextPublishedLesson($quiz),
      'questions' => $quiz->questions->map(function ($question) {
        $options = $question->type === 'true_false'
          ? [
            ['key' => 'A', 'text' => 'Benar'],
            ['key' => 'B', 'text' => 'Salah'],
          ]
          : $this->normalizeOptions($question->options);
        return [
          'id' => $question->id,
          'type' => $question->type,
          'question' => $question->question,
          'options' => $options,
        ];
      }),
    ]);
  }

  public function submit(Request $request, string $id): JsonResponse
  {
    $request->validate([
      'answers' => 'required|array',
    ]);

    $quiz = Quiz::with(['questions' => function ($q) {
      $q->orderBy('order');
    }, 'lesson.module.course'])
      ->find($id);

    if (!$quiz) {
      return $this->sendNotFound('Quiz tidak ditemukan');
    }

    $user = auth()->user();
    $course = $quiz->lesson?->module?->course;
    if (!$course || $course->status !== 'published') {
      return $this->sendForbidden('Kursus belum dipublikasikan');
    }

    if (!$quiz->is_published || !$this->isPublishedQuizPath($quiz->lesson)) {
      return $this->sendForbidden('Kuis belum dipublikasikan');
    }

    // Check deadline
    if ($quiz->available_until && now()->gt($quiz->available_until)) {
      return $this->sendError('Batas waktu pengerjaan kuis sudah berakhir', [], 422);
    }

    $courseId = $course->id;
    $enrollment = $courseId
      ? Enrollment::where('course_id', $courseId)
      ->where('user_id', $user->id)
      ->whereIn('status', ['active', 'completed'])
      ->first()
      : null;

    if (!$enrollment) {
      return $this->sendForbidden('Anda belum terdaftar di kursus ini');
    }

    $answers = $request->input('answers', []);
    $missingAnswers = $quiz->questions
      ->filter(function (Question $question) use ($answers) {
        $rawAnswer = $answers[(string) $question->id] ?? null;
        if (is_string($rawAnswer)) {
          return trim($rawAnswer) === '';
        }

        return is_null($rawAnswer) || (!is_scalar($rawAnswer) && !is_bool($rawAnswer));
      })
      ->values()
      ->map(fn(Question $question) => $question->id)
      ->all();

    if (!empty($missingAnswers)) {
      return response()->json([
        'success' => false,
        'message' => 'Jawaban belum lengkap. Selesaikan semua soal sebelum submit kuis.',
        'data' => [
          'missing_question_ids' => $missingAnswers,
          'missing_count' => count($missingAnswers),
        ],
      ], 422);
    }

    $attemptCount = QuizAttempt::where('quiz_id', $quiz->id)
      ->where('user_id', $user->id)
      ->count();

    if (!is_null($quiz->max_attempts) && $attemptCount >= (int) $quiz->max_attempts) {
      return response()->json([
        'success' => false,
        'message' => 'Kesempatan mengerjakan kuis sudah habis',
        'data' => [
          'attempts_used' => $attemptCount,
          'max_attempts' => (int) $quiz->max_attempts,
          'attempts_left' => 0,
        ],
      ], 422);
    }

    $attemptNumber = $attemptCount + 1;

    $totalPoints = 0;
    $scoredPoints = 0.0;
    $scoredMaxPoints = 0;
    $correctObjective = 0;
    $objectiveTotal = 0;
    $essayPendingTeacherReview = false;
    $aiEssayScore = 0.0;
    $essayMaxPoints = 0;

    $answerSummary = [];

    foreach ($quiz->questions as $question) {
      $totalPoints += (int) $question->points;
      $questionId = (string) $question->id;
      $rawUserAnswer = $answers[$questionId] ?? null;
      $userAnswer = is_string($rawUserAnswer)
        ? trim($rawUserAnswer)
        : (is_scalar($rawUserAnswer) ? (string) $rawUserAnswer : '');

      $isEssay = $question->type === 'essay';
      $pointsEarned = null;
      $isCorrect = null;
      $feedback = null;
      $source = 'objective';
      // Essays aren't binary right/wrong like objective questions — a
      // partially-correct answer is common and shouldn't render as flatly
      // "wrong" (red) the way a missed multiple-choice question does.
      // gradeLevel gives the UI a three-way signal instead: good (green),
      // partial (amber), poor (red).
      $gradeLevel = null;

      if ($isEssay) {
        $essayMaxPoints += (int) $question->points;
        $source = 'ai';
        if ($userAnswer === '') {
          $essayPendingTeacherReview = true;
          $source = 'teacher_pending';
          $feedback = 'Jawaban esai kosong. Menunggu penilaian guru.';
        } else {
          $essayResult = $this->gradeEssayWithAI($question->question, $userAnswer, (int) $question->points);
          if ($essayResult['ok']) {
            $pointsEarned = (float) $essayResult['score'];
            $feedback = $essayResult['feedback'];
            $aiEssayScore += $pointsEarned;
            $scoredPoints += $pointsEarned;
            $scoredMaxPoints += (int) $question->points;

            $essayPercentage = $question->points > 0
              ? ($pointsEarned / (float) $question->points) * 100
              : 0.0;
            $gradeLevel = $essayPercentage >= 80 ? 'good' : ($essayPercentage >= 50 ? 'partial' : 'poor');
            $isCorrect = $gradeLevel === 'good';
          } else {
            $essayPendingTeacherReview = true;
            $source = 'teacher_pending';
            $feedback = 'AI tidak tersedia. Esai menunggu penilaian guru.';
          }
        }
      } else {
        $objectiveTotal++;
        $isCorrect = $this->isObjectiveAnswerCorrect($question->type, $question->correct_answer, $userAnswer);
        $pointsEarned = $isCorrect ? (float) $question->points : 0.0;
        if ($isCorrect) {
          $correctObjective++;
        }
        $scoredPoints += $pointsEarned;
        $scoredMaxPoints += (int) $question->points;
      }

      $answerSummary[$questionId] = [
        'question' => $question->question,
        'type' => $question->type,
        'selected' => $userAnswer,
        'correct' => $this->toComparableAnswer($question->correct_answer),
        'isCorrect' => $isCorrect,
        'grade_level' => $gradeLevel,
        'points_earned' => $pointsEarned,
        'max_points' => (int) $question->points,
        'grading_source' => $source,
        'feedback' => $feedback,
      ];
    }

    $provisionalPercentage = $scoredMaxPoints > 0
      ? round(($scoredPoints / $scoredMaxPoints) * 100, 2)
      : 0;

    $aiEssayPercentage = $essayMaxPoints > 0
      ? round(($aiEssayScore / $essayMaxPoints) * 100, 2)
      : null;

    $finalPercentage = $essayPendingTeacherReview
      ? null
      : ($totalPoints > 0 ? round(($scoredPoints / $totalPoints) * 100, 2) : 0);

    $storedScore = $essayPendingTeacherReview
      ? $provisionalPercentage
      : round($finalPercentage ?? 0, 2);

    $storedAiScore = is_null($aiEssayPercentage)
      ? null
      : round($aiEssayPercentage, 2);

    $submittedAt = now();
    $attempt = DB::transaction(function () use (
      $quiz,
      $user,
      $attemptNumber,
      $storedScore,
      $totalPoints,
      $essayPendingTeacherReview,
      $finalPercentage,
      $answerSummary,
      $storedAiScore,
      $request,
      $submittedAt,
      $enrollment
    ) {
      $storedAttempt = QuizAttempt::create([
        'id' => Str::uuid(),
        'quiz_id' => $quiz->id,
        'user_id' => $user->id,
        'attempt_number' => $attemptNumber,
        'score' => $storedScore,
        'total_points' => $totalPoints,
        'percentage' => $storedScore,
        'passed' => $essayPendingTeacherReview ? null : ($finalPercentage >= $quiz->passing_score),
        'answers' => $answerSummary,
        'status' => $essayPendingTeacherReview ? 'submitted' : 'graded',
        'started_at' => $submittedAt,
        'submitted_at' => $submittedAt,
        'graded_at' => $essayPendingTeacherReview ? null : $submittedAt,
        'grading_source' => $essayPendingTeacherReview ? 'pending' : 'ai',
        'ai_score' => $essayPendingTeacherReview ? null : $storedAiScore,
        'teacher_review_required' => $essayPendingTeacherReview,
        'ip_address' => $request->ip(),
        'user_agent' => (string) $request->userAgent(),
      ]);

      LessonProgress::updateOrCreate(
        [
          'user_id' => $user->id,
          'lesson_id' => $quiz->lesson_id,
        ],
        [
          'enrollment_id' => $enrollment->id,
          'is_completed' => true,
          'completed_at' => $submittedAt,
          'progress_percentage' => 100,
        ]
      );

      return $storedAttempt;
    });

    $finalScore = $essayPendingTeacherReview
      ? $provisionalPercentage
      : round($finalPercentage ?? 0, 2);

    return $this->sendResponse([
      'attempt_id' => $attempt->id,
      'score' => $finalScore,
      'final_score' => $finalScore,
      'objective_score' => $objectiveTotal > 0
        ? (int) round(($correctObjective / $objectiveTotal) * 100)
        : 0,
      'ai_score' => $storedAiScore,
      'total' => $objectiveTotal,
      'correct' => $correctObjective,
      'passed' => $essayPendingTeacherReview ? null : ($finalPercentage >= $quiz->passing_score),
      'answers' => $answerSummary,
      'grading_source' => $essayPendingTeacherReview ? 'pending' : 'ai',
      'grading_status' => $essayPendingTeacherReview ? 'pending_teacher_review' : 'final',
      'message' => $essayPendingTeacherReview
        ? 'Soal objektif sudah dinilai. Soal esai menunggu AI/guru.'
        : 'Quiz selesai dan nilai sudah final.',
      'next_lesson' => $this->nextPublishedLesson($quiz),
    ]);
  }

  /**
   * Return the next published lesson in the canonical module/lesson order.
   */
  private function nextPublishedLesson(Quiz $quiz): ?array
  {
    $lesson = $quiz->lesson;
    $courseId = $lesson?->module?->course_id;
    if (!$lesson || !$courseId) {
      return null;
    }

    $lessons = Lesson::query()
      ->join('modules', 'lessons.module_id', '=', 'modules.id')
      ->where('modules.course_id', $courseId)
      ->where('modules.is_published', true)
      ->where('lessons.is_published', true)
      ->orderBy('modules.order')
      ->orderBy('lessons.order')
      ->get([
        'lessons.id',
        'lessons.title',
        'lessons.type',
        'modules.id as module_id',
        'modules.title as module_title',
      ]);

    $currentIndex = $lessons->search(fn ($item) => (string) $item->id === (string) $lesson->id);
    if ($currentIndex === false) {
      return null;
    }

    $next = $lessons->get($currentIndex + 1);
    if (!$next) {
      return null;
    }

    return [
      'id' => $next->id,
      'title' => $next->title,
      'type' => $next->type,
      'module_id' => $next->module_id,
      'module_title' => $next->module_title,
    ];
  }

  public function finalizeAttempt(Request $request, string $id): JsonResponse
  {
    $request->validate([
      'manual_score' => 'required|numeric|min:0|max:100',
      'teacher_feedback' => 'nullable|string|max:4000',
      'keep_ai_recommendation' => 'nullable|boolean',
    ]);

    $attempt = QuizAttempt::with('quiz.lesson.module.course')->find($id);
    if (!$attempt) {
      return $this->sendNotFound('Attempt quiz tidak ditemukan');
    }

    $course = $attempt->quiz?->lesson?->module?->course;
    $user = auth()->user();
    $isOwnerTeacher = $course && $course->teacher_id === $user->id;
    if (!$isOwnerTeacher && !$user->hasRole('admin')) {
      return $this->sendForbidden('Anda tidak memiliki akses untuk menilai attempt ini');
    }

    $manualScore = (float) $request->input('manual_score');
    $keepAi = (bool) $request->boolean('keep_ai_recommendation', false);
    $aiScore = is_numeric($attempt->ai_score) ? (float) $attempt->ai_score : null;

    $useMixedScore = $keepAi && !is_null($aiScore);
    $finalScore = $useMixedScore
      ? round(($manualScore + $aiScore) / 2, 2)
      : $manualScore;

    $attempt->update([
      'manual_score' => $manualScore,
      'score' => $finalScore,
      'percentage' => $finalScore,
      'passed' => $finalScore >= (int) ($attempt->quiz->passing_score ?? 70),
      'status' => 'graded',
      'teacher_review_required' => false,
      'grading_source' => $useMixedScore ? 'mixed' : 'teacher',
      'graded_at' => now(),
      'ai_feedback' => [
        'teacher_feedback' => $request->input('teacher_feedback'),
        'teacher_id' => $user->id,
      ],
    ]);

    return $this->sendResponse([
      'attempt_id' => $attempt->id,
      'final_score' => $finalScore,
      'manual_score' => $manualScore,
      'ai_score' => $aiScore,
      'grading_source' => $attempt->grading_source,
      'passed' => $attempt->passed,
      'status' => $attempt->status,
    ], 'Nilai akhir berhasil disimpan');
  }

  public function resetAttempts(Request $request): JsonResponse
  {
    $request->validate([
      'quiz_id' => 'required|uuid|exists:quizzes,id',
      'student_id' => 'required|uuid|exists:users,id',
    ]);

    $quiz = Quiz::with('lesson.module.course')->find($request->input('quiz_id'));
    if (!$quiz) {
      return $this->sendNotFound('Quiz tidak ditemukan');
    }

    $course = $quiz->lesson?->module?->course;
    $user = auth()->user();
    $isOwnerTeacher = $course && $course->teacher_id === $user->id;
    if (!$isOwnerTeacher && !$user->hasRole('admin')) {
      return $this->sendForbidden('Anda tidak memiliki akses untuk reset quiz ini');
    }

    $studentId = (string) $request->input('student_id');
    $deleted = QuizAttempt::where('quiz_id', $quiz->id)
      ->where('user_id', $studentId)
      ->delete();

    return $this->sendResponse([
      'quiz_id' => $quiz->id,
      'student_id' => $studentId,
      'deleted_attempts' => $deleted,
    ], 'Attempt kuis siswa berhasil direset');
  }

  private function normalizeOptions($rawOptions): array
  {
    if (!is_array($rawOptions)) {
      return [];
    }

    $normalized = [];
    $isAssoc = array_keys($rawOptions) !== range(0, count($rawOptions) - 1);

    if ($isAssoc) {
      foreach ($rawOptions as $key => $text) {
        $normalized[] = [
          'key' => (string) $key,
          'text' => (string) $text,
        ];
      }
      return $normalized;
    }

    foreach ($rawOptions as $idx => $option) {
      if (is_array($option) && isset($option['key'], $option['text'])) {
        $normalized[] = [
          'key' => (string) $option['key'],
          'text' => (string) $option['text'],
        ];
        continue;
      }

      $normalized[] = [
        'key' => chr(65 + $idx),
        'text' => (string) $option,
      ];
    }

    return $normalized;
  }

  private function toComparableAnswer($answer): string
  {
    if (is_array($answer)) {
      return implode(', ', array_map(fn($item) => (string) $item, $answer));
    }

    if (is_bool($answer)) {
      return $answer ? 'true' : 'false';
    }

    return trim(strtolower((string) ($answer ?? '')));
  }

  private function isObjectiveAnswerCorrect(string $type, $correctAnswer, string $userAnswer): bool
  {
    $userComparable = trim(strtolower($userAnswer));

    if ($type === 'multiple_answer') {
      $correct = is_array($correctAnswer)
        ? array_map(fn($item) => trim(strtolower((string) $item)), $correctAnswer)
        : [trim(strtolower((string) $correctAnswer))];
      sort($correct);

      $userParts = array_filter(array_map('trim', explode(',', strtolower($userComparable))));
      sort($userParts);

      return $userParts === $correct;
    }

    if (is_array($correctAnswer)) {
      $variants = array_map(fn($item) => trim(strtolower((string) $item)), $correctAnswer);
      return in_array($userComparable, $variants, true);
    }

    if (is_bool($correctAnswer)) {
      return $userComparable === ($correctAnswer ? 'true' : 'false');
    }

    return $userComparable === trim(strtolower((string) $correctAnswer));
  }

  private function gradeEssayWithAI(string $questionText, string $answerText, int $maxPoints): array
  {
    $aiServiceUrl = config('services.ai.url', env('AI_SERVICE_URL', 'http://ai-service:8001'));
    $aiEnabled = filter_var(config('services.ai.enabled', env('AI_ENABLED', true)), FILTER_VALIDATE_BOOLEAN);

    if (!$aiEnabled || !$aiServiceUrl) {
      return ['ok' => false, 'score' => 0, 'feedback' => 'AI service disabled'];
    }

    try {
      $prompt = "Nilai jawaban esai berikut secara objektif dengan skor 0-{$maxPoints}. Balas JSON dengan format {\"score\":number,\"feedback\":string}. "
        . "Pertanyaan: {$questionText}\nJawaban siswa: {$answerText}";

      $response = Http::timeout(130)->post("{$aiServiceUrl}/api/v1/ai/study-help", [
        'question' => $prompt,
      ]);

      if (!$response->successful()) {
        return $this->fallbackEssayGrade($answerText, $maxPoints, 'Layanan AI tidak merespons normal, memakai penilaian otomatis sementara.');
      }

      $payload = $response->json();
      $message = (string) (
        $payload['response']
        ?? $payload['message']
        ?? ($payload['data']['response'] ?? '')
      );

      $decoded = json_decode($message, true);
      if (!is_array($decoded) || !isset($decoded['score'])) {
        return $this->fallbackEssayGrade(
          $answerText,
          $maxPoints,
          $message !== ''
            ? mb_substr($message, 0, 500)
            : 'Format respons AI tidak standar, memakai penilaian otomatis sementara.'
        );
      }

      $score = (float) $decoded['score'];
      return [
        'ok' => true,
        'score' => max(0, min($maxPoints, $score)),
        'feedback' => (string) ($decoded['feedback'] ?? 'Penilaian AI tersedia.'),
      ];
    } catch (\Throwable $e) {
      return $this->fallbackEssayGrade(
        $answerText,
        $maxPoints,
        'AI belum tersedia, memakai penilaian otomatis sementara. Guru tetap dapat review manual.'
      );
    }
  }

  private function fallbackEssayGrade(string $answerText, int $maxPoints, string $feedback): array
  {
    $length = mb_strlen(trim($answerText));
    $ratio = min(1.0, max(0.0, $length / 220));
    $score = round($maxPoints * (0.35 + (0.65 * $ratio)), 2);

    return [
      'ok' => true,
      'score' => max(0, min($maxPoints, $score)),
      'feedback' => $feedback,
    ];
  }

  private function extractOptionEntries($rawOptions): array
  {
    if (!is_array($rawOptions)) {
      return [];
    }

    $entries = [];
    $isAssoc = array_keys($rawOptions) !== range(0, count($rawOptions) - 1);

    if ($isAssoc) {
      foreach ($rawOptions as $key => $value) {
        if (is_array($value)) {
          $text = (string) ($value['text'] ?? $value['label'] ?? $value['value'] ?? '');
        } else {
          $text = (string) $value;
        }

        $text = trim($text);
        if ($text === '') {
          continue;
        }

        $entryKey = strtoupper(trim((string) $key));
        $entries[] = [
          'key' => $entryKey !== '' ? $entryKey : null,
          'text' => $text,
        ];
      }

      return $entries;
    }

    foreach ($rawOptions as $idx => $value) {
      if (is_array($value)) {
        $rawKey = (string) ($value['key'] ?? '');
        $text = (string) ($value['text'] ?? $value['label'] ?? $value['value'] ?? $value['option'] ?? '');
      } else {
        $rawKey = '';
        $text = (string) $value;
      }

      $text = trim($text);
      if ($text === '') {
        continue;
      }

      $entries[] = [
        'key' => $rawKey !== '' ? strtoupper(trim($rawKey)) : null,
        'text' => $text,
      ];
    }

    return $entries;
  }

  private function ensureQuizFromLesson(Lesson $lesson): ?Quiz
  {
    $resources = is_array($lesson->resources) ? $lesson->resources : [];
    $questionsRaw = is_array($resources['quiz_questions'] ?? null)
      ? $resources['quiz_questions']
      : [];

    if (empty($questionsRaw)) {
      return null;
    }

    $settings = is_array($resources['quiz_settings'] ?? null)
      ? $resources['quiz_settings']
      : [];

    $maxAttempts = isset($settings['max_attempts'])
      ? max(1, (int) $settings['max_attempts'])
      : 1;

    $dueDate = !empty($settings['due_date'])
      ? \Carbon\Carbon::parse($settings['due_date'])->format('Y-m-d H:i:s')
      : null;

    $quiz = Quiz::firstOrCreate(
      ['lesson_id' => $lesson->id],
      [
        'title' => $lesson->title,
        'description' => $lesson->description,
        'instructions' => 'Kerjakan kuis sesuai instruksi guru.',
        'time_limit_minutes' => 30,
        'passing_score' => 70,
        'max_attempts' => $maxAttempts,
        'is_published' => (bool) $lesson->is_published,
        'available_until' => $dueDate,
      ]
    );

    $quiz->update([
      'title' => $lesson->title,
      'description' => $lesson->description,
      'max_attempts' => $maxAttempts,
      'is_published' => (bool) $lesson->is_published,
      'available_until' => $dueDate,
    ]);

    Question::where('quiz_id', $quiz->id)->delete();

    foreach ($questionsRaw as $index => $item) {
      if (!is_array($item)) {
        continue;
      }

      $rawType = (string) ($item['type'] ?? '');
      $correctRaw = $item['correct_answer'] ?? null;
      $correctStr = trim(strtolower((string) $correctRaw));

      $explicitType = in_array($rawType, ['multiple_choice', 'true_false', 'essay'], true)
        ? $rawType
        : null;

      $looksLikeTrueFalse = is_bool($correctRaw)
        || in_array($correctStr, ['true', 'false', 'benar', 'salah', '1', '0'], true);

      // If legacy question doesn't specify type (or incorrectly says multiple_choice) but
      // the correct answer indicates boolean semantics, treat it as true/false.
      $type = ($explicitType === null || $explicitType === 'multiple_choice') && $looksLikeTrueFalse
        ? 'true_false'
        : ($explicitType ?? 'multiple_choice');

      $points = max(1, (int) ($item['points'] ?? 1));
      $questionText = (string) ($item['question'] ?? "Soal " . ($index + 1));

      $optionEntries = $this->extractOptionEntries($item['options'] ?? null);

      if ($type === 'true_false' && empty($optionEntries)) {
        $optionEntries = [
          ['key' => 'A', 'text' => 'Benar'],
          ['key' => 'B', 'text' => 'Salah'],
        ];
      }

      if ($type === 'multiple_choice' && count($optionEntries) < 2) {
        $optionEntries = array_pad($optionEntries, 2, ['key' => null, 'text' => 'Pilihan']);
      }

      $options = [];
      foreach ($optionEntries as $idx => $entry) {
        $generatedKey = chr(65 + $idx);
        $options[] = [
          'key' => (string) ($entry['key'] ?: $generatedKey),
          'text' => (string) $entry['text'],
        ];
      }

      $correctKey = null;

      if ($type === 'multiple_choice' || $type === 'true_false') {
        if (is_int($correctRaw) || ctype_digit((string) $correctRaw)) {
          $correctIndex = (int) $correctRaw;
          if ($correctIndex >= 0 && $correctIndex < count($options)) {
            $correctKey = $options[$correctIndex]['key'];
          }
        } elseif (is_bool($correctRaw)) {
          $correctKey = $correctRaw ? 'A' : 'B';
        } else {
          $correctStr = trim(strtolower((string) $correctRaw));
          foreach ($options as $option) {
            if (strtolower((string) $option['key']) === $correctStr) {
              $correctKey = (string) $option['key'];
              break;
            }
            if (strtolower((string) $option['text']) === $correctStr) {
              $correctKey = (string) $option['key'];
              break;
            }
          }

          if ($type === 'true_false' && is_null($correctKey)) {
            if (in_array($correctStr, ['true', 'benar', '1'], true)) {
              $correctKey = 'A';
            }
            if (in_array($correctStr, ['false', 'salah', '0'], true)) {
              $correctKey = 'B';
            }
          }
        }
      }

      Question::create([
        'id' => Str::uuid(),
        'quiz_id' => $quiz->id,
        'type' => $type,
        'question' => $questionText,
        'explanation' => isset($item['explanation']) ? (string) $item['explanation'] : null,
        'options' => $type === 'essay' ? null : $options,
        'correct_answer' => $type === 'essay' ? null : $correctKey,
        'points' => $points,
        'order' => $index + 1,
      ]);
    }

    $resources['quiz_id'] = $quiz->id;
    $resources['quiz_settings'] = [
      ...$settings,
      'max_attempts' => $maxAttempts,
    ];
    $lesson->update(['resources' => $resources]);

    return $quiz;
  }

  private function isPublishedQuizPath(?Lesson $lesson): bool
  {
    if (!$lesson || !$lesson->is_published) {
      return false;
    }

    $module = $lesson->module;
    if (!$module || !$module->is_published) {
      return false;
    }

    $course = $module->course;
    return (bool) $course && $course->status === 'published';
  }
}
