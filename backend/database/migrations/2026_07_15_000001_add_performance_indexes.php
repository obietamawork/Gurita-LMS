<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE EXTENSION IF NOT EXISTS pg_trgm');

        if (Schema::hasTable('ai_blocked_attempts') && !Schema::hasColumn('ai_blocked_attempts', 'reviewed')) {
            DB::statement('ALTER TABLE ai_blocked_attempts ADD COLUMN reviewed boolean NOT NULL DEFAULT false');
        }

        $indexes = [
            'CREATE INDEX IF NOT EXISTS users_name_trgm_idx ON users USING gin (name gin_trgm_ops)',
            'CREATE INDEX IF NOT EXISTS users_email_trgm_idx ON users USING gin (email gin_trgm_ops)',
            'CREATE INDEX IF NOT EXISTS users_status_created_at_idx ON users (status, created_at DESC)',

            'CREATE INDEX IF NOT EXISTS courses_status_created_at_idx ON courses (status, created_at DESC)',
            'CREATE INDEX IF NOT EXISTS courses_teacher_status_created_at_idx ON courses (teacher_id, status, created_at DESC)',
            'CREATE INDEX IF NOT EXISTS courses_category_status_created_at_idx ON courses (category_id, status, created_at DESC)',
            'CREATE INDEX IF NOT EXISTS courses_title_trgm_idx ON courses USING gin (title gin_trgm_ops)',
            'CREATE INDEX IF NOT EXISTS courses_description_trgm_idx ON courses USING gin (description gin_trgm_ops)',

            'CREATE INDEX IF NOT EXISTS enrollments_user_status_enrolled_at_idx ON enrollments (user_id, status, enrolled_at DESC)',
            'CREATE INDEX IF NOT EXISTS enrollments_course_status_enrolled_at_idx ON enrollments (course_id, status, enrolled_at DESC)',
            'CREATE INDEX IF NOT EXISTS enrollments_course_user_idx ON enrollments (course_id, user_id)',

            'CREATE INDEX IF NOT EXISTS lesson_progress_user_enrollment_completed_idx ON lesson_progress (user_id, enrollment_id, is_completed)',
            'CREATE INDEX IF NOT EXISTS lesson_progress_enrollment_completed_lesson_idx ON lesson_progress (enrollment_id, is_completed, lesson_id)',

            'CREATE INDEX IF NOT EXISTS quiz_attempts_user_status_submitted_idx ON quiz_attempts (user_id, status, submitted_at DESC)',
            'CREATE INDEX IF NOT EXISTS quiz_attempts_quiz_user_status_idx ON quiz_attempts (quiz_id, user_id, status)',
            'CREATE INDEX IF NOT EXISTS quiz_attempts_review_queue_idx ON quiz_attempts (teacher_review_required, status, submitted_at DESC)',

            'CREATE INDEX IF NOT EXISTS ai_usage_logs_created_at_idx ON ai_usage_logs (created_at DESC)',
            'CREATE INDEX IF NOT EXISTS ai_blocked_attempts_reviewed_created_at_idx ON ai_blocked_attempts (reviewed, created_at DESC)',
            'CREATE INDEX IF NOT EXISTS ai_requests_status_created_at_idx ON ai_requests (status, created_at DESC)',
            'CREATE INDEX IF NOT EXISTS ai_requests_user_feature_created_at_idx ON ai_requests (user_id, feature_type, created_at DESC)',

            'CREATE INDEX IF NOT EXISTS failed_login_attempts_created_at_idx ON failed_login_attempts (created_at DESC)',
            'CREATE INDEX IF NOT EXISTS suspicious_activities_resolved_created_at_idx ON suspicious_activities (is_resolved, created_at DESC)',
            'CREATE INDEX IF NOT EXISTS suspicious_activities_ip_resolved_idx ON suspicious_activities (ip_address, is_resolved)',
            'CREATE INDEX IF NOT EXISTS suspicious_activities_activity_trgm_idx ON suspicious_activities USING gin (activity_type gin_trgm_ops)',
        ];

        foreach ($indexes as $statement) {
            DB::statement($statement);
        }
    }

    public function down(): void
    {
        $indexes = [
            'suspicious_activities_activity_trgm_idx',
            'suspicious_activities_ip_resolved_idx',
            'suspicious_activities_resolved_created_at_idx',
            'failed_login_attempts_created_at_idx',
            'ai_requests_user_feature_created_at_idx',
            'ai_requests_status_created_at_idx',
            'ai_blocked_attempts_reviewed_created_at_idx',
            'ai_usage_logs_created_at_idx',
            'quiz_attempts_review_queue_idx',
            'quiz_attempts_quiz_user_status_idx',
            'quiz_attempts_user_status_submitted_idx',
            'lesson_progress_enrollment_completed_lesson_idx',
            'lesson_progress_user_enrollment_completed_idx',
            'enrollments_course_user_idx',
            'enrollments_course_status_enrolled_at_idx',
            'enrollments_user_status_enrolled_at_idx',
            'courses_description_trgm_idx',
            'courses_title_trgm_idx',
            'courses_category_status_created_at_idx',
            'courses_teacher_status_created_at_idx',
            'courses_status_created_at_idx',
            'users_status_created_at_idx',
            'users_email_trgm_idx',
            'users_name_trgm_idx',
        ];

        foreach ($indexes as $index) {
            DB::statement("DROP INDEX IF EXISTS {$index}");
        }
    }
};
