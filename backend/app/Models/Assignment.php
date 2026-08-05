<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Assignment extends Model
{
    use HasFactory, HasUuids, SoftDeletes;

    protected $fillable = [
        'lesson_id',
        'title',
        'description',
        'instructions',
        'max_score',
        'passing_score',
        'due_date',
        'allow_late_submission',
        'late_penalty_percent',
        'allowed_file_types',
        'max_file_size_mb',
        'max_files',
        'is_published',
    ];

    protected $casts = [
        'max_score' => 'integer',
        'passing_score' => 'integer',
        'due_date' => 'datetime',
        'allow_late_submission' => 'boolean',
        'late_penalty_percent' => 'integer',
        'allowed_file_types' => 'array',
        'max_file_size_mb' => 'integer',
        'max_files' => 'integer',
        'is_published' => 'boolean',
    ];

    /**
     * Lesson this assignment belongs to
     */
    public function lesson(): BelongsTo
    {
        return $this->belongsTo(Lesson::class);
    }

    /**
     * Submissions for this assignment
     */
    public function submissions(): HasMany
    {
        return $this->hasMany(Submission::class);
    }

    /**
     * Check if assignment is overdue
     */
    public function isOverdue(): bool
    {
        return $this->due_date && now()->gt($this->due_date);
    }

    /**
     * Calculate late penalty
     */
    public function calculateLatePenalty(): float
    {
        if (!$this->isOverdue() || !$this->allow_late_submission) {
            return 0;
        }

        $daysLate = max(1, (int) ceil($this->due_date->diffInDays(now(), true)));

        return $daysLate * ($this->late_penalty_percent ?? 0);
    }

    /**
     * Check if submission is still allowed
     */
    public function canSubmit(): bool
    {
        if (!$this->is_published) {
            return false;
        }

        if (!$this->isOverdue()) {
            return true;
        }

        if (!$this->allow_late_submission) {
            return false;
        }

        return true;
    }

    /**
     * Scopes
     */
    public function scopePublished($query)
    {
        return $query->where('is_published', true);
    }

    public function scopeUpcoming($query)
    {
        return $query->where('due_date', '>', now());
    }

    public function scopeOverdue($query)
    {
        return $query->where('due_date', '<', now());
    }
}
