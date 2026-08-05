<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LessonProgress extends Model
{
  use HasFactory, HasUuids;

  protected $table = 'lesson_progress';

  protected $fillable = [
    'user_id',
    'lesson_id',
    'enrollment_id',
    'is_completed',
    'watch_time_seconds',
    'total_duration_seconds',
    'progress_percentage',
    'started_at',
    'completed_at',
  ];

  protected $casts = [
    'is_completed' => 'boolean',
    'watch_time_seconds' => 'integer',
    'total_duration_seconds' => 'integer',
    'progress_percentage' => 'float',
    'started_at' => 'datetime',
    'completed_at' => 'datetime',
  ];

  public function user(): BelongsTo
  {
    return $this->belongsTo(User::class);
  }

  public function lesson(): BelongsTo
  {
    return $this->belongsTo(Lesson::class);
  }

  public function enrollment(): BelongsTo
  {
    return $this->belongsTo(Enrollment::class);
  }
}
