<?php

return [
    /*
    |--------------------------------------------------------------------------
    | LMS Configuration
    |--------------------------------------------------------------------------
    */

    // File Upload Settings
    'upload' => [
        'max_size' => env('MAX_UPLOAD_SIZE', 10240), // in KB
        'allowed_types' => explode(',', env('ALLOWED_FILE_TYPES', 'pdf,doc,docx,ppt,pptx,xls,xlsx,jpg,jpeg,png,gif,mp4,webm')),
        'storage_disk' => env('FILESYSTEM_DISK', 'local'),
    ],

    // Course Settings
    'course' => [
        'max_modules_per_course' => 50,
        'max_lessons_per_module' => 100,
        'default_enrollment_duration' => 365, // days
    ],

    // Quiz Settings
    'quiz' => [
        'max_questions' => 100,
        'max_attempts' => 3,
        'passing_score' => 70, // percentage
    ],

    // Assignment Settings
    'assignment' => [
        'late_submission_penalty' => 10, // percentage per day
        'max_late_days' => 7,
    ],

    // Certificate Settings
    'certificate' => [
        'enabled' => true,
        'template' => 'default',
    ],

    // Roles
    'roles' => [
        'admin' => 'admin',
        'teacher' => 'teacher',
        'student' => 'student',
        'auditor' => 'auditor',
    ],

    // Provisioning settings (non-secret; overridable per deployment).
    'accounts' => [
        'student_email_domain' => env('STUDENT_EMAIL_DOMAIN', 'students.smkn1sragen.sch.id'),
    ],

    // Pagination
    'pagination' => [
        'default' => 15,
        'max' => 100,
    ],
];
