<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Module extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = [
        'course_id',
        'title',
        'description',
        'thumbnail',
        'order',
        'is_published',
        'unlock_date',
        'prerequisites',
    ];

    protected $casts = [
        'order' => 'integer',
        'is_published' => 'boolean',
        'unlock_date' => 'datetime',
        'prerequisites' => 'array',
    ];

    /**
     * Course this module belongs to
     */
    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    /**
     * Lessons in this module
     */
    public function lessons(): HasMany
    {
        return $this->hasMany(Lesson::class)->orderBy('order');
    }

    /**
     * Quizzes in this module
     */
    public function quizzes(): HasMany
    {
        return $this->hasMany(Quiz::class);
    }

    /**
     * Assignments in this module
     */
    public function assignments(): HasMany
    {
        return $this->hasMany(Assignment::class);
    }

    /**
     * Scopes
     */
    public function scopePublished($query)
    {
        return $query->where('is_published', true);
    }

    public function scopeUnlocked($query)
    {
        return $query->where(function ($q) {
            $q->whereNull('unlock_date')
              ->orWhere('unlock_date', '<=', now());
        });
    }
}
