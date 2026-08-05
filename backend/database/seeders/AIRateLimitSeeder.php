<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AIRateLimitSeeder extends Seeder
{
    /**
     * Seed AI Rate Limits per Role
     * 
     * Rate limits designed for SMK context:
     * - Teachers: Higher limits (content creation)
     * - Students: Lower limits with monitoring
     * - Admins: Moderate (analytics only)
     * - Auditors: Low (analysis only)
     */
    public function run(): void
    {
        $rateLimits = [
            // ===================================================
            // TEACHER RATE LIMITS (UNLOCKED)
            // ===================================================
            [
                'id' => Str::uuid(),
                'limitable_type' => 'role',
                'limitable_id' => null,
                'role_name' => 'teacher',
                'feature_type' => null, // All features
                'requests_per_minute' => 10,
                'requests_per_hour' => 60,
                'requests_per_day' => 200,
                'tokens_per_day' => 100000,
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'limitable_type' => 'role',
                'limitable_id' => null,
                'role_name' => 'teacher',
                'feature_type' => 'quiz_generator',
                'requests_per_minute' => 5,
                'requests_per_hour' => 30,
                'requests_per_day' => 100,
                'tokens_per_day' => 50000,
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'limitable_type' => 'role',
                'limitable_id' => null,
                'role_name' => 'teacher',
                'feature_type' => 'content_generator',
                'requests_per_minute' => 5,
                'requests_per_hour' => 40,
                'requests_per_day' => 150,
                'tokens_per_day' => 80000,
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],

            // ===================================================
            // STUDENT RATE LIMITS (RESTRICTED)
            // ===================================================
            [
                'id' => Str::uuid(),
                'limitable_type' => 'role',
                'limitable_id' => null,
                'role_name' => 'student',
                'feature_type' => null, // All features
                'requests_per_minute' => 3,
                'requests_per_hour' => 20,
                'requests_per_day' => 50,
                'tokens_per_day' => 20000,
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'limitable_type' => 'role',
                'limitable_id' => null,
                'role_name' => 'student',
                'feature_type' => 'learning_assistant',
                'requests_per_minute' => 2,
                'requests_per_hour' => 15,
                'requests_per_day' => 40,
                'tokens_per_day' => 15000,
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'limitable_type' => 'role',
                'limitable_id' => null,
                'role_name' => 'student',
                'feature_type' => 'practice_questions',
                'requests_per_minute' => 2,
                'requests_per_hour' => 10,
                'requests_per_day' => 30,
                'tokens_per_day' => 10000,
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => Str::uuid(),
                'limitable_type' => 'role',
                'limitable_id' => null,
                'role_name' => 'student',
                'feature_type' => 'writing_helper',
                'requests_per_minute' => 2,
                'requests_per_hour' => 10,
                'requests_per_day' => 25,
                'tokens_per_day' => 8000,
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],

            // ===================================================
            // ADMIN RATE LIMITS
            // ===================================================
            [
                'id' => Str::uuid(),
                'limitable_type' => 'role',
                'limitable_id' => null,
                'role_name' => 'admin',
                'feature_type' => null,
                'requests_per_minute' => 5,
                'requests_per_hour' => 30,
                'requests_per_day' => 100,
                'tokens_per_day' => 50000,
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],

            // ===================================================
            // AUDITOR RATE LIMITS
            // ===================================================
            [
                'id' => Str::uuid(),
                'limitable_type' => 'role',
                'limitable_id' => null,
                'role_name' => 'auditor',
                'feature_type' => null,
                'requests_per_minute' => 3,
                'requests_per_hour' => 20,
                'requests_per_day' => 60,
                'tokens_per_day' => 30000,
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ];

        DB::table('ai_rate_limits')->insert($rateLimits);
        $this->command->info('✅ AI Rate Limits seeded: ' . count($rateLimits) . ' configurations');
        
        $this->command->newLine();
        $this->command->table(
            ['Role', 'Feature', 'Req/Min', 'Req/Hour', 'Req/Day', 'Tokens/Day'],
            [
                ['teacher', 'All', '10', '60', '200', '100K'],
                ['student', 'All', '3', '20', '50', '20K'],
                ['admin', 'All', '5', '30', '100', '50K'],
                ['auditor', 'All', '3', '20', '60', '30K'],
            ]
        );
    }
}
