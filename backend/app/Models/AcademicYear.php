<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AcademicYear extends Model
{
  use HasFactory, HasUuids, SoftDeletes;

  protected $fillable = [
    'name',
    'start_date',
    'end_date',
    'is_active',
  ];

  protected $casts = [
    'start_date' => 'date',
    'end_date' => 'date',
    'is_active' => 'boolean',
  ];

  /**
   * Get all semesters in this academic year
   */
  public function semesters(): HasMany
  {
    return $this->hasMany(Semester::class);
  }

  /**
   * Get all classrooms in this academic year
   */
  public function classrooms(): HasMany
  {
    return $this->hasMany(Classroom::class);
  }

  /**
   * Scope for active academic year
   */
  public function scopeActive($query)
  {
    return $query->where('is_active', true);
  }

  /**
   * Scope for current academic year
   */
  public function scopeCurrent($query)
  {
    return $query->where('is_active', true)->first();
  }
}
