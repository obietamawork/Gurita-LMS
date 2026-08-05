<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Department extends Model
{
  use HasFactory, HasUuids, SoftDeletes;

  protected $fillable = [
    'code',
    'name',
    'description',
    'head_teacher_id',
    'is_active',
    'sort_order',
  ];

  protected $casts = [
    'is_active' => 'boolean',
  ];

  /**
   * Get the head teacher of this department
   */
  public function headTeacher(): BelongsTo
  {
    return $this->belongsTo(User::class, 'head_teacher_id');
  }

  /**
   * Get all classrooms in this department
   */
  public function classrooms(): HasMany
  {
    return $this->hasMany(Classroom::class);
  }

  /**
   * Get all students in this department
   */
  public function studentProfiles(): HasMany
  {
    return $this->hasMany(StudentProfile::class);
  }

  /**
   * Get all teachers in this department
   */
  public function teacherProfiles(): HasMany
  {
    return $this->hasMany(TeacherProfile::class);
  }

  /**
   * Scope for active departments
   */
  public function scopeActive($query)
  {
    return $query->where('is_active', true);
  }
}
