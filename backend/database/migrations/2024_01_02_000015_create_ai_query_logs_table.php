<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // Create audit schema
        DB::statement('CREATE SCHEMA IF NOT EXISTS audit');
        
        // Drop table if exists (for fresh migrations)
        Schema::dropIfExists('audit.ai_query_logs');
        
        Schema::create('audit.ai_query_logs', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('user_id')->nullable();
            $table->foreignUuid('course_id')->nullable();
            $table->enum('query_type', ['study_help', 'quiz_generation', 'content_generation', 'concept_explanation', 'other'])->default('other');
            $table->text('prompt_hash')->comment('SHA256 hash of the prompt for privacy');
            $table->string('model_used');
            $table->integer('tokens_used')->nullable();
            $table->decimal('cost', 10, 6)->nullable();
            $table->boolean('was_blocked')->default(false);
            $table->string('block_reason')->nullable();
            $table->string('ip_address')->nullable();
            $table->text('user_agent')->nullable();
            $table->integer('response_time_ms')->nullable();
            $table->timestamps();

            $table->index('user_id');
            $table->index('course_id');
            $table->index('query_type');
            $table->index('was_blocked');
            $table->index('created_at');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('audit.ai_query_logs');
    }
};
