<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Question extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = [
        'quiz_id',
        'type', // multiple_choice, true_false, short_answer, essay, matching
        'question',
        'explanation',
        'points',
        'order',
        'options', // JSON for multiple choice options
        'correct_answer', // For auto-grading
        'matching_pairs', // JSON for matching questions
        'meta_data',
    ];

    protected $casts = [
        'points' => 'integer',
        'order' => 'integer',
        'options' => 'array',
        'correct_answer' => 'array',
        'matching_pairs' => 'array',
        'meta_data' => 'array',
    ];

    /**
     * Backward-compatible accessor for legacy field naming.
     */
    public function getQuestionTextAttribute(): string
    {
        return (string) ($this->attributes['question'] ?? '');
    }

    /**
     * Backward-compatible mutator for legacy field naming.
     */
    public function setQuestionTextAttribute($value): void
    {
        $this->attributes['question'] = $value;
    }

    /**
     * Quiz this question belongs to
     */
    public function quiz(): BelongsTo
    {
        return $this->belongsTo(Quiz::class);
    }

    /**
     * Answers to this question
     */
    public function answers(): HasMany
    {
        return $this->hasMany(QuestionAnswer::class);
    }

    /**
     * Check if answer is correct (for auto-grading)
     */
    public function isCorrect(string $answer): bool
    {
        switch ($this->type) {
            case 'multiple_choice':
            case 'true_false':
                return strtolower(trim($answer)) === strtolower(trim($this->correct_answer));

            case 'short_answer':
                // Case-insensitive comparison with trimming
                $correctAnswers = is_array($this->correct_answer)
                    ? $this->correct_answer
                    : [$this->correct_answer];

                foreach ($correctAnswers as $correct) {
                    if (strtolower(trim($answer)) === strtolower(trim($correct))) {
                        return true;
                    }
                }
                return false;

            case 'matching':
                // Compare matching pairs
                $userPairs = json_decode($answer, true);
                return $userPairs === $this->matching_pairs;

            default:
                // Essay and other types need manual grading
                return false;
        }
    }

    /**
     * Calculate score for partial credit (matching questions)
     */
    public function calculateScore(string $answer): float
    {
        if ($this->type !== 'matching') {
            return $this->isCorrect($answer) ? $this->points : 0;
        }

        // Partial credit for matching
        $userPairs = json_decode($answer, true) ?? [];
        $correctPairs = $this->matching_pairs ?? [];

        if (empty($correctPairs)) {
            return 0;
        }

        $correctCount = 0;
        foreach ($correctPairs as $key => $value) {
            if (isset($userPairs[$key]) && $userPairs[$key] === $value) {
                $correctCount++;
            }
        }

        return ($correctCount / count($correctPairs)) * $this->points;
    }
}
