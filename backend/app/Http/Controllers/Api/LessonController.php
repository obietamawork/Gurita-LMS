<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Lesson;
use App\Models\Assignment;
use App\Models\Module;
use App\Models\LessonProgress;
use App\Models\Submission;
use App\Services\ImageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class LessonController extends Controller
{
  protected ImageService $imageService;

  public function __construct(ImageService $imageService)
  {
    $this->imageService = $imageService;
  }

  /**
   * Get all lessons in a module
   */
  public function index(string $moduleId): JsonResponse
  {
    $module = Module::find($moduleId);

    if (!$module) {
      return response()->json([
        'success' => false,
        'message' => 'Module tidak ditemukan'
      ], 404);
    }

    $lessons = Lesson::where('module_id', $moduleId)
      ->orderBy('order')
      ->get();

    return response()->json([
      'success' => true,
      'data' => $lessons
    ]);
  }

  /**
   * Create a new lesson
   */
  public function store(Request $request, string $moduleId): JsonResponse
  {
    $module = Module::find($moduleId);

    if (!$module) {
      return response()->json([
        'success' => false,
        'message' => 'Module tidak ditemukan'
      ], 404);
    }

    // Verify user owns the course
    $course = $module->course;
    if ($course->teacher_id !== auth()->id() && !auth()->user()->hasRole('admin')) {
      return response()->json([
        'success' => false,
        'message' => 'Anda tidak memiliki akses ke module ini'
      ], 403);
    }

    $validated = $request->validate([
      'title' => 'required|string|max:255',
      'description' => 'nullable|string',
      'type' => 'required|in:text,video,pdf,quiz,assignment,live',
      'content' => 'nullable|string',
      'video_url' => 'nullable|string|max:500',
      'video_provider' => 'nullable|in:youtube,vimeo,local',
      'attachment' => 'nullable|string|max:500',
      'duration_minutes' => 'nullable|integer|min:0',
      'order' => 'nullable|integer|min:1',
      'is_free_preview' => 'nullable|boolean',
      'is_published' => 'nullable|boolean',
      'resources' => 'nullable|array',
    ]);

    // Auto-generate order if not provided
    if (!isset($validated['order'])) {
      $validated['order'] = Lesson::where('module_id', $moduleId)->max('order') + 1;
    }

    $lesson = Lesson::create([
      'id' => Str::uuid(),
      'module_id' => $moduleId,
      'title' => $validated['title'],
      'description' => $validated['description'] ?? null,
      'type' => $validated['type'],
      'content' => $validated['content'] ?? null,
      'video_url' => $validated['video_url'] ?? null,
      'video_provider' => $validated['video_provider'] ?? null,
      'attachment' => $validated['attachment'] ?? null,
      'duration_minutes' => $validated['duration_minutes'] ?? 0,
      'order' => $validated['order'],
      'is_free_preview' => $validated['is_free_preview'] ?? false,
      'is_published' => $validated['is_published'] ?? false,
      'resources' => $validated['resources'] ?? null,
    ]);

    return response()->json([
      'success' => true,
      'message' => 'Lesson berhasil dibuat',
      'data' => $lesson
    ], 201);
  }

  /**
   * Get a single lesson
   */
  public function show(string $moduleId, string $id): JsonResponse
  {
    $lesson = Lesson::where('module_id', $moduleId)
      ->where('id', $id)
      ->with('module.course')
      ->first();

    if (!$lesson) {
      return response()->json([
        'success' => false,
        'message' => 'Lesson tidak ditemukan'
      ], 404);
    }

    // Add progress for authenticated user
    $user = auth()->user();
    $course = $lesson->module?->course;
    if ($course && $course->status !== 'published') {
      $isOwnerTeacher = $user && $course->teacher_id === $user->id;
      if (!$user || (!$user->hasRole('admin') && !$isOwnerTeacher)) {
        return response()->json([
          'success' => false,
          'message' => 'Kursus belum dipublikasikan'
        ], 403);
      }
    }

    if (!$this->canAccessPublishedLesson($lesson, $user)) {
      return response()->json([
        'success' => false,
        'message' => 'Materi belum dipublikasikan'
      ], 403);
    }

    if ($user) {
      $progress = LessonProgress::where('lesson_id', $id)
        ->where('user_id', $user->id)
        ->first();
      $lesson->user_progress = $progress;
    }

    return response()->json([
      'success' => true,
      'data' => $lesson
    ]);
  }

  /**
   * Update a lesson
   */
  public function update(Request $request, string $moduleId, string $id): JsonResponse
  {
    $lesson = Lesson::where('module_id', $moduleId)
      ->where('id', $id)
      ->first();

    if (!$lesson) {
      return response()->json([
        'success' => false,
        'message' => 'Lesson tidak ditemukan'
      ], 404);
    }

    // Verify user owns the course
    $course = $lesson->module->course;
    if ($course->teacher_id !== auth()->id() && !auth()->user()->hasRole('admin')) {
      return response()->json([
        'success' => false,
        'message' => 'Anda tidak memiliki akses untuk edit lesson ini'
      ], 403);
    }

    $validated = $request->validate([
      'title' => 'sometimes|string|max:255',
      'description' => 'nullable|string',
      'type' => 'sometimes|in:text,video,pdf,quiz,assignment,live',
      'content' => 'nullable|string',
      'video_url' => 'nullable|string|max:500',
      'video_provider' => 'nullable|in:youtube,vimeo,local',
      'attachment' => 'nullable|string|max:500',
      'duration_minutes' => 'nullable|integer|min:0',
      'order' => 'nullable|integer|min:1',
      'is_free_preview' => 'nullable|boolean',
      'is_published' => 'nullable|boolean',
      'resources' => 'nullable|array',
    ]);

    $lesson->update($validated);

    return response()->json([
      'success' => true,
      'message' => 'Lesson berhasil diupdate',
      'data' => $lesson->fresh()
    ]);
  }

  /**
   * Delete a lesson
   */
  public function destroy(string $moduleId, string $id): JsonResponse
  {
    $lesson = Lesson::where('module_id', $moduleId)
      ->where('id', $id)
      ->first();

    if (!$lesson) {
      return response()->json([
        'success' => false,
        'message' => 'Lesson tidak ditemukan'
      ], 404);
    }

    // Verify user owns the course
    $course = $lesson->module->course;
    if ($course->teacher_id !== auth()->id() && !auth()->user()->hasRole('admin')) {
      return response()->json([
        'success' => false,
        'message' => 'Anda tidak memiliki akses untuk hapus lesson ini'
      ], 403);
    }

    $lesson->delete();

    // Reorder remaining lessons
    $remainingLessons = Lesson::where('module_id', $moduleId)
      ->orderBy('order')
      ->get();

    foreach ($remainingLessons as $index => $remainingLesson) {
      $remainingLesson->update(['order' => $index + 1]);
    }

    return response()->json([
      'success' => true,
      'message' => 'Lesson berhasil dihapus'
    ]);
  }

  /**
   * Mark lesson as complete
   */
  public function markComplete(string $moduleId, string $id): JsonResponse
  {
    $lesson = Lesson::where('module_id', $moduleId)
      ->where('id', $id)
      ->first();

    if (!$lesson) {
      return response()->json([
        'success' => false,
        'message' => 'Lesson tidak ditemukan'
      ], 404);
    }

    $user = auth()->user();

    // Check if user is enrolled in the course
    $course = $lesson->module->course;
    if ($course->status !== 'published') {
      return response()->json([
        'success' => false,
        'message' => 'Kursus belum dipublikasikan'
      ], 403);
    }

    if (!$this->canAccessPublishedLesson($lesson, $user)) {
      return response()->json([
        'success' => false,
        'message' => 'Materi belum dipublikasikan'
      ], 403);
    }

    $enrollment = $course->operationalEnrollments()->where('user_id', $user->id)->first();
    $isEnrolled = !is_null($enrollment);

    if (!$isEnrolled) {
      return response()->json([
        'success' => false,
        'message' => 'Anda harus enroll ke course ini terlebih dahulu'
      ], 403);
    }

    // Create or update progress
    $progress = LessonProgress::updateOrCreate(
      [
        'user_id' => $user->id,
        'lesson_id' => $lesson->id,
      ],
      [
        'enrollment_id' => $enrollment?->id,
        'is_completed' => true,
        'completed_at' => now(),
        'watch_time_seconds' => max(0, (int) $lesson->duration_minutes * 60),
        'total_duration_seconds' => max(0, (int) $lesson->duration_minutes * 60),
        'progress_percentage' => 100,
      ]
    );

    return response()->json([
      'success' => true,
      'message' => 'Lesson berhasil diselesaikan',
      'data' => $progress
    ]);
  }

  /**
   * Get assignment payload for student from a lesson.
   */
  public function studentAssignment(string $id): JsonResponse
  {
    $lesson = Lesson::with('module.course')->find($id);
    if (!$lesson) {
      return response()->json([
        'success' => false,
        'message' => 'Lesson tidak ditemukan',
      ], 404);
    }

    $user = auth()->user();
    $course = $lesson->module?->course;

    if (!$this->canAccessPublishedLesson($lesson, $user)) {
      return response()->json([
        'success' => false,
        'message' => 'Materi belum dipublikasikan',
      ], 403);
    }

    $isEnrolled = $course
      ? $course->operationalEnrollments()->where('user_id', $user->id)->exists()
      : false;

    if (!$isEnrolled) {
      return response()->json([
        'success' => false,
        'message' => 'Anda belum terdaftar di course ini',
      ], 403);
    }

    $assignment = $this->getOrCreateLessonAssignment($lesson);

    return response()->json([
      'success' => true,
      'data' => [
        'id' => $assignment->id,
        'lesson_id' => $lesson->id,
        'title' => $assignment->title,
        'description' => $assignment->description,
        'instructions' => $assignment->instructions,
        'due_date' => $assignment->due_date,
        'max_score' => $assignment->max_score,
        'allow_late_submission' => (bool) $assignment->allow_late_submission,
        'max_file_size_mb' => (int) ($assignment->max_file_size_mb ?? 10),
        'allowed_extensions' => $assignment->allowed_file_types ?: ['.pdf', '.doc', '.docx'],
      ],
    ]);
  }

  /**
   * Get current student's submission for a lesson assignment.
   */
  public function studentAssignmentSubmission(string $id): JsonResponse
  {
    $lesson = Lesson::with('module.course')->find($id);
    if (!$lesson) {
      return response()->json([
        'success' => false,
        'message' => 'Lesson tidak ditemukan',
      ], 404);
    }

    $user = auth()->user();
    $course = $lesson->module?->course;

    if (!$this->canAccessPublishedLesson($lesson, $user)) {
      return response()->json([
        'success' => false,
        'message' => 'Materi belum dipublikasikan',
      ], 403);
    }

    $isEnrolled = $course
      ? $course->operationalEnrollments()->where('user_id', $user->id)->exists()
      : false;

    if (!$isEnrolled) {
      return response()->json([
        'success' => false,
        'message' => 'Anda belum terdaftar di course ini',
      ], 403);
    }

    $assignment = $this->getOrCreateLessonAssignment($lesson);
    $submission = Submission::query()
      ->where('assignment_id', $assignment->id)
      ->where('user_id', $user->id)
      ->first();

    if (!$submission) {
      return response()->json([
        'success' => true,
        'data' => null,
      ]);
    }

    return response()->json([
      'success' => true,
      'data' => [
        'id' => $submission->id,
        'text_content' => $submission->content,
        'files' => $submission->files,
        'submitted_at' => $submission->submitted_at,
        'score' => $submission->score,
        'feedback' => $submission->feedback,
        'status' => $submission->status,
      ],
    ]);
  }

  /**
   * Submit assignment from lesson page.
   */
  public function submitStudentAssignment(Request $request, string $id): JsonResponse
  {
    $lesson = Lesson::with('module.course')->find($id);
    if (!$lesson) {
      return response()->json([
        'success' => false,
        'message' => 'Lesson tidak ditemukan',
      ], 404);
    }

    $user = auth()->user();
    $course = $lesson->module?->course;

    if (!$this->canAccessPublishedLesson($lesson, $user)) {
      return response()->json([
        'success' => false,
        'message' => 'Materi belum dipublikasikan',
      ], 403);
    }

    $enrollment = $course
      ? $course->operationalEnrollments()->where('user_id', $user->id)->first()
      : null;

    if (!$enrollment) {
      return response()->json([
        'success' => false,
        'message' => 'Anda belum terdaftar di course ini',
      ], 403);
    }

    $assignment = $this->getOrCreateLessonAssignment($lesson);

    $maxKb = max(1, (int) ($assignment->max_file_size_mb ?? 10) * 1024);

    $request->validate([
      'text_content' => 'nullable|string',
      'file' => "nullable|file|max:{$maxKb}",
    ]);

    if (!$request->filled('text_content') && !$request->hasFile('file')) {
      return response()->json([
        'success' => false,
        'message' => 'Isi jawaban atau unggah file terlebih dahulu',
      ], 422);
    }

    $existingSubmission = Submission::where('assignment_id', $assignment->id)
      ->where('user_id', $user->id)
      ->first();

    $previousFiles = is_array($existingSubmission?->files) ? $existingSubmission->files : [];
    $files = $previousFiles;
    $newFilePath = null;
    if ($request->hasFile('file')) {
      $allowedExtensions = collect($assignment->allowed_file_types ?? [])
        ->map(fn($ext) => strtolower(ltrim((string) $ext, '.')))
        ->filter()
        ->values()
        ->all();

      $uploadedExt = strtolower((string) $request->file('file')->getClientOriginalExtension());
      if (!empty($allowedExtensions) && !in_array($uploadedExt, $allowedExtensions, true)) {
        return response()->json([
          'success' => false,
          'message' => 'Ekstensi file tidak diizinkan untuk tugas ini',
        ], 422);
      }

      $uploadedFile = $request->file('file');
      $isImage = str_starts_with((string) $uploadedFile->getMimeType(), 'image/');
      $filePath = $isImage
        ? $this->imageService->uploadAndCompress($uploadedFile, 'assignments/submissions', 'default', 82)
        : $uploadedFile->store('assignments/submissions', 'public');

      if (!$filePath) {
        return response()->json([
          'success' => false,
          'message' => 'File tugas gagal diproses',
        ], 422);
      }

      $newFilePath = $filePath;

      $files = [[
        'path' => $filePath,
        'name' => $uploadedFile->getClientOriginalName(),
        'size' => $uploadedFile->getSize(),
        'mime_type' => $isImage ? 'image/jpeg' : $uploadedFile->getMimeType(),
      ]];
    }

    $submittedAt = now();
    $isLate = false;
    $lateDays = 0;
    $penaltyApplied = 0;
    if (!empty($assignment->due_date)) {
      $dueAt = $assignment->due_date;
      if ($submittedAt->gt($dueAt)) {
        $isLate = true;
        // Carbon 3 returns signed fractional differences by default. The DB
        // column is an integer and a late submission must never store a
        // negative duration, so count every started late day as one day.
        $lateDays = max(1, (int) ceil($dueAt->diffInDays($submittedAt, true)));
        $penaltyApplied = (int) (($assignment->late_penalty_percent ?? 0) * $lateDays);
      }
    }

    try {
      $submission = DB::transaction(function () use (
        $assignment,
        $user,
        $request,
        $files,
        $isLate,
        $lateDays,
        $penaltyApplied,
        $submittedAt,
        $lesson,
        $enrollment
      ) {
        $storedSubmission = Submission::updateOrCreate(
          [
            'assignment_id' => $assignment->id,
            'user_id' => $user->id,
          ],
          [
            'content' => (string) $request->input('text_content', ''),
            'files' => $files,
            'status' => 'submitted',
            'is_late' => $isLate,
            'late_days' => $lateDays,
            'penalty_applied' => $penaltyApplied,
            'submitted_at' => $submittedAt,
          ]
        );

        LessonProgress::updateOrCreate(
          [
            'user_id' => $user->id,
            'lesson_id' => $lesson->id,
          ],
          [
            'enrollment_id' => $enrollment->id,
            'is_completed' => true,
            'completed_at' => $submittedAt,
            'progress_percentage' => 100,
          ]
        );

        return $storedSubmission;
      });
    } catch (\Throwable $exception) {
      if ($newFilePath) {
        Storage::disk('public')->delete($newFilePath);
      }

      throw $exception;
    }

    // Delete replaced files only after the new submission transaction commits.
    if ($newFilePath) {
      collect($previousFiles)
        ->pluck('path')
        ->filter(fn ($path) => is_string($path) && $path !== $newFilePath)
        ->each(fn ($path) => Storage::disk('public')->delete($path));
    }

    return response()->json([
      'success' => true,
      'message' => 'Tugas berhasil dikumpulkan',
      'data' => [
        'id' => $submission->id,
        'text_content' => $submission->content,
        'files' => $submission->files,
        'submitted_at' => $submission->submitted_at,
        'is_late' => (bool) $submission->is_late,
        'late_days' => (int) $submission->late_days,
        'penalty_applied' => (int) $submission->penalty_applied,
        'status' => $submission->status,
      ],
    ]);
  }

  private function getOrCreateLessonAssignment(Lesson $lesson): Assignment
  {
    $existing = Assignment::withTrashed()->where('lesson_id', $lesson->id)->first();
    if ($existing) {
      if ($existing->trashed()) {
        $existing->restore();
      }

      return $existing;
    }

    $resources = is_array($lesson->resources) ? $lesson->resources : [];
    $assignmentData = is_array($resources['assignment_data'] ?? null)
      ? $resources['assignment_data']
      : [];

    return Assignment::firstOrCreate(['lesson_id' => $lesson->id], [
      'title' => $lesson->title,
      'description' => $lesson->description,
      'instructions' => (string) ($assignmentData['instructions'] ?? 'Kumpulkan tugas sesuai instruksi guru.'),
      'max_score' => (int) ($assignmentData['max_score'] ?? 100),
      'due_date' => $assignmentData['due_date'] ?? null,
      'allow_late_submission' => (bool) ($assignmentData['allow_late'] ?? true),
      'max_file_size_mb' => (int) ($assignmentData['max_file_size'] ?? 10),
      'allowed_file_types' => $assignmentData['file_types'] ?? ['.pdf', '.doc', '.docx'],
      'max_files' => 1,
      'is_published' => true,
    ]);
  }

  private function canAccessPublishedLesson(Lesson $lesson, $user): bool
  {
    $course = $lesson->module?->course;
    $isOwnerTeacher = $user && $course && $course->teacher_id === $user->id;

    if ($user && ($user->hasRole('admin') || $isOwnerTeacher)) {
      return true;
    }

    return $course
      && $course->status === 'published'
      && (bool) $lesson->module?->is_published
      && (bool) $lesson->is_published;
  }
}
