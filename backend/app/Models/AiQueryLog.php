<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AiQueryLog extends Model
{
    use HasFactory, HasUuids;

    protected $table = 'ai_query_logs';

    protected $fillable = [
        'user_id',
        'course_id',
        'query_type', // quiz_generation, content_assist, study_help, grading_assist
        'prompt',
        'prompt_hash',
        'response',
        'model_used',
        'tokens_input',
        'tokens_output',
        'tokens_total',
        'response_time_ms',
        'is_cached',
        'cost',
        'flagged',
        'flag_reason',
        'ip_address',
        'user_agent',
        'meta_data',
    ];

    protected $casts = [
        'tokens_input' => 'integer',
        'tokens_output' => 'integer',
        'tokens_total' => 'integer',
        'response_time_ms' => 'integer',
        'is_cached' => 'boolean',
        'cost' => 'decimal:6',
        'flagged' => 'boolean',
        'meta_data' => 'array',
    ];

    /**
     * Hidden attributes (sensitive data)
     */
    protected $hidden = [
        'prompt',
        'response',
    ];

    /**
     * User who made the query
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Course context (if applicable)
     */
    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    /**
     * Flag suspicious query
     */
    public function flag(string $reason): void
    {
        $this->flagged = true;
        $this->flag_reason = $reason;
        $this->save();
    }

    /**
     * Check if query contains blocked content
     */
    public static function containsBlockedContent(string $prompt): bool
    {
        $blockedKeywords = config('ai.moderation.blocked_keywords', []);
        
        $promptLower = strtolower($prompt);
        
        foreach ($blockedKeywords as $keyword) {
            if (str_contains($promptLower, strtolower($keyword))) {
                return true;
            }
        }

        return false;
    }

    /**
     * Scopes
     */
    public function scopeFlagged($query)
    {
        return $query->where('flagged', true);
    }

    public function scopeByType($query, string $type)
    {
        return $query->where('query_type', $type);
    }

    public function scopeByUser($query, $userId)
    {
        return $query->where('user_id', $userId);
    }

    public function scopeRecent($query, int $hours = 24)
    {
        return $query->where('created_at', '>=', now()->subHours($hours));
    }

    /**
     * Get daily usage stats for user
     */
    public static function getDailyUsage($userId): array
    {
        return [
            'count' => self::where('user_id', $userId)
                ->whereDate('created_at', today())
                ->count(),
            'tokens' => self::where('user_id', $userId)
                ->whereDate('created_at', today())
                ->sum('tokens_total'),
        ];
    }
}
