<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * AI Usage Audit & Security Monitoring Tables
     * For thesis focus: Security & AI Control
     */
    public function up(): void
    {
        // ===========================================
        // AI USAGE LOGS (Detailed AI Interaction Tracking)
        // ===========================================
        Schema::create('ai_usage_logs', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('user_id')->constrained()->cascadeOnDelete();
            $table->string('user_role'); // Role saat menggunakan AI
            $table->enum('feature_type', [
                // Teacher features
                'content_generator',
                'quiz_generator', 
                'auto_grading',
                'plagiarism_check',
                'learning_analytics',
                'feedback_generator',
                'lesson_planner',
                // Student features  
                'learning_assistant',
                'concept_explanation',
                'practice_questions',
                'study_planner',
                'writing_helper',
                'note_summarizer',
                // Admin features
                'school_analytics',
                'predictive_analytics',
                'report_generator',
                'anomaly_detection',
                // Auditor features
                'log_analysis',
                'threat_detection',
                'pattern_recognition'
            ]);
            $table->text('prompt_summary')->nullable(); // Sanitized summary
            $table->string('prompt_hash'); // SHA256 for uniqueness check
            $table->integer('prompt_tokens')->nullable();
            $table->integer('completion_tokens')->nullable();
            $table->integer('total_tokens')->nullable();
            $table->string('model_used');
            $table->decimal('cost_usd', 10, 6)->nullable();
            $table->integer('response_time_ms')->nullable();
            $table->boolean('was_successful')->default(true);
            $table->boolean('was_blocked')->default(false);
            $table->string('block_reason')->nullable();
            $table->json('context_metadata')->nullable(); // course_id, assignment_id, etc
            $table->string('ip_address')->nullable();
            $table->text('user_agent')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'created_at']);
            $table->index(['feature_type', 'created_at']);
            $table->index('was_blocked');
            $table->index('user_role');
        });

        // ===========================================
        // AI RATE LIMITS (Per User/Role)
        // ===========================================
        Schema::create('ai_rate_limits', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('limitable_type'); // User or Role
            $table->uuid('limitable_id')->nullable();
            $table->string('role_name')->nullable(); // For role-based limits
            $table->string('feature_type')->nullable(); // Null = all features
            $table->integer('requests_per_minute')->default(5);
            $table->integer('requests_per_hour')->default(30);
            $table->integer('requests_per_day')->default(100);
            $table->integer('tokens_per_day')->default(50000);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['limitable_type', 'limitable_id']);
            $table->index('role_name');
        });

        // ===========================================
        // AI BLOCKED ATTEMPTS (Security Incidents)
        // ===========================================
        Schema::create('ai_blocked_attempts', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('user_id')->constrained()->cascadeOnDelete();
            $table->string('feature_type');
            $table->enum('block_reason', [
                'rate_limit_exceeded',
                'during_exam',
                'prohibited_content',
                'prompt_injection',
                'context_violation',
                'suspicious_pattern',
                'manual_block'
            ]);
            $table->text('details')->nullable();
            $table->text('original_prompt_hash')->nullable();
            $table->string('ip_address')->nullable();
            $table->text('user_agent')->nullable();
            $table->boolean('was_notified')->default(false);
            $table->foreignUuid('reviewed_by')->nullable()->constrained('users');
            $table->timestamp('reviewed_at')->nullable();
            $table->text('review_notes')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'created_at']);
            $table->index('block_reason');
        });

        // ===========================================
        // EXAM SESSIONS (To block AI during exams)
        // ===========================================
        Schema::create('exam_sessions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('quiz_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('classroom_id')->nullable()->constrained();
            $table->string('title');
            $table->timestamp('start_time');
            $table->timestamp('end_time');
            $table->boolean('ai_blocked')->default(true);
            $table->boolean('browser_lockdown')->default(false);
            $table->json('blocked_features')->nullable(); // Specific AI features to block
            $table->enum('status', ['scheduled', 'active', 'completed', 'cancelled'])->default('scheduled');
            $table->foreignUuid('created_by')->constrained('users');
            $table->timestamps();

            $table->index(['start_time', 'end_time']);
            $table->index('status');
        });

        // ===========================================
        // STUDENT EXAM LOCKS (Per student during exam)
        // ===========================================
        Schema::create('student_exam_locks', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('exam_session_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('student_id')->constrained('users')->cascadeOnDelete();
            $table->timestamp('locked_at');
            $table->timestamp('unlocked_at')->nullable();
            $table->integer('ai_attempts_blocked')->default(0);
            $table->json('blocked_attempt_logs')->nullable();
            $table->timestamps();

            $table->unique(['exam_session_id', 'student_id']);
        });

        // ===========================================
        // SECURITY EVENTS (Audit Trail)
        // ===========================================
        Schema::create('security_events', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('user_id')->nullable()->constrained()->nullOnDelete();
            $table->enum('event_type', [
                'login_success',
                'login_failed',
                'logout',
                'password_changed',
                'password_reset_requested',
                'two_factor_enabled',
                'two_factor_disabled',
                'role_changed',
                'permission_changed',
                'suspicious_activity',
                'account_locked',
                'account_unlocked',
                'data_export',
                'bulk_operation',
                'api_key_created',
                'api_key_revoked'
            ]);
            $table->enum('severity', ['low', 'medium', 'high', 'critical'])->default('low');
            $table->text('description');
            $table->json('metadata')->nullable();
            $table->string('ip_address')->nullable();
            $table->text('user_agent')->nullable();
            $table->string('geo_location')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'created_at']);
            $table->index(['event_type', 'created_at']);
            $table->index('severity');
        });

        // ===========================================
        // SYSTEM CONFIGURATIONS (Dynamic Settings)
        // ===========================================
        Schema::create('system_configurations', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('key')->unique();
            $table->text('value');
            $table->string('type')->default('string'); // string, integer, boolean, json
            $table->string('group')->default('general'); // ai, security, academic, etc
            $table->text('description')->nullable();
            $table->boolean('is_public')->default(false);
            $table->foreignUuid('updated_by')->nullable()->constrained('users');
            $table->timestamps();

            $table->index('group');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('system_configurations');
        Schema::dropIfExists('security_events');
        Schema::dropIfExists('student_exam_locks');
        Schema::dropIfExists('exam_sessions');
        Schema::dropIfExists('ai_blocked_attempts');
        Schema::dropIfExists('ai_rate_limits');
        Schema::dropIfExists('ai_usage_logs');
    }
};
