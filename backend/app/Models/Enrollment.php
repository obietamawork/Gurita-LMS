<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Enrollment extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = [
        'course_id',
        'user_id',
        'enrolled_at',
        'completed_at',
        'progress',
        'grade',
        'certificate_issued',
        'certificate_url',
        'status', // active, completed, expired, cancelled
        'expires_at',
        'meta_data',
    ];

    protected $casts = [
        'enrolled_at' => 'datetime',
        'completed_at' => 'datetime',
        'progress' => 'float',
        'grade' => 'float',
        'certificate_issued' => 'boolean',
        'expires_at' => 'datetime',
        'meta_data' => 'array',
    ];

    /**
     * Course enrolled in
     */
    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class)->withTrashed();
    }

    /**
     * Student enrolled
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class)->withTrashed();
    }

    /**
     * Update progress
     */
    public function updateProgress(): void
    {
        $course = $this->course;
        $totalLessons = $course->lessons()->count();

        if ($totalLessons === 0) {
            $this->progress = 0;
            $this->save();
            return;
        }

        $completedLessons = $this->user
            ->lessons()
            ->whereIn('lessons.id', $course->lessons()->pluck('lessons.id'))
            ->wherePivot('completed_at', '!=', null)
            ->count();

        $this->progress = ($completedLessons / $totalLessons) * 100;

        if ($this->progress >= 100) {
            $this->status = 'completed';
            $this->completed_at = now();
        }

        $this->save();
    }

    /**
     * Calculate final grade
     */
    public function calculateGrade(): float
    {
        $course = $this->course;
        $userId = $this->user_id;

        // Quiz scores (40%)
        $quizAvg = QuizAttempt::whereHas('quiz.module', function ($q) use ($course) {
            $q->where('course_id', $course->id);
        })
            ->where('user_id', $userId)
            ->completed()
            ->avg('percentage') ?? 0;

        // Assignment scores (60%)
        $assignmentAvg = Submission::whereHas('assignment.module', function ($q) use ($course) {
            $q->where('course_id', $course->id);
        })
            ->where('user_id', $userId)
            ->graded()
            ->avg('score') ?? 0;

        $this->grade = ($quizAvg * 0.4) + ($assignmentAvg * 0.6);
        $this->save();

        return $this->grade;
    }

    /**
     * Issue certificate
     */
    public function issueCertificate(): void
    {
        if ($this->status !== 'completed') {
            return;
        }

        // Generate certificate logic here
        $this->certificate_issued = true;
        $this->certificate_url = '/certificates/' . $this->id;
        $this->save();
    }

    /**
     * Scopes
     */
    public function scopeActive($query)
    {
        return $query->where('status', 'active');
    }

    public function scopeCompleted($query)
    {
        return $query->where('status', 'completed');
    }
}
