<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ClassroomStudent extends Model
{
  use HasFactory, HasUuids;

  protected $fillable = [
    'classroom_id',
    'student_id',
    'academic_year_id',
    'student_number',
    'status',
  ];

  /**
   * Get the classroom
   */
  public function classroom(): BelongsTo
  {
    return $this->belongsTo(Classroom::class);
  }

  /**
   * Get the student (user)
   */
  public function student(): BelongsTo
  {
    return $this->belongsTo(User::class, 'student_id');
  }

  /**
   * Get the academic year
   */
  public function academicYear(): BelongsTo
  {
    return $this->belongsTo(AcademicYear::class);
  }

  /**
   * Scope for active students
   */
  public function scopeActive($query)
  {
    return $query->where('status', 'active');
  }
}
