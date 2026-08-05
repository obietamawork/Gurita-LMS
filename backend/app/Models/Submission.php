<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Submission extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = [
        'assignment_id',
        'user_id',
        'content',
        'files',
        'submitted_at',
        'is_late',
        'late_days',
        'penalty_applied',
        'score',
        'feedback',
        'graded_by',
        'graded_at',
        'status', // draft, submitted, graded, returned
    ];

    protected $casts = [
        'files' => 'array',
        'submitted_at' => 'datetime',
        'is_late' => 'boolean',
        'late_days' => 'integer',
        'penalty_applied' => 'integer',
        'score' => 'float',
        'graded_at' => 'datetime',
    ];

    /**
     * Assignment this submission is for
     */
    public function assignment(): BelongsTo
    {
        return $this->belongsTo(Assignment::class);
    }

    /**
     * Student who submitted
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Teacher who graded
     */
    public function grader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'graded_by');
    }

    /**
     * Calculate final score with penalty
     */
    public function getFinalScoreAttribute(): float
    {
        if (!$this->score) {
            return 0;
        }

        $penalty = $this->penalty_applied ?? 0;
        $maxScore = $this->assignment->max_score;

        $penaltyAmount = ($maxScore * $penalty) / 100;
        return max(0, $this->score - $penaltyAmount);
    }

    /**
     * Submit the assignment
     */
    public function submit(): void
    {
        $assignment = $this->assignment;

        $this->submitted_at = now();
        $this->status = 'submitted';

        if ($assignment->isOverdue()) {
            $this->is_late = true;
            $this->late_days = max(1, (int) ceil($assignment->due_date->diffInDays(now(), true)));
            $this->penalty_applied = (int) $assignment->calculateLatePenalty();
        }

        $this->save();
    }

    /**
     * Grade the submission
     */
    public function grade(float $score, string $feedback, User $grader): void
    {
        $this->score = $score;
        $this->feedback = $feedback;
        $this->graded_by = $grader->id;
        $this->graded_at = now();
        $this->status = 'graded';
        $this->save();
    }

    /**
     * Scopes
     */
    public function scopeSubmitted($query)
    {
        return $query->where('status', 'submitted');
    }

    public function scopeGraded($query)
    {
        return $query->where('status', 'graded');
    }

    public function scopePending($query)
    {
        return $query->where('status', 'submitted')
            ->whereNull('graded_at');
    }

    public function scopeLate($query)
    {
        return $query->where('is_late', true);
    }
}
