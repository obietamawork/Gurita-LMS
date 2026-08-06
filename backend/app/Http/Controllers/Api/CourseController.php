<?php

namespace App\Http\Controllers\Api;

use App\Models\Assignment;
use App\Models\ClassroomStudent;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Lesson;
use App\Models\LessonProgress;
use App\Models\Quiz;
use App\Models\QuizAttempt;
use App\Models\Submission;
use App\Models\User;
use App\Services\ImageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class CourseController extends BaseController
{
    protected ImageService $imageService;

    public function __construct(ImageService $imageService)
    {
        $this->imageService = $imageService;
    }

    /**
     * Display a listing of courses
     */
    public function index(Request $request): JsonResponse
    {
        $query = Course::query()
            ->with([
                'teacher:id,name,avatar',
                'category:id,name,slug',
                'department:id,name,code',
                'gradeLevel:id,name',
                'classrooms:id,name',
            ])
            ->withCount([
                'operationalEnrollments as students_count',
                'modules',
            ]);

        // Filter by status
        if ($request->has('status')) {
            $query->where('status', $request->status);
        } else {
            $query->published();
        }

        // Filter by category
        if ($request->has('category')) {
            $query->where('category_id', $request->category);
        }

        // Filter by teacher
        if ($request->has('teacher')) {
            $query->where('teacher_id', $request->teacher);
        }

        // Search
        if ($request->has('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('title', 'ilike', "%{$search}%")
                    ->orWhere('description', 'ilike', "%{$search}%");
            });
        }

        // Sort
        $sortBy = $request->get('sort_by', 'created_at');
        $sortOrder = $request->get('sort_order', 'desc');
        $query->orderBy($sortBy, $sortOrder);

        // Paginate
        $perPage = min($request->get('per_page', 15), 100);
        $courses = $query->paginate($perPage);

        return $this->sendPaginatedResponse($courses);
    }

    /**
     * Store a newly created course
     */
    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string',
            'short_description' => 'nullable|string|max:500',
            'category_id' => 'nullable|uuid|exists:categories,id',
            'department_id' => 'nullable|uuid|exists:departments,id',
            'grade_level_id' => 'nullable|uuid|exists:grade_levels,id',
            'classroom_id' => 'nullable|uuid|exists:classrooms,id',
            'classroom_ids' => 'nullable|array', // Multi-class support
            'classroom_ids.*' => 'uuid|exists:classrooms,id',
            'academic_year_id' => 'nullable|uuid|exists:academic_years,id',
            'semester_id' => 'nullable|uuid|exists:semesters,id',
            'visibility' => 'nullable|in:public,department,grade,classroom',
            'thumbnail' => 'nullable|image|mimes:jpeg,png,jpg,gif,webp|max:2048',
            'duration_hours' => 'nullable|integer|min:1',
            'requirements' => 'nullable|array',
            'what_you_will_learn' => 'nullable|array',
            'modules' => 'nullable|array',
        ]);

        try {
            DB::beginTransaction();

            Log::info('Creating course', [
                'title' => $request->title,
                'teacher_id' => auth()->id(),
                'department_id' => $request->department_id,
            ]);

            $course = Course::create([
                'title' => $request->title,
                'slug' => Str::slug($request->title).'-'.Str::random(6),
                'description' => $request->description ?? '',
                'short_description' => $request->short_description,
                'teacher_id' => auth()->id(),
                'category_id' => $request->category_id ?: null,
                'department_id' => $request->department_id ?: null,
                'grade_level_id' => $request->grade_level_id ?: null,
                'classroom_id' => $request->classroom_id ?: null,
                'academic_year_id' => $request->academic_year_id ?: null,
                'semester_id' => $request->semester_id ?: null,
                'visibility' => $request->visibility ?? 'public',
                'status' => 'draft',
                'price' => 0, // Gratis untuk sekolah
                'duration_hours' => $request->duration_hours,
                'requirements' => $request->requirements ?? [],
                'what_you_will_learn' => $request->what_you_will_learn ?? [],
            ]);

            // Attach multiple classrooms if provided
            $linkedClassroomIds = [];
            if ($request->has('classroom_ids') && is_array($request->classroom_ids)) {
                $classroomIds = array_filter($request->classroom_ids);
                if (! empty($classroomIds)) {
                    $linkedClassroomIds = array_values($classroomIds);
                    $attachData = [];
                    foreach ($classroomIds as $classroomId) {
                        $attachData[$classroomId] = ['id' => Str::uuid()];
                    }
                    $course->classrooms()->attach($attachData);
                }
            }

            if (empty($linkedClassroomIds) && ! empty($request->classroom_id)) {
                $linkedClassroomIds = [$request->classroom_id];
            }

            // Auto-enroll active students from linked classrooms.
            $this->syncStudentsFromClassrooms($course, $linkedClassroomIds, $request->academic_year_id ?: null);

            // Create modules if provided
            if ($request->has('modules') && is_array($request->modules)) {
                foreach ($request->modules as $index => $moduleData) {
                    if (! empty($moduleData['title'])) {
                        $course->modules()->create([
                            'title' => $moduleData['title'],
                            'description' => $moduleData['description'] ?? '',
                            'order' => $moduleData['order'] ?? $index + 1,
                        ]);
                    }
                }
            }

            // Handle thumbnail upload with compression
            if ($request->hasFile('thumbnail')) {
                $path = $this->imageService->uploadAndCompress(
                    $request->file('thumbnail'),
                    'courses/thumbnails',
                    'thumbnail',
                    80
                );
                if ($path) {
                    $course->update(['thumbnail' => $path]);
                }
            }

            DB::commit();

            Log::info('Course created successfully', ['course_id' => $course->id]);

            return $this->sendResponse(
                $course->load(['teacher:id,name', 'category:id,name', 'department:id,name', 'gradeLevel:id,name', 'classroom:id,name', 'classrooms:id,name', 'modules']),
                'Course created successfully',
                201
            );
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Course creation failed', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);

            return $this->sendError('Failed to create course', ['error' => $e->getMessage()], 500);
        }
    }

    /**
     * Display the specified course
     */
    public function show(string $id): JsonResponse
    {
        $course = Course::with([
            'teacher:id,name,avatar,email',
            'category:id,name,slug',
            'department:id,name,code',
            'gradeLevel:id,name',
            'classroom:id,name',
            'classrooms:id,name,department_id,grade_level_id',
            'modules' => function ($q) {
                $q->orderBy('order')->with(['lessons' => function ($q) {
                    $q->orderBy('order')->select([
                        'id',
                        'module_id',
                        'title',
                        'description',
                        'type',
                        'content',
                        'video_url',
                        'video_provider',
                        'attachment',
                        'resources',
                        'duration_minutes',
                        'is_free_preview',
                        'is_published',
                        'order',
                    ]);
                }]);
            },
        ])
            ->withCount([
                'operationalEnrollments as students_count',
                'modules',
            ])
            ->find($id);

        if (! $course) {
            return $this->sendNotFound('Course not found');
        }

        $user = auth()->user();
        $isOwnerTeacher = $user && $course->teacher_id === $user->id;
        $canViewUnpublished = $user && ($user->hasRole('admin') || $isOwnerTeacher);

        if ($course->status !== 'published' && ! $canViewUnpublished) {
            return $this->sendForbidden('Course is not available');
        }

        // Add enrollment status for authenticated user
        $enrollment = null;

        if ($user) {
            $enrollment = Enrollment::where('course_id', $course->id)
                ->where('user_id', $user->id)
                ->whereIn('status', ['active', 'completed'])
                ->first();
        }

        $courseData = $course->toArray();
        if (! empty($course->thumbnail)) {
            $courseData['thumbnail'] = asset('storage/'.ltrim($course->thumbnail, '/'));
        }

        if (! $canViewUnpublished) {
            $courseData['modules'] = collect($courseData['modules'] ?? [])
                ->filter(fn ($module) => (bool) ($module['is_published'] ?? false))
                ->map(function ($module) {
                    $module['lessons'] = collect($module['lessons'] ?? [])
                        ->filter(fn ($lesson) => (bool) ($lesson['is_published'] ?? false))
                        ->values()
                        ->all();

                    return $module;
                })
                ->values()
                ->all();
        }

        $courseData['is_enrolled'] = ! is_null($enrollment);
        $courseData['enrollment'] = $enrollment;

        if ($user && $enrollment) {
            $completedLessonIds = LessonProgress::query()
                ->where('user_id', $user->id)
                ->where('enrollment_id', $enrollment->id)
                ->where('is_completed', true)
                ->pluck('lesson_id')
                ->all();

            $completedLookup = array_flip($completedLessonIds);

            $courseData['modules'] = collect($courseData['modules'] ?? [])
                ->map(function ($module) use ($completedLookup) {
                    $module['lessons'] = collect($module['lessons'] ?? [])
                        ->map(function ($lesson) use ($completedLookup) {
                            $lesson['completed'] = isset($completedLookup[$lesson['id']]);

                            return $lesson;
                        })
                        ->values()
                        ->all();

                    return $module;
                })
                ->values()
                ->all();
        }

        return $this->sendResponse($courseData);
    }

    /**
     * Update the specified course
     */
    public function update(Request $request, string $id): JsonResponse
    {
        $course = Course::find($id);

        if (! $course) {
            return $this->sendNotFound('Course not found');
        }

        // Check authorization
        if ($course->teacher_id !== auth()->id() && ! auth()->user()->hasRole('admin')) {
            return $this->sendForbidden('You are not authorized to update this course');
        }

        $request->validate([
            'title' => 'sometimes|string|max:255',
            'description' => 'sometimes|string',
            'short_description' => 'nullable|string|max:500',
            'category_id' => 'sometimes|nullable|exists:categories,id',
            'department_id' => 'sometimes|nullable|uuid|exists:departments,id',
            'grade_level_id' => 'sometimes|nullable|uuid|exists:grade_levels,id',
            'classroom_id' => 'sometimes|nullable|uuid|exists:classrooms,id',
            'classroom_ids' => 'sometimes|nullable|array',
            'classroom_ids.*' => 'uuid|exists:classrooms,id',
            'academic_year_id' => 'sometimes|nullable|uuid|exists:academic_years,id',
            'semester_id' => 'sometimes|nullable|uuid|exists:semesters,id',
            'visibility' => 'sometimes|nullable|in:public,department,grade,classroom',
            'status' => 'sometimes|in:draft,published,archived',
            'thumbnail' => 'nullable|image|mimes:jpeg,png,jpg,gif,webp|max:2048',
            'duration_hours' => 'nullable|integer|min:1',
            'requirements' => 'nullable|array',
            'what_you_will_learn' => 'nullable|array',
            'is_featured' => 'sometimes|boolean',
        ]);

        try {
            DB::beginTransaction();

            $course->update($request->only([
                'title',
                'description',
                'short_description',
                'category_id',
                'department_id',
                'grade_level_id',
                'classroom_id',
                'academic_year_id',
                'semester_id',
                'status',
                'duration_hours',
                'requirements',
                'what_you_will_learn',
                'is_featured',
                'visibility',
            ]));

            if ($request->has('classroom_ids')) {
                $classroomIds = array_values(array_filter($request->input('classroom_ids', [])));
                $syncData = [];
                foreach ($classroomIds as $classroomId) {
                    $syncData[$classroomId] = ['id' => (string) Str::uuid()];
                }

                $course->classrooms()->sync($syncData);
                $this->syncStudentsFromClassrooms(
                    $course,
                    $classroomIds,
                    $request->input('academic_year_id') ?: $course->academic_year_id
                );
            }

            // Handle thumbnail upload
            if ($request->hasFile('thumbnail')) {
                $path = $this->imageService->uploadAndCompress(
                    $request->file('thumbnail'),
                    'courses/thumbnails',
                    'thumbnail',
                    80
                );
                if ($path) {
                    $course->update(['thumbnail' => $path]);
                }
            }

            DB::commit();

            return $this->sendResponse(
                $course->fresh()->load([
                    'teacher:id,name',
                    'category:id,name',
                    'department:id,name,code',
                    'gradeLevel:id,name',
                    'classroom:id,name',
                    'classrooms:id,name,department_id,grade_level_id',
                ]),
                'Course updated successfully'
            );
        } catch (\Exception $e) {
            DB::rollBack();

            return $this->sendError('Failed to update course', ['error' => $e->getMessage()], 500);
        }
    }

    /**
     * Update course thumbnail from the edit-course flow.
     */
    public function updateThumbnail(Request $request, string $id): JsonResponse
    {
        $course = Course::find($id);

        if (! $course) {
            return $this->sendNotFound('Course not found');
        }

        if ($course->teacher_id !== auth()->id() && ! auth()->user()->hasRole('admin')) {
            return $this->sendForbidden('You are not authorized to update this course');
        }

        $request->validate([
            'thumbnail' => 'required|image|mimes:jpeg,png,jpg,gif,webp|max:2048',
        ]);

        $path = $this->imageService->uploadAndCompress(
            $request->file('thumbnail'),
            'courses/thumbnails',
            'thumbnail',
            80
        );

        if (! $path) {
            return $this->sendError('Failed to upload thumbnail', [], 422);
        }

        $course->update(['thumbnail' => $path]);
        $courseData = $course->fresh()->toArray();
        $courseData['thumbnail'] = asset('storage/'.ltrim($path, '/'));

        return $this->sendResponse($courseData, 'Course thumbnail updated successfully');
    }

    /**
     * Remove the specified course
     */
    public function destroy(string $id): JsonResponse
    {
        $course = Course::find($id);

        if (! $course) {
            return $this->sendNotFound('Course not found');
        }

        // Check authorization
        if ($course->teacher_id !== auth()->id() && ! auth()->user()->hasRole('admin')) {
            return $this->sendForbidden('You are not authorized to delete this course');
        }

        try {
            DB::transaction(function () use ($course) {
                // Course deletion is an archive operation. Soft deletion keeps
                // enrollments, progress, submissions, attempts, and audit links
                // intact while removing the course from active teacher/student
                // listings.
                $course->update(['status' => 'archived']);
                $course->delete();
            });

            return $this->sendResponse(null, 'Course archived successfully');
        } catch (\Throwable $e) {
            Log::error('Course archival failed', [
                'course_id' => $course->id,
                'error' => $e->getMessage(),
            ]);

            return $this->sendError('Failed to archive course', [], 500);
        }
    }

    /**
     * Enroll in a course
     */
    public function enroll(string $id): JsonResponse
    {
        $course = Course::find($id);

        if (! $course) {
            return $this->sendNotFound('Course not found');
        }

        if ($course->status !== 'published') {
            return $this->sendError('Course is not available for enrollment');
        }

        if (! $course->hasAvailableSlots()) {
            return $this->sendError('Course is full');
        }

        $user = auth()->user();

        // Check if already enrolled
        $existingEnrollment = Enrollment::where('course_id', $course->id)
            ->where('user_id', $user->id)
            ->first();

        if ($existingEnrollment) {
            return $this->sendError('You are already enrolled in this course');
        }

        try {
            $enrollment = Enrollment::create([
                'course_id' => $course->id,
                'user_id' => $user->id,
                'enrolled_at' => now(),
                'status' => 'active',
                'progress' => 0,
            ]);

            return $this->sendResponse($enrollment, 'Successfully enrolled in the course', 201);
        } catch (\Exception $e) {
            return $this->sendError('Failed to enroll', ['error' => $e->getMessage()], 500);
        }
    }

    /**
     * Get my courses.
     *
     * Teachers get authored courses; students get enrolled courses for frontend/API compatibility.
     */
    public function myCourses(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->hasRole('student') && ! $user->hasAnyRole('teacher', 'admin')) {
            $query = Enrollment::query()
                ->where('user_id', $user->id)
                ->whereIn('status', ['active', 'completed'])
                ->whereHas('course', function ($q) {
                    $q->where('status', 'published');
                })
                ->with(['course' => function ($q) {
                    $q->with(['teacher:id,name,avatar', 'category:id,name'])
                        ->withCount([
                            'operationalEnrollments as students_count',
                            'modules' => function ($mq) {
                                $mq->where('is_published', true);
                            },
                        ]);
                }]);

            if ($request->has('status')) {
                $query->where('status', $request->status);
            }

            $perPage = min($request->get('per_page', 15), 100);
            $enrollments = $query->latest('enrolled_at')->paginate($perPage);

            $enrollments->setCollection(
                $enrollments->getCollection()
                    ->map(function ($enrollment) {
                        $course = $enrollment->course;
                        if (! $course) {
                            return null;
                        }

                        $course->setAttribute('enrollment_id', $enrollment->id);
                        $course->setAttribute('enrollment_status', $enrollment->status);
                        $course->setAttribute('progress', $enrollment->progress);
                        $course->setAttribute('enrolled_at', $enrollment->enrolled_at);

                        return $course;
                    })
                    ->filter()
                    ->values()
            );

            return $this->sendPaginatedResponse($enrollments);
        }

        $query = Course::query()
            ->where('teacher_id', $user->id)
            ->with([
                'category:id,name',
                'classroom:id,name',
                'classrooms:id,name',
            ])
            ->withCount([
                'operationalEnrollments as students_count',
                'modules',
            ]);

        if ($request->has('status')) {
            $query->where('status', $request->status);
        }

        $perPage = min($request->get('per_page', 15), 100);
        $courses = $query->latest()->paginate($perPage);

        $courses->getCollection()->transform(function (Course $course) {
            $classroomNames = $course->classrooms->pluck('name')->filter()->values();
            if ($classroomNames->isEmpty() && $course->classroom?->name) {
                $classroomNames = collect([$course->classroom->name]);
            }

            $course->setAttribute('classroom_names', $classroomNames);
            $course->unsetRelation('classroom');
            $course->unsetRelation('classrooms');

            return $course;
        });

        return $this->sendPaginatedResponse($courses);
    }

    /**
     * Get my enrollments (as student)
     */
    public function myEnrollments(Request $request): JsonResponse
    {
        $query = Enrollment::query()
            ->where('user_id', auth()->id())
            ->whereIn('status', ['active', 'completed'])
            ->whereHas('course', function ($q) {
                $q->where('status', 'published');
            })
            ->with(['course' => function ($q) {
                $q->with([
                    'teacher:id,name,avatar',
                    'category:id,name',
                    'department:id,name,code',
                    'gradeLevel:id,name',
                    'classroom:id,name',
                    'classrooms:id,name',
                    'modules' => function ($mq) {
                        $mq->orderBy('order')
                            ->where('is_published', true)
                            ->with(['lessons' => function ($lq) {
                                $lq->where('is_published', true)->orderBy('order')->select([
                                    'id',
                                    'module_id',
                                    'title',
                                    'type',
                                    'order',
                                ]);
                            }]);
                    },
                ])
                    ->withCount([
                        'modules' => function ($mq) {
                            $mq->where('is_published', true);
                        },
                    ]);
            }]);

        if ($request->has('status')) {
            $query->where('status', $request->status);
        }

        $perPage = min($request->get('per_page', 15), 100);
        $enrollments = $query->latest('enrolled_at')->paginate($perPage);

        $enrollmentIds = $enrollments->getCollection()->pluck('id')->all();
        $completedMap = LessonProgress::query()
            ->where('user_id', auth()->id())
            ->where('is_completed', true)
            ->whereIn('enrollment_id', $enrollmentIds)
            ->get(['enrollment_id', 'lesson_id'])
            ->groupBy('enrollment_id')
            ->map(function ($items) {
                return $items->pluck('lesson_id')->values();
            });

        $courseIds = $enrollments->getCollection()->pluck('course_id')->filter()->unique()->values();

        // Per-course quiz/assignment stats (not a blended cross-course average).
        // Quiz/Assignment only carry lesson_id, so course scoping goes through
        // lesson -> module -> course_id (Enrollment::calculateGrade() uses the
        // wrong "quiz.module"/"assignment.module" shortcut and would error if
        // it were ever actually called).
        $quizStatsByCourse = QuizAttempt::query()
            ->select([
                'modules.course_id',
                DB::raw('COUNT(*) as attempts_count'),
                DB::raw('AVG(quiz_attempts.percentage) as avg_percentage'),
            ])
            ->join('quizzes', 'quiz_attempts.quiz_id', '=', 'quizzes.id')
            ->join('lessons', 'quizzes.lesson_id', '=', 'lessons.id')
            ->join('modules', 'lessons.module_id', '=', 'modules.id')
            ->where('quiz_attempts.user_id', auth()->id())
            ->whereIn('modules.course_id', $courseIds)
            ->whereIn('quiz_attempts.status', ['submitted', 'graded'])
            ->groupBy('modules.course_id')
            ->get()
            ->keyBy('course_id');

        $assignmentStatsByCourse = Submission::query()
            ->select([
                'modules.course_id',
                DB::raw('COUNT(*) as submissions_count'),
                DB::raw('AVG(submissions.score) as avg_score'),
            ])
            ->join('assignments', 'submissions.assignment_id', '=', 'assignments.id')
            ->join('lessons', 'assignments.lesson_id', '=', 'lessons.id')
            ->join('modules', 'lessons.module_id', '=', 'modules.id')
            ->where('submissions.user_id', auth()->id())
            ->whereIn('modules.course_id', $courseIds)
            ->where('submissions.status', 'graded')
            ->groupBy('modules.course_id')
            ->get()
            ->keyBy('course_id');

        // Totals so the UI can show "attempted/total" rather than a bare
        // attempt count with no denominator.
        $quizTotalsByCourse = Quiz::query()
            ->select(['modules.course_id', DB::raw('COUNT(*) as total_quizzes')])
            ->join('lessons', 'quizzes.lesson_id', '=', 'lessons.id')
            ->join('modules', 'lessons.module_id', '=', 'modules.id')
            ->where('quizzes.is_published', true)
            ->whereIn('modules.course_id', $courseIds)
            ->groupBy('modules.course_id')
            ->get()
            ->keyBy('course_id');

        $assignmentTotalsByCourse = Assignment::query()
            ->select(['modules.course_id', DB::raw('COUNT(*) as total_assignments')])
            ->join('lessons', 'assignments.lesson_id', '=', 'lessons.id')
            ->join('modules', 'lessons.module_id', '=', 'modules.id')
            ->where('assignments.is_published', true)
            ->whereIn('modules.course_id', $courseIds)
            ->groupBy('modules.course_id')
            ->get()
            ->keyBy('course_id');

        $enrollments->setCollection(
            $enrollments->getCollection()->map(function ($enrollment) use ($completedMap, $quizStatsByCourse, $assignmentStatsByCourse, $quizTotalsByCourse, $assignmentTotalsByCourse) {
                $course = $enrollment->course;
                $completedLessonIds = collect($completedMap->get($enrollment->id, []));

                $allLessons = collect($course?->modules ?? [])
                    ->sortBy('order')
                    ->flatMap(function ($module) {
                        return collect($module->lessons ?? [])
                            ->sortBy('order')
                            ->map(function ($lesson) use ($module) {
                                return [
                                    'id' => $lesson->id,
                                    'title' => $lesson->title,
                                    'type' => $lesson->type,
                                    'module_id' => $module->id,
                                    'module_title' => $module->title,
                                ];
                            });
                    })
                    ->values();

                $totalLessons = $allLessons->count();
                $completedLessons = $allLessons
                    ->whereIn('id', $completedLessonIds)
                    ->count();

                $computedProgress = $totalLessons > 0
                    ? round(($completedLessons / $totalLessons) * 100, 2)
                    : 0;

                $nextLesson = $allLessons->first(function ($lesson) use ($completedLessonIds) {
                    return ! $completedLessonIds->contains($lesson['id']);
                });
                $firstLesson = $allLessons->first();

                if ($course) {
                    $classroomNames = $course->classrooms->pluck('name')->filter()->values();
                    if ($classroomNames->isEmpty() && $course->classroom?->name) {
                        $classroomNames = collect([$course->classroom->name]);
                    }

                    $course->setAttribute('teacher_name', $course->teacher?->name);
                    $course->setAttribute('category_name', $course->category?->name);
                    $course->setAttribute('department_name', $course->department?->name);
                    $course->setAttribute('department_code', $course->department?->code);
                    $course->setAttribute('grade_level_name', $course->gradeLevel?->name);
                    $course->setAttribute('classroom_names', $classroomNames);
                    $course->unsetRelation('modules');
                    $course->unsetRelation('department');
                    $course->unsetRelation('gradeLevel');
                    $course->unsetRelation('classroom');
                    $course->unsetRelation('classrooms');
                }

                $enrollment->setAttribute('progress', $computedProgress);
                $enrollment->setAttribute('completed_lessons', $completedLessons);
                $enrollment->setAttribute('total_lessons', $totalLessons);
                $enrollment->setAttribute('next_lesson', $nextLesson ?: null);
                $enrollment->setAttribute('first_lesson', $firstLesson ?: null);

                $quizStats = $quizStatsByCourse->get($enrollment->course_id);
                $assignmentStats = $assignmentStatsByCourse->get($enrollment->course_id);
                $quizTotal = $quizTotalsByCourse->get($enrollment->course_id);
                $assignmentTotal = $assignmentTotalsByCourse->get($enrollment->course_id);

                $enrollment->setAttribute('quiz_attempts_count', (int) ($quizStats->attempts_count ?? 0));
                $enrollment->setAttribute('total_quizzes', (int) ($quizTotal->total_quizzes ?? 0));
                $enrollment->setAttribute(
                    'quiz_average_percentage',
                    $quizStats ? round((float) $quizStats->avg_percentage, 2) : null
                );
                $enrollment->setAttribute('assignment_submissions_count', (int) ($assignmentStats->submissions_count ?? 0));
                $enrollment->setAttribute('total_assignments', (int) ($assignmentTotal->total_assignments ?? 0));
                $enrollment->setAttribute(
                    'assignment_average_score',
                    $assignmentStats ? round((float) $assignmentStats->avg_score, 2) : null
                );

                return $enrollment;
            })
        );

        return $this->sendPaginatedResponse($enrollments);
    }

    /**
     * Upcoming assignment/quiz deadlines for the authenticated student.
     * Scoped to status='active' enrollments only, so completed/expired/
     * cancelled courses never surface a deadline (archived courses don't
     * need one — the student is no longer expected to act on them).
     */
    public function myUpcomingDeadlines(): JsonResponse
    {
        $userId = auth()->id();

        $courseIds = Enrollment::query()
            ->where('user_id', $userId)
            ->where('status', 'active')
            ->pluck('course_id');

        if ($courseIds->isEmpty()) {
            return $this->sendResponse([]);
        }

        $windowStart = now()->subDay();
        $windowEnd = now()->addDays(30);

        $assignments = Assignment::query()
            ->select([
                'assignments.id',
                'assignments.title',
                'assignments.due_date',
                'courses.title as course_title',
            ])
            ->join('lessons', 'assignments.lesson_id', '=', 'lessons.id')
            ->join('modules', 'lessons.module_id', '=', 'modules.id')
            ->join('courses', 'modules.course_id', '=', 'courses.id')
            ->where('assignments.is_published', true)
            ->whereIn('modules.course_id', $courseIds)
            ->whereNotNull('assignments.due_date')
            ->whereBetween('assignments.due_date', [$windowStart, $windowEnd])
            ->get()
            ->map(function ($row) {
                return [
                    'id' => $row->id,
                    'type' => 'assignment',
                    'title' => $row->title,
                    'course_title' => $row->course_title,
                    'due_date' => $row->due_date,
                    'is_overdue' => \Illuminate\Support\Carbon::parse($row->due_date)->isPast(),
                ];
            });

        $quizzes = Quiz::query()
            ->select([
                'quizzes.id',
                'quizzes.title',
                'quizzes.available_until',
                'courses.title as course_title',
            ])
            ->join('lessons', 'quizzes.lesson_id', '=', 'lessons.id')
            ->join('modules', 'lessons.module_id', '=', 'modules.id')
            ->join('courses', 'modules.course_id', '=', 'courses.id')
            ->where('quizzes.is_published', true)
            ->whereIn('modules.course_id', $courseIds)
            ->whereNotNull('quizzes.available_until')
            ->whereBetween('quizzes.available_until', [$windowStart, $windowEnd])
            ->get()
            ->map(function ($row) {
                return [
                    'id' => $row->id,
                    'type' => 'quiz',
                    'title' => $row->title,
                    'course_title' => $row->course_title,
                    'due_date' => $row->available_until,
                    'is_overdue' => \Illuminate\Support\Carbon::parse($row->available_until)->isPast(),
                ];
            });

        $deadlines = $assignments->concat($quizzes)
            ->sortBy('due_date')
            ->take(10)
            ->values();

        return $this->sendResponse($deadlines);
    }

    /**
     * Get enrollments for a specific course (teacher/admin)
     */
    public function courseEnrollments(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['nullable', 'string', 'in:all,active,completed'],
            'search' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $course = Course::find($id);

        if (! $course) {
            return $this->sendNotFound('Course not found');
        }

        // Check authorization - only course teacher or admin
        if ($course->teacher_id !== auth()->id() && ! auth()->user()->hasRole('admin')) {
            return $this->sendForbidden('You are not authorized to view enrollments for this course');
        }

        $operationalEnrollments = Enrollment::query()
            ->where('course_id', $id)
            ->whereIn('status', ['active', 'completed']);

        $summary = [
            'total_students' => (clone $operationalEnrollments)->count(),
            'completed_students' => (clone $operationalEnrollments)
                ->where('status', 'completed')
                ->count(),
            'active_students' => (clone $operationalEnrollments)
                ->where('status', 'active')
                ->count(),
            'average_score' => round((float) QuizAttempt::query()
                ->whereHas('quiz.lesson.module', function ($moduleQuery) use ($id) {
                    $moduleQuery->where('course_id', $id);
                })
                ->whereIn('user_id', (clone $operationalEnrollments)->pluck('user_id'))
                ->avg(DB::raw('COALESCE(percentage, score, 0)')), 2),
        ];

        $query = Enrollment::query()
            ->where('course_id', $id)
            ->with(['user:id,name,email,avatar']);

        if (! empty($validated['status']) && $validated['status'] !== 'all') {
            $query->where('status', $validated['status']);
        } else {
            $query->whereIn('status', ['active', 'completed']);
        }

        if (! empty($validated['search'])) {
            $search = trim($validated['search']);
            $query->whereHas('user', function ($userQuery) use ($search) {
                $userQuery->where(function ($match) use ($search) {
                    $match->where('name', 'ilike', "%{$search}%")
                        ->orWhere('email', 'ilike', "%{$search}%")
                        ->orWhereHas('studentProfile', function ($profileQuery) use ($search) {
                            $profileQuery->where('nis', 'ilike', "%{$search}%");
                        });
                });
            });
        }

        $perPage = (int) ($validated['per_page'] ?? 15);
        $enrollments = $query->latest('enrolled_at')->paginate($perPage);

        $lessonIds = Lesson::query()
            ->whereHas('module', function ($q) use ($id) {
                $q->where('course_id', $id);
            })
            ->pluck('id')
            ->all();

        $totalLessons = count($lessonIds);

        $enrollmentIds = $enrollments->getCollection()->pluck('id')->all();
        $userIds = $enrollments->getCollection()->pluck('user_id')->filter()->all();

        $completedByEnrollment = LessonProgress::query()
            ->whereIn('enrollment_id', $enrollmentIds)
            ->where('is_completed', true)
            ->selectRaw('enrollment_id, COUNT(DISTINCT lesson_id) AS completed_count')
            ->groupBy('enrollment_id')
            ->pluck('completed_count', 'enrollment_id');

        $quizAverageByUser = collect();
        $quizDetailsByUser = collect();
        if (! empty($userIds)) {
            $quizAttempts = QuizAttempt::query()
                ->with([
                    'quiz:id,title,lesson_id,passing_score',
                    'quiz.lesson:id,module_id,title',
                    'quiz.lesson.module:id,course_id,title',
                ])
                ->whereIn('user_id', $userIds)
                ->whereHas('quiz.lesson.module', function ($q) use ($id) {
                    $q->where('course_id', $id);
                })
                ->latest('submitted_at')
                ->get();

            $quizAverageByUser = QuizAttempt::query()
                ->whereIn('user_id', $userIds)
                ->whereHas('quiz.lesson.module', function ($q) use ($id) {
                    $q->where('course_id', $id);
                })
                ->selectRaw('user_id, AVG(COALESCE(percentage, score, 0)) AS avg_quiz')
                ->groupBy('user_id')
                ->pluck('avg_quiz', 'user_id');

            $quizDetailsByUser = $quizAttempts
                ->groupBy('user_id')
                ->map(function ($attempts) {
                    return $attempts
                        ->groupBy('quiz_id')
                        ->map(function ($quizAttempts) {
                            $latest = $quizAttempts->sortByDesc('submitted_at')->first();
                            $bestScore = $quizAttempts
                                ->map(fn ($attempt) => (float) ($attempt->percentage ?? $attempt->score ?? 0))
                                ->max();

                            return [
                                'quiz_id' => $latest->quiz_id,
                                'quiz_title' => $latest->quiz?->title ?? 'Quiz',
                                'lesson_title' => $latest->quiz?->lesson?->title,
                                'module_title' => $latest->quiz?->lesson?->module?->title,
                                'latest_attempt_id' => $latest->id,
                                'latest_score' => round((float) ($latest->percentage ?? $latest->score ?? 0), 2),
                                'best_score' => round((float) ($bestScore ?? 0), 2),
                                'status' => $latest->status,
                                'attempts_count' => $quizAttempts->count(),
                                'submitted_at' => $latest->submitted_at,
                                'teacher_review_required' => (bool) $latest->teacher_review_required,
                            ];
                        })
                        ->values()
                        ->all();
                });
        }

        $enrollments->setCollection(
            $enrollments->getCollection()->map(function ($enrollment) use ($completedByEnrollment, $quizAverageByUser, $quizDetailsByUser, $totalLessons) {
                $completedLessons = (int) ($completedByEnrollment[(string) $enrollment->id] ?? 0);
                $progress = $totalLessons > 0
                    ? round(($completedLessons / $totalLessons) * 100, 2)
                    : 0;

                $enrollment->setAttribute('completed_lessons', $completedLessons);
                $enrollment->setAttribute('total_lessons', $totalLessons);
                $enrollment->setAttribute('progress', $progress);
                $enrollment->setAttribute('quiz_average', round((float) ($quizAverageByUser[(string) $enrollment->user_id] ?? 0), 2));
                $enrollment->setAttribute('quiz_details', $quizDetailsByUser->get((string) $enrollment->user_id, []));

                return $enrollment;
            })
        );

        return $this->sendPaginatedResponse($enrollments, 'Success', [
            'summary' => $summary,
        ]);
    }

    /**
     * Admin: list all courses with teacher info.
     */
    public function adminCourses(Request $request): JsonResponse
    {
        $query = Course::query()
            ->select([
                'id',
                'title',
                'status',
                'thumbnail',
                'teacher_id',
                'category_id',
                'department_id',
                'grade_level_id',
                'classroom_id',
                'short_description',
                'description',
                'visibility',
                'created_at',
                'updated_at',
            ])
            ->with([
                'teacher:id,name,email',
                'category:id,name',
                'department:id,name,code',
                'gradeLevel:id,name',
                'classroom:id,name',
                'classrooms:id,name',
            ])
            ->withCount([
                'enrollments as students_count' => function ($query) {
                    $query->whereIn('status', ['active', 'completed']);
                },
                'modules',
                'lessons',
            ]);

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('teacher_id')) {
            $query->where('teacher_id', $request->teacher_id);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('title', 'ilike', "%{$search}%")
                    ->orWhere('description', 'ilike', "%{$search}%");
            });
        }

        $perPage = min((int) $request->get('per_page', 20), 100);
        $courses = $query->latest()->paginate($perPage);

        // Compute average progress per course
        $courseIds = collect($courses->items())->pluck('id');
        $enrollmentCounts = Enrollment::whereIn('course_id', $courseIds)
            ->whereIn('status', ['active', 'completed'])
            ->selectRaw('course_id, COUNT(*) AS total')
            ->groupBy('course_id')
            ->pluck('total', 'course_id');

        $progressData = $courseIds->isEmpty()
            ? collect()
            : DB::table('lesson_progress')
                ->join('enrollments', 'lesson_progress.enrollment_id', '=', 'enrollments.id')
                ->whereIn('enrollments.course_id', $courseIds)
                ->whereIn('enrollments.status', ['active', 'completed'])
                ->where('lesson_progress.is_completed', true)
                ->select('enrollments.course_id', DB::raw('COUNT(*) as completed'))
                ->groupBy('enrollments.course_id')
                ->pluck('completed', 'course_id');

        $courses->getCollection()->transform(function ($course) use ($enrollmentCounts, $progressData) {
            $data = $course->toArray();
            $data['thumbnail'] = ! empty($course->thumbnail)
                ? asset('storage/'.ltrim($course->thumbnail, '/'))
                : null;
            $data['category_name'] = $course->category?->name;
            $data['department_name'] = $course->department?->name;
            $data['department_code'] = $course->department?->code;
            $data['grade_level_name'] = $course->gradeLevel?->name;
            $data['classroom_name'] = $course->classroom?->name;
            $data['classroom_names'] = $course->classrooms->pluck('name')->values();
            $data['enrolled_count'] = (int) ($data['students_count'] ?? 0);
            $data['pending_submissions'] = 0;

            // Average progress
            $enrolled = (int) ($enrollmentCounts[$course->id] ?? 0);
            $completedCount = (int) ($progressData[$course->id] ?? 0);
            $totalLessons = (int) ($data['lessons_count'] ?? 0);
            $data['average_progress'] = Course::calculateAverageProgress(
                $completedCount,
                $enrolled,
                $totalLessons
            );

            unset($data['department'], $data['grade_level'], $data['gradeLevel'], $data['classroom'], $data['classrooms']);

            return $data;
        });

        return $this->sendPaginatedResponse($courses);
    }

    /**
     * Admin: transfer course ownership to another teacher.
     */
    public function transferTeacher(Request $request, string $id): JsonResponse
    {
        $course = Course::find($id);
        if (! $course) {
            return $this->sendNotFound('Course not found');
        }

        $request->validate([
            'teacher_id' => 'required|uuid|exists:users,id',
        ]);

        $teacher = User::find($request->teacher_id);
        if (! $teacher || ! $teacher->hasRole('teacher')) {
            return $this->sendError('Target user is not a teacher', [], 422);
        }

        $course->update([
            'teacher_id' => $teacher->id,
        ]);

        return $this->sendResponse(
            $course->fresh()->load(['teacher:id,name,email', 'category:id,name']),
            'Teacher transferred successfully'
        );
    }

    /**
     * Admin: add student enrollment to course.
     */
    public function adminAddCourseStudent(Request $request, string $id): JsonResponse
    {
        return $this->addCourseStudent($request, $id);
    }

    /**
     * Teacher/Admin: add student enrollment to course.
     */
    public function addCourseStudent(Request $request, string $id): JsonResponse
    {
        $course = Course::find($id);
        if (! $course) {
            return $this->sendNotFound('Course not found');
        }

        if (! $this->canManageCourseStudents($course)) {
            return $this->sendForbidden('You are not authorized to manage students for this course');
        }

        $request->validate([
            'student_id' => 'nullable|uuid|exists:users,id',
            'student_email' => 'nullable|email',
        ]);

        if (! $request->filled('student_id') && ! $request->filled('student_email')) {
            return $this->sendError('student_id or student_email is required', [], 422);
        }

        $student = null;
        if ($request->filled('student_id')) {
            $student = User::find($request->student_id);
        } elseif ($request->filled('student_email')) {
            $student = User::whereRaw('LOWER(email) = ?', [strtolower($request->student_email)])->first();
        }

        if (! $student || ! $student->hasRole('student')) {
            return $this->sendError('Student not found', [], 404);
        }

        $existing = Enrollment::where('course_id', $course->id)
            ->where('user_id', $student->id)
            ->first();

        if ($existing && in_array($existing->status, ['active', 'completed'], true)) {
            return $this->sendError('Student already enrolled in this course', [], 422);
        }

        $enrollment = $existing ?: new Enrollment([
            'course_id' => $course->id,
            'user_id' => $student->id,
        ]);
        $enrollment->fill([
            'enrolled_at' => $existing?->enrolled_at ?: now(),
            'status' => 'active',
            'completed_at' => null,
        ])->save();

        return $this->sendResponse($enrollment, 'Student enrolled successfully', 201);
    }

    /**
     * Admin: remove student enrollment from course.
     */
    public function adminRemoveCourseStudent(string $id, string $enrollmentId): JsonResponse
    {
        return $this->removeCourseStudent($id, $enrollmentId);
    }

    /**
     * Teacher/Admin: remove student enrollment from course.
     */
    public function removeCourseStudent(string $id, string $enrollmentId): JsonResponse
    {
        $course = Course::find($id);
        if (! $course) {
            return $this->sendNotFound('Course not found');
        }

        if (! $this->canManageCourseStudents($course)) {
            return $this->sendForbidden('You are not authorized to manage students for this course');
        }

        $enrollment = Enrollment::where('id', $enrollmentId)
            ->where('course_id', $course->id)
            ->first();

        if (! $enrollment) {
            return $this->sendNotFound('Enrollment not found');
        }

        // Preserve learning evidence; removal only deactivates roster access.
        $enrollment->update(['status' => 'cancelled']);

        return $this->sendResponse(null, 'Student removed from course successfully');
    }

    /**
     * Teacher/Admin: list students available to add into a course.
     */
    public function courseAvailableStudents(string $id): JsonResponse
    {
        $course = Course::with('classrooms:id')->find($id);
        if (! $course) {
            return $this->sendNotFound('Course not found');
        }

        if (! $this->canManageCourseStudents($course)) {
            return $this->sendForbidden('You are not authorized to view available students for this course');
        }

        $enrolledUserIds = Enrollment::where('course_id', $course->id)
            ->whereIn('status', ['active', 'completed'])
            ->pluck('user_id')
            ->toArray();
        $query = User::query()
            ->role('student')
            ->select(['id', 'name', 'email'])
            ->whereNotIn('id', $enrolledUserIds)
            ->orderBy('name');

        $students = $query->get();

        return $this->sendResponse($students);
    }

    private function canManageCourseStudents(Course $course): bool
    {
        $user = auth()->user();
        if (! $user) {
            return false;
        }

        return $user->hasRole('admin') || $course->teacher_id === $user->id;
    }

    private function syncStudentsFromClassrooms(Course $course, array $classroomIds, ?string $academicYearId): void
    {
        $studentIdsQuery = ClassroomStudent::query()
            ->whereIn('classroom_id', $classroomIds)
            ->where('status', 'active')
            ->select('student_id')
            ->distinct();

        if (! empty($academicYearId)) {
            $studentIdsQuery->where('academic_year_id', $academicYearId);
        }

        $studentIds = $studentIdsQuery->pluck('student_id')->toArray();

        // Students outside the newly selected classrooms must leave the active
        // roster automatically. Cancellation preserves the enrollment row and
        // all evidence linked through it (progress, submissions, and attempts).
        $removedEnrollments = Enrollment::query()
            ->where('course_id', $course->id)
            ->whereIn('status', ['active', 'completed']);

        if (! empty($studentIds)) {
            $removedEnrollments->whereNotIn('user_id', $studentIds);
        }

        $removedEnrollments->update([
            'status' => 'cancelled',
            'updated_at' => now(),
        ]);

        if (empty($studentIds)) {
            return;
        }

        $existingIds = Enrollment::query()
            ->where('course_id', $course->id)
            ->whereIn('user_id', $studentIds)
            ->pluck('user_id')
            ->toArray();

        // Re-activate a historical row instead of inserting a duplicate or
        // discarding its lesson/assessment evidence.
        Enrollment::query()
            ->where('course_id', $course->id)
            ->whereIn('user_id', $studentIds)
            ->whereIn('status', ['cancelled', 'expired'])
            ->update([
                'status' => 'active',
                'completed_at' => null,
                'updated_at' => now(),
            ]);

        $insertRows = [];
        $now = now();
        foreach ($studentIds as $studentId) {
            if (in_array($studentId, $existingIds, true)) {
                continue;
            }

            $insertRows[] = [
                'id' => (string) Str::uuid(),
                'course_id' => $course->id,
                'user_id' => $studentId,
                'enrolled_at' => $now,
                'status' => 'active',
                'progress' => 0,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if (! empty($insertRows)) {
            Enrollment::insert($insertRows);
        }
    }
}
