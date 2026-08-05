<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TeacherProfile extends Model
{
  use HasFactory, HasUuids;

  protected $fillable = [
    'user_id',
    'nip',
    'nuptk',
    'department_id',
    'gender',
    'birth_date',
    'address',
    'education_level',
    'education_major',
    'join_date',
    'employment_status',
    'expertise',
    'is_active',
  ];

  protected $casts = [
    'birth_date' => 'date',
    'join_date' => 'date',
    'expertise' => 'array',
    'is_active' => 'boolean',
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
   * Scope for active teachers
   */
  public function scopeActive($query)
  {
    return $query->where('is_active', true);
  }
}
