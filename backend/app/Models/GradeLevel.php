<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class GradeLevel extends Model
{
  use HasFactory, HasUuids;

  protected $fillable = [
    'name',
    'level',
    'description',
    'is_active',
  ];

  protected $casts = [
    'is_active' => 'boolean',
  ];

  /**
   * Get all classrooms at this grade level
   */
  public function classrooms(): HasMany
  {
    return $this->hasMany(Classroom::class);
  }

  /**
   * Scope for active grade levels
   */
  public function scopeActive($query)
  {
    return $query->where('is_active', true);
  }
}
