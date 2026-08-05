<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Course;
use App\Models\Module;
use App\Services\ImageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class ModuleController extends Controller
{
  protected ImageService $imageService;

  public function __construct(ImageService $imageService)
  {
    $this->imageService = $imageService;
  }

  /**
   * Get all modules for a course
   */
  public function index(string $courseId): JsonResponse
  {
    $course = Course::find($courseId);
    if (!$course) {
      return response()->json(['success' => false, 'message' => 'Course tidak ditemukan'], 404);
    }

    $modules = Module::where('course_id', $courseId)
      ->orderBy('order')
      ->with(['lessons' => function ($q) use ($course) {
        if ($course->teacher_id !== auth()->id() && !auth()->user()->hasRole('admin')) {
          $q->where('is_published', true);
        }
      }])
      ->when($course->teacher_id !== auth()->id() && !auth()->user()->hasRole('admin'), function ($q) {
        $q->where('is_published', true);
      })
      ->get();

    return response()->json(['success' => true, 'data' => $modules]);
  }

  /**
   * Create a new module
   */
  public function store(Request $request, string $courseId): JsonResponse
  {
    $course = Course::find($courseId);
    if (!$course) {
      return response()->json(['success' => false, 'message' => 'Course tidak ditemukan'], 404);
    }

    if ($course->teacher_id !== auth()->id() && !auth()->user()->hasRole('admin')) {
      return response()->json(['success' => false, 'message' => 'Tidak memiliki akses'], 403);
    }

    $validated = $request->validate([
      'title' => 'required|string|max:255',
      'description' => 'nullable|string',
      'thumbnail' => 'nullable|string|max:500',
      'order' => 'nullable|integer|min:1',
      'is_published' => 'nullable|boolean',
    ]);

    if (!isset($validated['order'])) {
      $validated['order'] = Module::where('course_id', $courseId)->max('order') + 1;
    }

    $module = Module::create([
      'id' => Str::uuid(),
      'course_id' => $courseId,
      'title' => $validated['title'],
      'description' => $validated['description'] ?? '',
      'thumbnail' => $validated['thumbnail'] ?? null,
      'order' => $validated['order'],
      'is_published' => $validated['is_published'] ?? false,
    ]);

    return response()->json([
      'success' => true,
      'message' => 'Module berhasil dibuat',
      'data' => $module->load('lessons'),
    ], 201);
  }

  /**
   * Show a specific module
   */
  public function show(string $courseId, string $id): JsonResponse
  {
    $course = Course::find($courseId);
    if (!$course) {
      return response()->json(['success' => false, 'message' => 'Course tidak ditemukan'], 404);
    }

    $canViewDraft = $course->teacher_id === auth()->id() || auth()->user()->hasRole('admin');
    $moduleQuery = Module::where('course_id', $courseId)
      ->with(['lessons' => function ($q) use ($canViewDraft) {
        if (!$canViewDraft) {
          $q->where('is_published', true);
        }
      }]);

    if (!$canViewDraft) {
      $moduleQuery->where('is_published', true);
    }

    $module = $moduleQuery->find($id);
    if (!$module) {
      return response()->json(['success' => false, 'message' => 'Module tidak ditemukan'], 404);
    }

    return response()->json(['success' => true, 'data' => $module]);
  }

  /**
   * Update a module
   */
  public function update(Request $request, string $courseId, string $id): JsonResponse
  {
    $module = Module::where('course_id', $courseId)->find($id);
    if (!$module) {
      return response()->json(['success' => false, 'message' => 'Module tidak ditemukan'], 404);
    }

    $course = $module->course;
    if ($course->teacher_id !== auth()->id() && !auth()->user()->hasRole('admin')) {
      return response()->json(['success' => false, 'message' => 'Tidak memiliki akses'], 403);
    }

    $validated = $request->validate([
      'title' => 'sometimes|string|max:255',
      'description' => 'nullable|string',
      'thumbnail' => 'nullable|string|max:500',
      'order' => 'nullable|integer|min:1',
      'is_published' => 'nullable|boolean',
    ]);

    $module->update($validated);

    return response()->json([
      'success' => true,
      'message' => 'Module berhasil diupdate',
      'data' => $module->fresh()->load('lessons'),
    ]);
  }

  /**
   * Update module thumbnail with the shared compressed image pipeline.
   */
  public function updateThumbnail(Request $request, string $courseId, string $id): JsonResponse
  {
    $module = Module::where('course_id', $courseId)->find($id);
    if (!$module) {
      return response()->json(['success' => false, 'message' => 'Module tidak ditemukan'], 404);
    }

    $course = $module->course;
    if ($course->teacher_id !== auth()->id() && !auth()->user()->hasRole('admin')) {
      return response()->json(['success' => false, 'message' => 'Tidak memiliki akses'], 403);
    }

    $request->validate([
      'thumbnail' => 'required|image|mimes:jpeg,png,jpg,webp|max:2048',
    ]);

    if ($module->thumbnail) {
      $this->imageService->delete($module->thumbnail);
    }

    $path = $this->imageService->uploadAndCompress(
      $request->file('thumbnail'),
      "courses/{$courseId}/modules",
      'thumbnail',
      82
    );

    if (!$path) {
      return response()->json([
        'success' => false,
        'message' => 'Gagal mengupload gambar modul',
      ], 422);
    }

    $module->update(['thumbnail' => $path]);

    $moduleData = $module->fresh()->load('lessons')->toArray();
    $moduleData['thumbnail'] = asset('storage/' . ltrim($path, '/'));

    return response()->json([
      'success' => true,
      'message' => 'Gambar modul berhasil diupdate',
      'data' => $moduleData,
    ]);
  }

  /**
   * Delete a module
   */
  public function destroy(string $courseId, string $id): JsonResponse
  {
    $module = Module::where('course_id', $courseId)->find($id);
    if (!$module) {
      return response()->json(['success' => false, 'message' => 'Module tidak ditemukan'], 404);
    }

    $course = $module->course;
    if ($course->teacher_id !== auth()->id() && !auth()->user()->hasRole('admin')) {
      return response()->json(['success' => false, 'message' => 'Tidak memiliki akses'], 403);
    }

    $module->delete();

    return response()->json([
      'success' => true,
      'message' => 'Module berhasil dihapus',
    ]);
  }
}
