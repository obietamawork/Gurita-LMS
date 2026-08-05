<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DiscussionReply extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = [
        'discussion_id',
        'user_id',
        'parent_id',
        'content',
        'is_solution',
        'meta_data',
    ];

    protected $casts = [
        'is_solution' => 'boolean',
        'meta_data' => 'array',
    ];

    /**
     * Discussion this reply belongs to
     */
    public function discussion(): BelongsTo
    {
        return $this->belongsTo(Discussion::class);
    }

    /**
     * User who made the reply
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Parent reply (for nested replies)
     */
    public function parent(): BelongsTo
    {
        return $this->belongsTo(DiscussionReply::class, 'parent_id');
    }

    /**
     * Child replies
     */
    public function children()
    {
        return $this->hasMany(DiscussionReply::class, 'parent_id');
    }

    /**
     * Mark as solution
     */
    public function markAsSolution(): void
    {
        // Unmark other solutions in the same discussion
        self::where('discussion_id', $this->discussion_id)
            ->where('is_solution', true)
            ->update(['is_solution' => false]);

        $this->is_solution = true;
        $this->save();
    }
}
