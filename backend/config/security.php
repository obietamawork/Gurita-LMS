<?php

$appEnvironment = env('APP_ENV', 'production');
$isLocal = $appEnvironment === 'local';
$researchAblationEnabled = in_array($appEnvironment, ['local', 'testing'], true)
    && filter_var(env('IDS_RESEARCH_ABLATION_ENABLED', false), FILTER_VALIDATE_BOOLEAN);
$scriptSrc = $isLocal
    ? "script-src 'self' 'unsafe-inline'"
    : "script-src 'self'";

return [
    /*
    |--------------------------------------------------------------------------
    | Security Configuration
    |--------------------------------------------------------------------------
    */

    // Password Policy
    'password' => [
        'min_length' => 8,
        'require_uppercase' => true,
        'require_lowercase' => true,
        'require_numbers' => true,
        'require_special' => true,
        'history_count' => 5, // Cannot reuse last 5 passwords
    ],

    // Account Lockout
    'lockout' => [
        'max_attempts' => 5,
        'lockout_duration' => 15, // minutes
        'reset_after' => 60, // minutes
    ],

    // Session Security
    'session' => [
        'lifetime' => 120, // minutes
        'expire_on_close' => false,
        'encrypt' => true,
        'same_site' => 'lax',
        'http_only' => true,
        'secure' => env('SESSION_SECURE_COOKIE', true),
    ],

    // Two-Factor Authentication
    'two_factor' => [
        'enabled' => env('TWO_FACTOR_ENABLED', true),
        'required_for_roles' => array_values(array_filter(array_map(
            'trim',
            explode(',', (string) env('TWO_FACTOR_REQUIRED_ROLES', 'admin,auditor'))
        ))),
        'method' => 'totp', // Time-based One-Time Password
    ],

    // API Rate Limiting
    'rate_limiting' => [
        'api' => [
            'requests_per_minute' => env('RATE_LIMIT_PER_MINUTE', 120),
            'decay_minutes' => 1,
        ],
        'login' => [
            'requests_per_minute' => 5,
            'decay_minutes' => 1,
        ],
        'ai' => [
            'requests_per_minute' => 10,
            'decay_minutes' => 1,
        ],
        'auditor' => [
            'requests_per_minute' => 300,
            'decay_minutes' => 1,
        ],
    ],

    // CORS Settings
    'cors' => [
        'allowed_origins' => explode(',', env('CORS_ALLOWED_ORIGINS', 'http://lms.local,http://localhost:5173')),
        'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        'allowed_headers' => ['Content-Type', 'Authorization', 'X-Requested-With', 'X-CSRF-TOKEN'],
        'max_age' => 86400,
    ],

    // Security Headers
    'headers' => [
        'X-Frame-Options' => 'DENY',
        'X-Content-Type-Options' => 'nosniff',
        'X-XSS-Protection' => '1; mode=block',
        'Referrer-Policy' => 'strict-origin-when-cross-origin',
        'Permissions-Policy' => 'geolocation=(), microphone=(), camera=()',
        'Content-Security-Policy' => "default-src 'self'; {$scriptSrc}; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; frame-src 'self' blob: https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';",
    ],

    // Audit Logging
    'audit' => [
        'enabled' => true,
        'log_all_requests' => false, // Only log important actions
        'retention_days' => max(1, (int) env('AUDIT_RETENTION_DAYS', 365)),
        'events' => [
            'login',
            'logout',
            'password_change',
            'role_change',
            'data_access',
            'data_modification',
            'ai_query',
            'file_upload',
            'file_download',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | IDS Research Ablation Controls
    |--------------------------------------------------------------------------
    |
    | These switches are ignored outside local/testing environments. They make
    | implementation-level ablation reproducible without creating a production
    | kill switch for monitoring or alert deduplication.
    |
    */
    'ids' => [
        'detection_enabled' => ! $researchAblationEnabled
            || filter_var(env('IDS_RESEARCH_DETECTION_ENABLED', true), FILTER_VALIDATE_BOOLEAN),
        'deduplication_enabled' => ! $researchAblationEnabled
            || filter_var(env('IDS_RESEARCH_DEDUP_ENABLED', true), FILTER_VALIDATE_BOOLEAN),
        'llm_triage_enabled' => ! $researchAblationEnabled
            || filter_var(env('IDS_RESEARCH_LLM_TRIAGE_ENABLED', true), FILTER_VALIDATE_BOOLEAN),
        'deduplication_window_seconds' => max(1, (int) env('IDS_DEDUP_WINDOW_SECONDS', 60)),
        'research_ablation_enabled' => $researchAblationEnabled,
    ],

    // File Upload Security
    'file_upload' => [
        'allowed_mime_types' => [
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-powerpoint',
            'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'image/jpeg',
            'image/png',
            'image/gif',
            'video/mp4',
            'video/webm',
        ],
        'max_file_size' => 10 * 1024 * 1024, // 10MB
    ],

    // Encryption
    'encryption' => [
        'encrypt_sensitive_data' => true,
        'sensitive_fields' => [
            'phone',
            'address',
            'student_id',
            'national_id',
        ],
    ],
];
