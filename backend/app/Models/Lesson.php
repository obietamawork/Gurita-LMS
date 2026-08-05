<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Lesson extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = [
        'module_id',
        'title',
        'description',
        'type', // video, text, pdf, quiz, assignment, live
        'content',
        'video_url',
        'video_provider', // youtube, vimeo, local
        'attachment',
        'duration_minutes',
        'order',
        'is_published',
        'is_free_preview', // Preview lesson
        'resources', // Additional learning resources
        'meta_data',
    ];

    protected $casts = [
        'order' => 'integer',
        'is_published' => 'boolean',
        'is_free_preview' => 'boolean',
        'duration_minutes' => 'integer',
        'resources' => 'array',
        'meta_data' => 'array',
    ];

    /**
     * Accessor for content_type (alias for type)
     */
    public function getContentTypeAttribute()
    {
        return $this->type;
    }

    /**
     * Mutator for content_type
     */
    public function setContentTypeAttribute($value)
    {
        $this->attributes['type'] = $value;
    }

    /**
     * Module this lesson belongs to
     */
    public function module(): BelongsTo
    {
        return $this->belongsTo(Module::class);
    }

    /**
     * Get course through module
     */
    public function course()
    {
        return $this->module->course();
    }

    /**
     * Users who completed this lesson
     */
    public function completedBy(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'lesson_completions')
            ->withPivot('completed_at')
            ->withTimestamps();
    }

    /**
     * Progress records
     */
    public function progress(): HasMany
    {
        return $this->hasMany(LessonProgress::class);
    }

    /**
     * Scopes
     */
    public function scopePublished($query)
    {
        return $query->where('is_published', true);
    }

    public function scopeFree($query)
    {
        return $query->where('is_free', true);
    }
}
