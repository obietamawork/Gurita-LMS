<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class QuizAttempt extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = [
        'quiz_id',
        'user_id',
        'attempt_number',
        'started_at',
        'submitted_at',
        'graded_at',
        'score',
        'total_points',
        'percentage',
        'passed',
        'time_spent_seconds',
        'ip_address',
        'user_agent',
        'answers', // JSON snapshot of all answers
        'status',
        'grading_source',
        'ai_score',
        'manual_score',
        'teacher_review_required',
        'ai_feedback',
        'flagged', // For suspicious activity
        'flag_reason',
    ];

    protected $casts = [
        'started_at' => 'datetime',
        'submitted_at' => 'datetime',
        'graded_at' => 'datetime',
        'score' => 'float',
        'ai_score' => 'float',
        'manual_score' => 'float',
        'total_points' => 'integer',
        'percentage' => 'float',
        'passed' => 'boolean',
        'time_spent_seconds' => 'integer',
        'answers' => 'array',
        'teacher_review_required' => 'boolean',
        'ai_feedback' => 'array',
        'flagged' => 'boolean',
    ];

    /**
     * Quiz being attempted
     */
    public function quiz(): BelongsTo
    {
        return $this->belongsTo(Quiz::class);
    }

    /**
     * User taking the quiz
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Individual answers
     */
    public function answers(): HasMany
    {
        return $this->hasMany(QuestionAnswer::class);
    }

    /**
     * Calculate and set results
     */
    public function calculateResults(): void
    {
        $totalPoints = $this->quiz->questions()->sum('points');
        $earnedPoints = $this->answers()->sum('points_earned');

        $this->total_points = $totalPoints;
        $this->score = $earnedPoints;
        $this->percentage = $totalPoints > 0 ? ($earnedPoints / $totalPoints) * 100 : 0;
        $this->passed = $this->percentage >= $this->quiz->passing_score;
        $this->submitted_at = now();
        $this->graded_at = now();
        $this->status = 'graded';

        if ($this->started_at) {
            $this->time_spent_seconds = now()->diffInSeconds($this->started_at);
        }

        $this->save();
    }

    /**
     * Check for suspicious activity
     */
    public function checkForSuspiciousActivity(): void
    {
        $reasons = [];

        // Check if completed too fast
        $minTimePerQuestion = 5; // seconds
        $expectedMinTime = $this->quiz->questions()->count() * $minTimePerQuestion;

        if ($this->time_spent_seconds && $this->time_spent_seconds < $expectedMinTime) {
            $reasons[] = 'Completed unusually fast';
        }

        // Check if score is suspiciously perfect
        if ($this->percentage === 100.0) {
            $previousAttempts = self::where('user_id', $this->user_id)
                ->where('quiz_id', $this->quiz_id)
                ->where('id', '!=', $this->id)
                ->avg('percentage');

            if ($previousAttempts && $previousAttempts < 50) {
                $reasons[] = 'Dramatic improvement from previous attempts';
            }
        }

        if (!empty($reasons)) {
            $this->flagged = true;
            $this->flag_reason = implode('; ', $reasons);
            $this->save();
        }
    }

    /**
     * Scopes
     */
    public function scopeCompleted($query)
    {
        return $query->whereIn('status', ['submitted', 'graded']);
    }

    public function scopePassed($query)
    {
        return $query->where('passed', true);
    }

    public function scopeFlagged($query)
    {
        return $query->where('flagged', true);
    }
}
