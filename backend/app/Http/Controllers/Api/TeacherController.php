<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Lesson;
use App\Models\LessonProgress;
use App\Models\Assignment;
use App\Models\Quiz;
use App\Models\Submission;
use App\Models\QuizAttempt;
use App\Services\ImageService;

class TeacherController extends Controller
{
  protected ImageService $imageService;

  public function __construct(ImageService $imageService)
  {
    $this->imageService = $imageService;
  }

  /**
   * Get teacher dashboard statistics
   */
  public function stats(Request $request): JsonResponse
  {
    $user = $request->user();
    $courses = Course::where('teacher_id', $user->id)
      ->get(['id', 'status']);
    $courseIds = $courses->pluck('id');

    // Count enrollments
    $totalStudents = Enrollment::whereIn('course_id', $courseIds)
      ->whereIn('status', ['active', 'completed'])
      ->count();

    // Count lessons
    $totalLessons = Lesson::whereHas('module', function ($q) use ($courseIds) {
      $q->whereIn('course_id', $courseIds);
    })->count();

    // Pending submissions
    $pendingSubmissions = Submission::whereHas('assignment', function ($q) use ($courseIds) {
      $q->whereHas('lesson', function ($l) use ($courseIds) {
        $l->whereHas('module', function ($m) use ($courseIds) {
          $m->whereIn('course_id', $courseIds);
        });
      });
    })->where('status', 'submitted')->count();

    $pendingQuizReviews = QuizAttempt::whereHas('quiz.lesson.module', function ($q) use ($courseIds) {
      $q->whereIn('course_id', $courseIds);
    })
      ->where('teacher_review_required', true)
      ->where('status', 'submitted')
      ->count();

    // Average course rating
    $averageRating = $courseIds->isEmpty()
      ? 0
      : (float) (DB::table('reviews')
        ->whereIn('course_id', $courseIds)
        ->where('is_approved', true)
        ->avg('rating') ?? 0);

    $stats = [
      'total_courses' => $courses->count(),
      'published_courses' => $courses->where('status', 'published')->count(),
      'draft_courses' => $courses->where('status', 'draft')->count(),
      'total_students' => $totalStudents,
      'total_lessons' => $totalLessons,
      'total_quizzes' => Quiz::whereHas('lesson.module', function ($q) use ($courseIds) {
        $q->whereIn('course_id', $courseIds);
      })->count(),
      'total_assignments' => Assignment::whereHas('lesson.module', function ($q) use ($courseIds) {
        $q->whereIn('course_id', $courseIds);
      })->count(),
      'average_course_rating' => round($averageRating, 1),
      'pending_submissions' => $pendingSubmissions,
      'pending_quiz_reviews' => $pendingQuizReviews,
      'unread_messages' => 0, // TODO: count messages
    ];

    return response()->json([
      'success' => true,
      'data' => $stats
    ]);
  }

  /**
   * Get teacher's courses with details
   */
  public function courses(Request $request): JsonResponse
  {
    $user = $request->user();

    $courses = Course::where('teacher_id', $user->id)
      ->withCount(['operationalEnrollments as enrollments_count'])
      ->with([
        'category:id,name',
        'department:id,name,code',
        'gradeLevel:id,name',
        'classroom:id,name',
        'classrooms:id,name',
      ])
      ->orderByDesc('updated_at')
      ->get();

    $courseIds = $courses->pluck('id');

    $totalLessonsByCourse = $courseIds->isEmpty()
      ? collect()
      : DB::table('lessons')
        ->join('modules', 'lessons.module_id', '=', 'modules.id')
        ->whereIn('modules.course_id', $courseIds)
        ->select('modules.course_id', DB::raw('COUNT(*) as lessons_count'))
        ->groupBy('modules.course_id')
        ->pluck('lessons_count', 'course_id');

    $completedByCourse = $courseIds->isEmpty()
      ? collect()
      : DB::table('lesson_progress')
        ->join('lessons', 'lesson_progress.lesson_id', '=', 'lessons.id')
        ->join('modules', 'lessons.module_id', '=', 'modules.id')
        ->join('enrollments', function ($join) {
          $join->on('enrollments.course_id', '=', 'modules.course_id')
            ->on('enrollments.user_id', '=', 'lesson_progress.user_id');
        })
        ->whereIn('modules.course_id', $courseIds)
        ->whereIn('enrollments.status', ['active', 'completed'])
        ->where('lesson_progress.is_completed', true)
        ->select('modules.course_id', DB::raw('COUNT(DISTINCT (lesson_progress.user_id, lesson_progress.lesson_id)) as completed_count'))
        ->groupBy('modules.course_id')
        ->pluck('completed_count', 'course_id');

    $pendingSubmissionsByCourse = $courseIds->isEmpty()
      ? collect()
      : DB::table('submissions')
        ->join('assignments', 'submissions.assignment_id', '=', 'assignments.id')
        ->join('lessons', 'assignments.lesson_id', '=', 'lessons.id')
        ->join('modules', 'lessons.module_id', '=', 'modules.id')
        ->whereIn('modules.course_id', $courseIds)
        ->where('submissions.status', 'submitted')
        ->select('modules.course_id', DB::raw('COUNT(*) as pending_count'))
        ->groupBy('modules.course_id')
        ->pluck('pending_count', 'course_id');

    $courses = $courses->map(function ($course) use (
      $totalLessonsByCourse,
      $completedByCourse,
      $pendingSubmissionsByCourse
    ) {
        $totalLessons = (int) ($totalLessonsByCourse[$course->id] ?? 0);
        $completedCount = (int) ($completedByCourse[$course->id] ?? 0);

        $completedCount = (int) ($completedCount ?? 0);

        $denominator = max(1, ((int) $course->enrollments_count) * max(1, $totalLessons));
        $avgProgress = ($course->enrollments_count > 0 && $totalLessons > 0)
          ? round(($completedCount / $denominator) * 100, 2)
          : 0;

        $pendingSubmissions = (int) ($pendingSubmissionsByCourse[$course->id] ?? 0);

        return [
          'id' => $course->id,
          'title' => $course->title,
          'description' => $course->short_description ?: $course->description,
          'status' => $course->status,
          'thumbnail' => $course->thumbnail,
          'category_name' => $course->category?->name,
          'department_name' => $course->department?->name,
          'department_code' => $course->department?->code,
          'grade_level_name' => $course->gradeLevel?->name,
          'classroom_name' => $course->classroom?->name,
          'classroom_names' => $course->classrooms->pluck('name')->values(),
          'enrolled_count' => $course->enrollments_count,
          'average_progress' => $avgProgress,
          'average_rating' => $course->average_rating ?? 0,
          'total_reviews' => $course->reviews_count ?? 0,
          'pending_submissions' => $pendingSubmissions,
          'created_at' => $course->created_at,
          'updated_at' => $course->updated_at,
        ];
      });

    return response()->json([
      'success' => true,
      'data' => $courses
    ]);
  }

  /**
   * Get recent activities
   */
  public function activities(Request $request): JsonResponse
  {
    $user = $request->user();
    $courseIds = Course::where('teacher_id', $user->id)->pluck('id');

    // Recent enrollments
    $enrollments = Enrollment::whereIn('course_id', $courseIds)
      ->with(['user:id,name', 'course:id,title'])
      ->orderByDesc('created_at')
      ->limit(10)
      ->get()
      ->map(function ($enrollment) {
        $studentName = $enrollment->user?->name ?? 'Siswa diarsipkan';
        $courseTitle = $enrollment->course?->title ?? 'Kursus diarsipkan';

        return [
          'id' => 'enrollment-'.$enrollment->id,
          'type' => 'enrollment',
          'message' => 'terdaftar pada kursus',
          'course_title' => $courseTitle,
          'student_name' => $studentName,
          'created_at' => $enrollment->created_at,
        ];
      });

    // Recent quiz attempts — the dashboard previously showed nothing here
    // even when students had actively taken quizzes, since only enrollment
    // events were ever reported.
    $quizAttempts = QuizAttempt::whereHas('quiz.lesson.module', function ($q) use ($courseIds) {
        $q->whereIn('course_id', $courseIds);
      })
      ->whereIn('status', ['submitted', 'graded'])
      ->with([
        'user:id,name',
        'quiz:id,lesson_id,title',
        'quiz.lesson:id,module_id',
        'quiz.lesson.module:id,course_id,title',
        'quiz.lesson.module.course:id,title',
      ])
      ->orderByDesc('submitted_at')
      ->limit(10)
      ->get()
      ->map(function ($attempt) {
        $courseTitle = $attempt->quiz?->lesson?->module?->course?->title
          ?? $attempt->quiz?->lesson?->module?->title
          ?? '-';

        return [
          'id' => 'quiz-attempt-'.$attempt->id,
          'type' => 'quiz_attempt',
          'message' => 'mengerjakan kuis "'.($attempt->quiz?->title ?? '-').'" (skor '.round((float) $attempt->percentage).'%)',
          'course_title' => $courseTitle,
          'student_name' => $attempt->user?->name ?? 'Siswa diarsipkan',
          'created_at' => $attempt->submitted_at ?? $attempt->created_at,
        ];
      });

    // Recent assignment submissions
    $submissions = Submission::whereHas('assignment.lesson.module', function ($q) use ($courseIds) {
        $q->whereIn('course_id', $courseIds);
      })
      ->whereIn('status', ['submitted', 'graded'])
      ->with([
        'user:id,name',
        'assignment:id,lesson_id,title',
        'assignment.lesson:id,module_id',
        'assignment.lesson.module:id,course_id,title',
        'assignment.lesson.module.course:id,title',
      ])
      ->orderByDesc('submitted_at')
      ->limit(10)
      ->get()
      ->map(function ($submission) {
        $courseTitle = $submission->assignment?->lesson?->module?->course?->title
          ?? $submission->assignment?->lesson?->module?->title
          ?? '-';

        return [
          'id' => 'submission-'.$submission->id,
          'type' => 'submission',
          'message' => 'mengumpulkan tugas "'.($submission->assignment?->title ?? '-').'"',
          'course_title' => $courseTitle,
          'student_name' => $submission->user?->name ?? 'Siswa diarsipkan',
          'created_at' => $submission->submitted_at ?? $submission->created_at,
        ];
      });

    $activities = $enrollments
      ->concat($quizAttempts)
      ->concat($submissions)
      ->sortByDesc('created_at')
      ->take(15)
      ->values();

    return response()->json([
      'success' => true,
      'data' => $activities
    ]);
  }

  /**
   * Get pending submissions
   */
  public function pendingSubmissions(Request $request): JsonResponse
  {
    $user = $request->user();
    $courseIds = Course::where('teacher_id', $user->id)->pluck('id');

    $submissions = Submission::whereHas('assignment', function ($q) use ($courseIds) {
      $q->whereHas('lesson', function ($l) use ($courseIds) {
        $l->whereHas('module', function ($m) use ($courseIds) {
          $m->whereIn('course_id', $courseIds);
        });
      });
    })
      ->where('status', 'submitted')
      ->with([
        'user:id,name',
        'assignment:id,lesson_id,title,max_score',
        'assignment.lesson:id,module_id',
        'assignment.lesson.module:id,course_id,title',
        'assignment.lesson.module.course:id,title',
      ])
      ->orderByDesc('submitted_at')
      ->limit(20)
      ->get()
      ->map(function ($submission) {
        $course = $submission->assignment?->lesson?->module?->course;
        $courseTitle = $submission->assignment?->lesson?->module?->course?->title
          ?? $submission->assignment?->lesson?->module?->title
          ?? '-';

        return [
          'id' => $submission->id,
          'assignment_title' => $submission->assignment->title,
          'max_score' => $submission->assignment->max_score ?? 100,
          'course_id' => $course?->id,
          'course_title' => $courseTitle,
          'student_name' => $submission->user->name,
          'content' => $submission->content,
          'files' => $submission->files,
          'submitted_at' => $submission->submitted_at,
        ];
      });

    return response()->json([
      'success' => true,
      'data' => $submissions
    ]);
  }

  /**
   * Get course-level review overview for teacher review center.
   */
  public function reviewOverview(Request $request): JsonResponse
  {
    $user = $request->user();
    $isAdmin = $user->hasRole('admin');

    $coursesQuery = Course::query()
      ->with([
        'category:id,name',
        'department:id,name,code',
        'gradeLevel:id,name',
        'classroom:id,name',
        'classrooms:id,name',
      ])
      ->withCount([
        'operationalEnrollments as enrollments_count',
        'modules',
      ])
      ->orderByDesc('updated_at');

    if (!$isAdmin) {
      $coursesQuery->where('teacher_id', $user->id);
    }

    $courses = $coursesQuery->get([
      'id',
      'title',
      'short_description',
      'description',
      'status',
      'teacher_id',
      'thumbnail',
      'category_id',
      'department_id',
      'grade_level_id',
      'classroom_id',
      'updated_at',
    ]);

    if ($courses->isEmpty()) {
      return response()->json([
        'success' => true,
        'data' => [
          'courses' => [],
          'selected_course' => null,
          'overview' => null,
        ],
      ]);
    }

    $requestedCourseId = (string) $request->query('course_id', '');
    $selectedCourse = $requestedCourseId !== ''
      ? $courses->firstWhere('id', $requestedCourseId)
      : $courses->first();

    if (!$selectedCourse) {
      return response()->json([
        'success' => false,
        'message' => 'Course not found or not owned by this teacher',
      ], 404);
    }

    $course = Course::with([
      'modules' => function ($q) {
        $q->orderBy('order')->select(['id', 'course_id', 'title', 'description', 'order', 'is_published']);
      },
      'modules.lessons' => function ($q) {
        $q->orderBy('order')->select(['id', 'module_id', 'title', 'type', 'order', 'is_published']);
      },
      'operationalEnrollments.user:id,name,email',
      'category:id,name',
      'department:id,name,code',
      'gradeLevel:id,name',
      'classroom:id,name',
      'classrooms:id,name',
    ])->find($selectedCourse->id);

    $students = $course->operationalEnrollments
      ->filter(fn($enrollment) => $enrollment->user)
      ->map(fn($enrollment) => [
        'id' => $enrollment->user->id,
        'name' => $enrollment->user->name,
        'email' => $enrollment->user->email,
        'enrollment_id' => $enrollment->id,
        'progress' => (float) ($enrollment->progress ?? 0),
      ])
      ->values();

    $studentIds = $students->pluck('id');
    $lessons = $course->modules->flatMap(fn($module) => $module->lessons);
    $lessonIds = $lessons->pluck('id');

    $assignments = $lessonIds->isEmpty()
      ? collect()
      : Assignment::whereIn('lesson_id', $lessonIds)
        ->get([
          'id',
          'lesson_id',
          'title',
          'max_score',
          'passing_score',
          'due_date',
          'allow_late_submission',
          'is_published',
        ]);

    $quizzes = $lessonIds->isEmpty()
      ? collect()
      : Quiz::whereIn('lesson_id', $lessonIds)
        ->get([
          'id',
          'lesson_id',
          'title',
          'passing_score',
          'max_attempts',
          'time_limit_minutes',
          'available_from',
          'available_until',
          'is_published',
        ]);

    $assignmentIds = $assignments->pluck('id');
    $quizIds = $quizzes->pluck('id');

    $progressSet = collect();
    if (!$lessonIds->isEmpty() && !$studentIds->isEmpty()) {
      $progressSet = LessonProgress::whereIn('lesson_id', $lessonIds)
        ->whereIn('user_id', $studentIds)
        ->where('is_completed', true)
        ->get(['lesson_id', 'user_id'])
        ->mapWithKeys(fn($row) => [$row->lesson_id . ':' . $row->user_id => true]);
    }

    $submissionsByKey = collect();
    if (!$assignmentIds->isEmpty() && !$studentIds->isEmpty()) {
      $submissionsByKey = Submission::whereIn('assignment_id', $assignmentIds)
        ->whereIn('user_id', $studentIds)
        ->orderByDesc('submitted_at')
        ->orderByDesc('created_at')
        ->get([
          'id',
          'assignment_id',
          'user_id',
          'status',
          'score',
          'feedback',
          'content',
          'files',
          'is_late',
          'late_days',
          'submitted_at',
          'graded_at',
        ])
        ->unique(fn($row) => $row->assignment_id . ':' . $row->user_id)
        ->mapWithKeys(fn($row) => [$row->assignment_id . ':' . $row->user_id => $row]);
    }

    $attemptsByKey = collect();
    if (!$quizIds->isEmpty() && !$studentIds->isEmpty()) {
      $attemptsByKey = QuizAttempt::whereIn('quiz_id', $quizIds)
        ->whereIn('user_id', $studentIds)
        ->orderByDesc('submitted_at')
        ->orderByDesc('created_at')
        ->get([
          'id',
          'quiz_id',
          'user_id',
          'status',
          'percentage',
          'score',
          'ai_score',
          'manual_score',
          'teacher_review_required',
          'started_at',
          'submitted_at',
          'graded_at',
          'time_spent_seconds',
        ])
        ->unique(fn($row) => $row->quiz_id . ':' . $row->user_id)
        ->mapWithKeys(fn($row) => [$row->quiz_id . ':' . $row->user_id => $row]);
    }

    $assignmentsByLesson = $assignments->groupBy('lesson_id');
    $quizzesByLesson = $quizzes->groupBy('lesson_id');

    $summary = [
      'students' => $students->count(),
      'modules' => $course->modules->count(),
      'lessons' => $lessons->count(),
      'assignments' => $assignments->count(),
      'quizzes' => $quizzes->count(),
      'completed_lessons' => $progressSet->count(),
      'assignment_submitted' => 0,
      'assignment_graded' => 0,
      'quiz_attempted' => 0,
      'quiz_needs_review' => 0,
      'quiz_graded' => 0,
    ];

    $buildStudentRows = function ($kind, $itemId, $lessonId = null) use ($students, $progressSet, $submissionsByKey, $attemptsByKey, &$summary) {
      return $students->map(function ($student) use ($kind, $itemId, $lessonId, $progressSet, $submissionsByKey, $attemptsByKey, &$summary) {
        $progressLessonId = $lessonId ?: $itemId;
        $completed = $progressSet->has($progressLessonId . ':' . $student['id']);

        if ($kind === 'assignment') {
          $submission = $submissionsByKey->get($itemId . ':' . $student['id']);
          $status = $submission?->status ?? 'not_submitted';

          if ($submission) {
            $summary['assignment_submitted'] += 1;
          }
          if ($status === 'graded') {
            $summary['assignment_graded'] += 1;
          }

          return [
            'student_id' => $student['id'],
            'student_name' => $student['name'],
            'status' => $status,
            'completed_lesson' => $completed,
            'score' => $submission?->score,
            'feedback' => $submission?->feedback,
            'content' => $submission?->content,
            'files' => $submission?->files,
            'submission_id' => $submission?->id,
            'is_late' => (bool) ($submission?->is_late ?? false),
            'late_days' => (int) ($submission?->late_days ?? 0),
            'submitted_at' => $submission?->submitted_at,
            'graded_at' => $submission?->graded_at,
          ];
        }

        if ($kind === 'quiz') {
          $attempt = $attemptsByKey->get($itemId . ':' . $student['id']);
          $status = $attempt?->status ?? 'not_started';

          if ($attempt) {
            $summary['quiz_attempted'] += 1;
          }
          if ($attempt?->teacher_review_required) {
            $summary['quiz_needs_review'] += 1;
          }
          if ($status === 'graded') {
            $summary['quiz_graded'] += 1;
          }

          return [
            'student_id' => $student['id'],
            'student_name' => $student['name'],
            'status' => $status,
            'completed_lesson' => $completed,
            'score' => $attempt?->percentage ?? $attempt?->score,
            'ai_score' => $attempt?->ai_score,
            'manual_score' => $attempt?->manual_score,
            'attempt_id' => $attempt?->id,
            'teacher_review_required' => (bool) ($attempt?->teacher_review_required ?? false),
            'started_at' => $attempt?->started_at,
            'submitted_at' => $attempt?->submitted_at,
            'graded_at' => $attempt?->graded_at,
            'time_spent_seconds' => $attempt?->time_spent_seconds,
          ];
        }

        return [
          'student_id' => $student['id'],
          'student_name' => $student['name'],
          'status' => $completed ? 'completed' : 'not_completed',
          'completed_lesson' => $completed,
        ];
      })->values();
    };

    $modules = $course->modules->map(function ($module) use ($assignmentsByLesson, $quizzesByLesson, $buildStudentRows) {
      $lessons = $module->lessons->map(function ($lesson) use ($assignmentsByLesson, $quizzesByLesson, $buildStudentRows) {
        $assignmentItems = ($assignmentsByLesson[$lesson->id] ?? collect())->map(fn($assignment) => [
          'id' => $assignment->id,
          'lesson_id' => $lesson->id,
          'kind' => 'assignment',
          'title' => $assignment->title,
          'is_published' => (bool) $assignment->is_published,
          'due_at' => $assignment->due_date,
          'allow_late_submission' => (bool) $assignment->allow_late_submission,
          'student_statuses' => $buildStudentRows('assignment', $assignment->id, $lesson->id),
        ])->values();

        $quizItems = ($quizzesByLesson[$lesson->id] ?? collect())->map(fn($quiz) => [
          'id' => $quiz->id,
          'lesson_id' => $lesson->id,
          'kind' => 'quiz',
          'title' => $quiz->title,
          'is_published' => (bool) $quiz->is_published,
          'time_limit_minutes' => $quiz->time_limit_minutes,
          'available_from' => $quiz->available_from,
          'due_at' => $quiz->available_until,
          'max_attempts' => $quiz->max_attempts,
          'student_statuses' => $buildStudentRows('quiz', $quiz->id, $lesson->id),
        ])->values();

        return [
          'id' => $lesson->id,
          'title' => $lesson->title,
          'type' => $lesson->type,
          'order' => $lesson->order,
          'is_published' => (bool) $lesson->is_published,
          'student_statuses' => $buildStudentRows('lesson', $lesson->id),
          'review_items' => $assignmentItems->concat($quizItems)->values(),
        ];
      })->values();

      return [
        'id' => $module->id,
        'title' => $module->title,
        'order' => $module->order,
        'is_published' => (bool) $module->is_published,
        'lessons' => $lessons,
      ];
    })->values();

    $courseRows = $courses->map(fn($courseRow) => [
      'id' => $courseRow->id,
      'title' => $courseRow->title,
      'description' => $courseRow->short_description ?: $courseRow->description,
      'status' => $courseRow->status,
      'thumbnail' => $courseRow->thumbnail,
      'category_name' => $courseRow->category?->name,
      'department_name' => $courseRow->department?->name,
      'department_code' => $courseRow->department?->code,
      'grade_level_name' => $courseRow->gradeLevel?->name,
      'classroom_name' => $courseRow->classroom?->name,
      'classroom_names' => $courseRow->classrooms->pluck('name')->values(),
      'enrolled_count' => (int) ($courseRow->enrollments_count ?? 0),
      'modules_count' => (int) ($courseRow->modules_count ?? 0),
      'updated_at' => $courseRow->updated_at,
    ])->values();

    return response()->json([
      'success' => true,
      'data' => [
        'courses' => $courseRows,
        'selected_course' => [
          'id' => $course->id,
          'title' => $course->title,
          'description' => $course->short_description ?: $course->description,
          'status' => $course->status,
          'teacher_id' => $course->teacher_id,
          'thumbnail' => $course->thumbnail,
          'category_name' => $course->category?->name,
          'department_name' => $course->department?->name,
          'department_code' => $course->department?->code,
          'grade_level_name' => $course->gradeLevel?->name,
          'classroom_name' => $course->classroom?->name,
          'classroom_names' => $course->classrooms->pluck('name')->values(),
        ],
        'overview' => [
          'summary' => $summary,
          'students' => $students,
          'modules' => $modules,
        ],
      ],
    ]);
  }

  /**
   * Show one assignment submission for a focused teacher review page.
   */
  public function showSubmission(Request $request, string $id): JsonResponse
  {
    $submission = Submission::with([
      'assignment:id,lesson_id,title,max_score,due_date,allow_late_submission',
      'assignment.lesson:id,module_id,title',
      'assignment.lesson.module:id,course_id,title',
      'assignment.lesson.module.course:id,title,teacher_id',
      'user:id,name,email',
    ])->find($id);

    if (!$submission) {
      return response()->json([
        'success' => false,
        'message' => 'Submission tidak ditemukan',
      ], 404);
    }

    $user = $request->user();
    $course = $submission->assignment?->lesson?->module?->course;
    $isOwnerTeacher = $course && (string) $course->teacher_id === (string) $user->id;
    $isAdmin = $user->hasRole('admin');

    if (!$isOwnerTeacher && !$isAdmin) {
      return response()->json([
        'success' => false,
        'message' => 'Anda tidak memiliki akses untuk melihat submission ini',
      ], 403);
    }

    return response()->json([
      'success' => true,
      'data' => [
        'id' => $submission->id,
        'status' => $submission->status,
        'score' => $submission->score,
        'feedback' => $submission->feedback,
        'content' => $submission->content,
        'files' => $submission->files,
        'is_late' => (bool) $submission->is_late,
        'late_days' => (int) $submission->late_days,
        'submitted_at' => $submission->submitted_at,
        'graded_at' => $submission->graded_at,
        'assignment' => [
          'id' => $submission->assignment?->id,
          'title' => $submission->assignment?->title,
          'max_score' => $submission->assignment?->max_score,
          'due_date' => $submission->assignment?->due_date,
          'allow_late_submission' => (bool) ($submission->assignment?->allow_late_submission ?? false),
        ],
        'lesson' => [
          'id' => $submission->assignment?->lesson?->id,
          'title' => $submission->assignment?->lesson?->title,
        ],
        'course' => [
          'id' => $course?->id,
          'title' => $course?->title,
        ],
        'student' => $submission->user ? [
          'id' => $submission->user->id,
          'name' => $submission->user->name,
          'email' => $submission->user->email,
        ] : null,
      ],
    ]);
  }

  /**
   * Grade an assignment submission directly from the teacher review center.
   */
  public function gradeSubmission(Request $request, string $id): JsonResponse
  {
    $request->validate([
      'score' => 'required|numeric|min:0',
      'feedback' => 'nullable|string|max:5000',
    ]);

    $submission = Submission::with([
      'assignment:id,lesson_id,title,max_score',
      'assignment.lesson:id,module_id,title',
      'assignment.lesson.module:id,course_id,title',
      'assignment.lesson.module.course:id,title,teacher_id',
      'user:id,name,email',
    ])->find($id);

    if (!$submission) {
      return response()->json([
        'success' => false,
        'message' => 'Submission tidak ditemukan',
      ], 404);
    }

    $user = $request->user();
    $course = $submission->assignment?->lesson?->module?->course;
    $isOwnerTeacher = $course && (string) $course->teacher_id === (string) $user->id;
    $isAdmin = $user->hasRole('admin');

    if (!$isOwnerTeacher && !$isAdmin) {
      return response()->json([
        'success' => false,
        'message' => 'Anda tidak memiliki akses untuk menilai submission ini',
      ], 403);
    }

    $maxScore = (float) ($submission->assignment?->max_score ?? 100);
    $score = min($maxScore, max(0, (float) $request->input('score')));

    $submission->grade(
      $score,
      (string) $request->input('feedback', ''),
      $user
    );

    return response()->json([
      'success' => true,
      'message' => 'Submission berhasil dinilai',
      'data' => [
        'id' => $submission->id,
        'assignment_title' => $submission->assignment?->title,
        'course_id' => $course?->id,
        'course_title' => $course?->title,
        'student' => $submission->user ? [
          'id' => $submission->user->id,
          'name' => $submission->user->name,
          'email' => $submission->user->email,
        ] : null,
        'score' => $submission->score,
        'feedback' => $submission->feedback,
        'status' => $submission->status,
        'graded_at' => $submission->graded_at,
        'graded_by' => $submission->graded_by,
      ],
    ]);
  }

  /**
   * Return an assignment submission to the student for revision.
   */
  public function returnSubmission(Request $request, string $id): JsonResponse
  {
    $request->validate([
      'feedback' => 'required|string|min:3|max:5000',
    ]);

    $submission = Submission::with([
      'assignment:id,lesson_id,title,max_score',
      'assignment.lesson:id,module_id,title',
      'assignment.lesson.module:id,course_id,title',
      'assignment.lesson.module.course:id,title,teacher_id',
      'user:id,name,email',
    ])->find($id);

    if (!$submission) {
      return response()->json([
        'success' => false,
        'message' => 'Submission tidak ditemukan',
      ], 404);
    }

    $user = $request->user();
    $course = $submission->assignment?->lesson?->module?->course;
    $isOwnerTeacher = $course && (string) $course->teacher_id === (string) $user->id;
    $isAdmin = $user->hasRole('admin');

    if (!$isOwnerTeacher && !$isAdmin) {
      return response()->json([
        'success' => false,
        'message' => 'Anda tidak memiliki akses untuk mengembalikan submission ini',
      ], 403);
    }

    $submission->update([
      'feedback' => (string) $request->input('feedback'),
      'graded_by' => $user->id,
      'graded_at' => now(),
      'status' => 'returned',
    ]);

    return response()->json([
      'success' => true,
      'message' => 'Submission dikembalikan untuk revisi',
      'data' => [
        'id' => $submission->id,
        'assignment_title' => $submission->assignment?->title,
        'course_id' => $course?->id,
        'course_title' => $course?->title,
        'student' => $submission->user ? [
          'id' => $submission->user->id,
          'name' => $submission->user->name,
          'email' => $submission->user->email,
        ] : null,
        'feedback' => $submission->feedback,
        'status' => $submission->status,
        'graded_at' => $submission->graded_at,
        'graded_by' => $submission->graded_by,
      ],
    ]);
  }

  /**
   * Upload course material (PDF, PPT, DOC, etc.)
   */
  public function uploadMaterial(Request $request): JsonResponse
  {
    $request->validate([
      'file' => 'required|file|mimes:pdf,ppt,pptx,doc,docx,jpeg,jpg,png,webp|max:51200', // 50MB max
      'course_id' => 'required|uuid|exists:courses,id',
      'module_id' => 'nullable|uuid|exists:modules,id',
    ]);

    $user = $request->user();
    $file = $request->file('file');
    $courseId = $request->course_id;

    // Verify teacher owns the course
    $course = Course::where('id', $courseId)
      ->where('teacher_id', $user->id)
      ->first();

    if (!$course) {
      return response()->json([
        'success' => false,
        'message' => 'Anda tidak memiliki akses ke course ini'
      ], 403);
    }

    $originalName = $file->getClientOriginalName();
    $mimeType = (string) $file->getMimeType();
    $isImage = str_starts_with($mimeType, 'image/');

    if ($isImage) {
      $path = $this->imageService->uploadAndCompress(
        $file,
        "materials/{$courseId}/images",
        'default',
        82
      );
    } else {
      $extension = $file->getClientOriginalExtension();
      $filename = Str::uuid() . '.' . $extension;
      $path = $file->storeAs(
        "materials/{$courseId}",
        $filename,
        'public'
      );
    }

    if (!$path) {
      return response()->json([
        'success' => false,
        'message' => 'File gagal diproses'
      ], 422);
    }

    return response()->json([
      'success' => true,
      'message' => 'File berhasil diupload',
      'data' => [
        'path' => $path,
        'url' => Storage::disk('public')->url($path),
        'original_name' => $originalName,
        'size' => $file->getSize(),
        'mime_type' => $isImage ? 'image/jpeg' : $mimeType,
        'kind' => $isImage ? 'image' : 'document',
      ]
    ]);
  }

  /**
   * View course material file from storage (authenticated)
   */
  public function viewMaterial(Request $request)
  {
    $request->validate([
      'path' => 'required|string|max:500',
    ]);

    $rawPath = ltrim((string) $request->query('path', ''), '/');
    $path = str_starts_with($rawPath, 'storage/')
      ? substr($rawPath, 8)
      : $rawPath;

    if (!str_starts_with($path, 'materials/') && !str_starts_with($path, 'assignments/submissions/')) {
      return response()->json([
        'success' => false,
        'message' => 'Path file tidak valid'
      ], 422);
    }

    if (str_starts_with($path, 'assignments/submissions/')) {
      $user = $request->user();

      $submission = Submission::with([
        'assignment.lesson.module.course',
      ])->get()->first(function ($item) use ($path) {
        $files = is_array($item->files) ? $item->files : [];
        foreach ($files as $file) {
          if (($file['path'] ?? null) === $path) {
            return true;
          }
        }
        return false;
      });

      if (!$submission) {
        return response()->json([
          'success' => false,
          'message' => 'File tidak ditemukan'
        ], 404);
      }

      $course = $submission->assignment?->lesson?->module?->course;
      $isOwnerStudent = (string) $submission->user_id === (string) $user->id;
      $isOwnerTeacher = $course && (string) $course->teacher_id === (string) $user->id;
      $isAdmin = $user->hasRole('admin');

      if (!$isOwnerStudent && !$isOwnerTeacher && !$isAdmin) {
        return response()->json([
          'success' => false,
          'message' => 'Anda tidak memiliki akses ke file ini'
        ], 403);
      }

      if (!Storage::disk('public')->exists($path)) {
        return response()->json([
          'success' => false,
          'message' => 'File tidak ditemukan'
        ], 404);
      }

      $absolutePath = Storage::disk('public')->path($path);
      $mimeType = Storage::disk('public')->mimeType($path) ?: 'application/octet-stream';

      return response()->file($absolutePath, [
        'Content-Type' => $mimeType,
        'Content-Disposition' => 'inline; filename="' . basename($path) . '"',
      ]);
    }

    $segments = explode('/', $path);
    $courseId = $segments[1] ?? null;

    if (!$courseId || !Str::isUuid($courseId)) {
      return response()->json([
        'success' => false,
        'message' => 'Path file tidak valid'
      ], 422);
    }

    $user = $request->user();
    $course = Course::where('id', $courseId)->first();

    if (!$course) {
      return response()->json([
        'success' => false,
        'message' => 'Course tidak ditemukan'
      ], 404);
    }

    $isOwnerTeacher = $course->teacher_id === $user->id;
    $isAdmin = $user->hasRole('admin');
    $isEnrolledStudent = Enrollment::where('course_id', $course->id)
      ->where('user_id', $user->id)
      ->exists();

    if (!$isOwnerTeacher && !$isAdmin && !$isEnrolledStudent) {
      return response()->json([
        'success' => false,
        'message' => 'Anda tidak memiliki akses ke file ini'
      ], 403);
    }

    if (!Storage::disk('public')->exists($path)) {
      return response()->json([
        'success' => false,
        'message' => 'File tidak ditemukan'
      ], 404);
    }

    $absolutePath = Storage::disk('public')->path($path);
    $mimeType = Storage::disk('public')->mimeType($path) ?: 'application/octet-stream';

    return response()->file($absolutePath, [
      'Content-Type' => $mimeType,
      'Content-Disposition' => 'inline; filename="' . basename($path) . '"',
    ]);
  }
}
