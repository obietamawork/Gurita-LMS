<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TeacherAssignment extends Model
{
  use HasFactory, HasUuids;

  protected $fillable = [
    'teacher_id',
    'classroom_id',
    'course_id',
    'academic_year_id',
    'semester_id',
    'hours_per_week',
    'is_active',
  ];

  protected $casts = [
    'is_active' => 'boolean',
  ];

  /**
   * Get the teacher (user)
   */
  public function teacher(): BelongsTo
  {
    return $this->belongsTo(User::class, 'teacher_id');
  }

  /**
   * Get the classroom
   */
  public function classroom(): BelongsTo
  {
    return $this->belongsTo(Classroom::class);
  }

  /**
   * Get the course
   */
  public function course(): BelongsTo
  {
    return $this->belongsTo(Course::class);
  }

  /**
   * Get the academic year
   */
  public function academicYear(): BelongsTo
  {
    return $this->belongsTo(AcademicYear::class);
  }

  /**
   * Get the semester
   */
  public function semester(): BelongsTo
  {
    return $this->belongsTo(Semester::class);
  }

  /**
   * Scope for active assignments
   */
  public function scopeActive($query)
  {
    return $query->where('is_active', true);
  }
}
