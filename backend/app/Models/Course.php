<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Spatie\Activitylog\Models\Concerns\LogsActivity;
use Spatie\Activitylog\Support\LogOptions;

class Course extends Model
{
    use HasFactory, HasUuids, LogsActivity, SoftDeletes;

    protected $fillable = [
        'title',
        'slug',
        'description',
        'short_description',
        'thumbnail',
        'teacher_id',
        'category_id',
        'department_id',
        'grade_level_id',
        'classroom_id',
        'academic_year_id',
        'semester_id',
        'visibility',
        'status', // draft, published, archived
        'is_featured',
        'price',
        'duration_hours',
        'requirements',
        'what_you_will_learn',
        'tags',
        'is_free',
        'certificate_enabled',
    ];

    protected $casts = [
        'is_featured' => 'boolean',
        'price' => 'decimal:2',
        'duration_hours' => 'integer',
        'requirements' => 'array',
        'what_you_will_learn' => 'array',
        'tags' => 'array',
        'is_free' => 'boolean',
        'certificate_enabled' => 'boolean',
    ];

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly(['title', 'status', 'teacher_id'])
            ->logOnlyDirty();
    }

    /**
     * Teacher/Instructor who created the course
     */
    public function teacher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'teacher_id')->withTrashed();
    }

    /**
     * Category of the course
     */
    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    /**
     * Department (Jurusan) for this course
     */
    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    /**
     * Grade level for this course
     */
    public function gradeLevel(): BelongsTo
    {
        return $this->belongsTo(GradeLevel::class);
    }

    /**
     * Specific classroom for this course (legacy - single classroom)
     */
    public function classroom(): BelongsTo
    {
        return $this->belongsTo(Classroom::class);
    }

    /**
     * Multiple classrooms for this course (many-to-many)
     */
    public function classrooms(): BelongsToMany
    {
        return $this->belongsToMany(Classroom::class, 'course_classroom')
            ->withTimestamps();
    }

    /**
     * Academic year
     */
    public function academicYear(): BelongsTo
    {
        return $this->belongsTo(AcademicYear::class);
    }

    /**
     * Semester
     */
    public function semester(): BelongsTo
    {
        return $this->belongsTo(Semester::class);
    }

    /**
     * Modules in this course
     */
    public function modules(): HasMany
    {
        return $this->hasMany(Module::class)->orderBy('order');
    }

    /**
     * Students enrolled in this course
     */
    public function students(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'enrollments')
            ->withPivot(['enrolled_at', 'completed_at', 'progress', 'grade'])
            ->withTimestamps();
    }

    /**
     * Enrollments
     */
    public function enrollments(): HasMany
    {
        return $this->hasMany(Enrollment::class);
    }

    /**
     * Enrollments that belong in current course rosters and progress metrics.
     * Cancelled/expired rows remain available as history but never inflate cards.
     */
    public function operationalEnrollments(): HasMany
    {
        return $this->hasMany(Enrollment::class)
            ->whereIn('status', ['active', 'completed']);
    }

    /**
     * Announcements for this course
     */
    public function announcements(): HasMany
    {
        return $this->hasMany(Announcement::class)->latest();
    }

    /**
     * Forum discussions
     */
    public function discussions(): HasMany
    {
        return $this->hasMany(Discussion::class);
    }

    /**
     * Get all lessons through modules
     */
    public function lessons()
    {
        return $this->hasManyThrough(Lesson::class, Module::class);
    }

    /**
     * Calculate a defensive course-wide completion percentage.
     *
     * The denominator is enrollment x lesson, never enrollment x module.
     * Clamping also protects historical/duplicate evidence from leaking an
     * impossible percentage into API clients.
     */
    public static function calculateAverageProgress(
        int $completedLessonRecords,
        int $enrollmentCount,
        int $lessonCount
    ): float {
        if ($enrollmentCount <= 0 || $lessonCount <= 0) {
            return 0.0;
        }

        $denominator = $enrollmentCount * $lessonCount;
        $percentage = ($completedLessonRecords / $denominator) * 100;

        return round(min(100, max(0, $percentage)), 2);
    }

    /**
     * Scopes
     */
    public function scopePublished($query)
    {
        return $query->where('status', 'published');
    }

    public function scopeFeatured($query)
    {
        return $query->where('is_featured', true);
    }

    /**
     * Scope to filter by department
     */
    public function scopeForDepartment($query, string $departmentId)
    {
        return $query->where(function ($q) use ($departmentId) {
            $q->where('visibility', 'public')
                ->orWhere(function ($q2) use ($departmentId) {
                    $q2->whereIn('visibility', ['department', 'grade', 'classroom'])
                        ->where('department_id', $departmentId);
                });
        });
    }

    /**
     * Scope to filter by grade level
     */
    public function scopeForGradeLevel($query, string $gradeLevelId)
    {
        return $query->where(function ($q) use ($gradeLevelId) {
            $q->where('visibility', 'public')
                ->orWhere(function ($q2) use ($gradeLevelId) {
                    $q2->whereIn('visibility', ['grade', 'classroom'])
                        ->where('grade_level_id', $gradeLevelId);
                });
        });
    }

    /**
     * Scope to filter by classroom
     */
    public function scopeForClassroom($query, string $classroomId)
    {
        return $query->where(function ($q) use ($classroomId) {
            $q->where('visibility', 'public')
                ->orWhere(function ($q2) use ($classroomId) {
                    $q2->where('visibility', 'classroom')
                        ->where('classroom_id', $classroomId);
                });
        });
    }

    /**
     * Scope to get courses accessible by a student
     */
    public function scopeAccessibleByStudent($query, User $student)
    {
        $profile = $student->studentProfile;

        if (! $profile) {
            // Student without profile can only see public courses
            return $query->where('visibility', 'public');
        }

        return $query->where(function ($q) use ($profile) {
            // Public courses
            $q->where('visibility', 'public');

            // Department courses
            if ($profile->department_id) {
                $q->orWhere(function ($q2) use ($profile) {
                    $q2->where('visibility', 'department')
                        ->where('department_id', $profile->department_id);
                });
            }

            // Grade level courses
            if ($profile->classroom) {
                $q->orWhere(function ($q2) use ($profile) {
                    $q2->where('visibility', 'grade')
                        ->where('grade_level_id', $profile->classroom->grade_level_id);
                });

                // Classroom courses
                $q->orWhere(function ($q2) use ($profile) {
                    $q2->where('visibility', 'classroom')
                        ->where('classroom_id', $profile->classroom_id);
                });
            }
        });
    }

    /**
     * Check if course has available slots
     */
    public function hasAvailableSlots(): bool
    {
        if (! $this->max_students) {
            return true;
        }

        return $this->students()->count() < $this->max_students;
    }

    /**
     * Get total lessons count
     */
    public function getTotalLessonsAttribute(): int
    {
        return $this->modules()->withCount('lessons')->get()->sum('lessons_count');
    }

    /**
     * Get total duration
     */
    public function getTotalDurationAttribute(): int
    {
        return $this->lessons()->sum('duration_minutes');
    }
}
