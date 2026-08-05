<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Semester extends Model
{
  use HasFactory, HasUuids;

  protected $fillable = [
    'academic_year_id',
    'semester',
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
   * Get the academic year
   */
  public function academicYear(): BelongsTo
  {
    return $this->belongsTo(AcademicYear::class);
  }

  /**
   * Scope for active semester
   */
  public function scopeActive($query)
  {
    return $query->where('is_active', true);
  }
}
