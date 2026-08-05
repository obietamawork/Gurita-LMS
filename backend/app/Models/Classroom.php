<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Classroom extends Model
{
    use HasFactory, HasUuids, SoftDeletes;

    protected $fillable = [
        'department_id',
        'grade_level_id',
        'academic_year_id',
        'name',
        'full_name',
        'homeroom_teacher_id',
        'capacity',
        'is_active',
    ];

    protected $casts = [
        'is_active' => 'boolean',
    ];

    /**
     * Get the department
     */
    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class)->withTrashed();
    }

    /**
     * Get the grade level
     */
    public function gradeLevel(): BelongsTo
    {
        return $this->belongsTo(GradeLevel::class);
    }

    /**
     * Get the academic year
     */
    public function academicYear(): BelongsTo
    {
        return $this->belongsTo(AcademicYear::class)->withTrashed();
    }

    /**
     * Get the homeroom teacher
     */
    public function homeroomTeacher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'homeroom_teacher_id');
    }

    /**
     * Get students in this classroom
     */
    public function students(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'classroom_students', 'classroom_id', 'student_id')
            ->withPivot(['academic_year_id', 'student_number', 'status'])
            ->withTimestamps();
    }

    /**
     * Get classroom students (pivot records)
     */
    public function classroomStudents(): HasMany
    {
        return $this->hasMany(ClassroomStudent::class);
    }

    /**
     * Get teacher assignments for this classroom
     */
    public function teacherAssignments(): HasMany
    {
        return $this->hasMany(TeacherAssignment::class);
    }

    /**
     * Scope for active classrooms
     */
    public function scopeActive($query)
    {
        return $query->where('is_active', true);
    }

    /**
     * Generate full name from grade level and department
     */
    public static function generateFullName(GradeLevel $gradeLevel, Department $department, string $name): string
    {
        $classroomName = strtoupper(trim((string) preg_replace('/\s+/', ' ', $name)));
        $departmentCode = strtoupper($department->code);

        if (! str_starts_with($classroomName, $departmentCode.' ')) {
            $classroomName = $departmentCode.' '.$classroomName;
        }

        return strtoupper($gradeLevel->name).' '.$classroomName;
    }
}
