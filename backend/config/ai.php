<?php

return [
    /*
    |--------------------------------------------------------------------------
    | AI Service Configuration
    |--------------------------------------------------------------------------
    */

    // OpenRouter API Settings
    'openrouter' => [
        'api_key' => env('OPENROUTER_API_KEY'),
        'base_url' => env('OPENROUTER_BASE_URL', 'https://openrouter.ai/api/v1'),
        'default_model' => env('AI_DEFAULT_MODEL', 'anthropic/claude-3.5-sonnet'),
    ],

    // Available Models
    'models' => [
        'default' => 'anthropic/claude-3.5-sonnet',
        'fast' => 'anthropic/claude-3-haiku',
        'advanced' => 'anthropic/claude-3-opus',
        'gpt4' => 'openai/gpt-4-turbo',
    ],

    // Rate Limiting
    'rate_limit' => [
        'requests_per_minute' => env('AI_RATE_LIMIT', 10),
        'tokens_per_day' => env('AI_TOKENS_PER_DAY', 100000),
    ],

    // Cache Settings
    'cache' => [
        'enabled' => true,
        'ttl' => env('AI_CACHE_TTL', 3600), // 1 hour
        'prefix' => 'ai_response_',
    ],

    // Content Moderation
    'moderation' => [
        'enabled' => true,
        'blocked_keywords' => [
            'hack', 'cheat', 'bypass', 'crack', 'exploit',
        ],
        'max_prompt_length' => 4000,
    ],

    // Student AI Restrictions
    'student_restrictions' => [
        // Tidak boleh minta jawaban langsung
        'blocked_intents' => [
            'give_answer',
            'solve_problem',
            'write_essay',
            'do_homework',
        ],
        // Hanya boleh tanya tentang course materials
        'require_course_context' => true,
        // Log semua queries
        'log_all_queries' => true,
    ],

    // Teacher AI Features
    'teacher_features' => [
        'quiz_generation' => true,
        'content_generation' => true,
        'auto_grading' => true,
        'analytics' => true,
    ],

    // AI Service Internal URL
    'service_url' => env('AI_SERVICE_URL', 'http://ai-service:8001'),
];
