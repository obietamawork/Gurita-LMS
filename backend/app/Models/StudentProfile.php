<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StudentProfile extends Model
{
  use HasFactory, HasUuids;

  protected $fillable = [
    'user_id',
    'nis',
    'nisn',
    'department_id',
    'classroom_id',
    'gender',
    'birth_date',
    'birth_place',
    'address',
    'parent_name',
    'parent_phone',
    'entry_year',
    'status',
  ];

  protected $casts = [
    'birth_date' => 'date',
    'entry_year' => 'integer',
  ];

  /**
   * Get the user
   */
  public function user(): BelongsTo
  {
    return $this->belongsTo(User::class);
  }

  /**
   * Get the department
   */
  public function department(): BelongsTo
  {
    return $this->belongsTo(Department::class);
  }

  /**
   * Get the current classroom
   */
  public function classroom(): BelongsTo
  {
    return $this->belongsTo(Classroom::class);
  }

  /**
   * Scope for active students
   */
  public function scopeActive($query)
  {
    return $query->where('status', 'active');
  }
}
