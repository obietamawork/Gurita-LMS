<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
  /**
   * Run the migrations.
   */
  public function up(): void
  {
    // Password history for security compliance
    Schema::create('password_histories', function (Blueprint $table) {
      $table->uuid('id')->primary();
      $table->uuid('user_id');
      $table->string('password_hash');
      $table->timestamp('created_at');

      $table->foreign('user_id')
        ->references('id')
        ->on('users')
        ->onDelete('cascade');

      $table->index(['user_id', 'created_at']);
    });

    // Failed login tracking (enhanced)
    Schema::create('failed_login_attempts', function (Blueprint $table) {
      $table->uuid('id')->primary();
      $table->string('email')->index();
      $table->string('ip_address', 45);
      $table->string('user_agent')->nullable();
      $table->string('failure_reason')->nullable();
      $table->json('metadata')->nullable(); // Additional context
      $table->timestamp('created_at');

      $table->index(['ip_address', 'created_at']);
      $table->index(['email', 'created_at']);
    });

    // Suspicious activity tracking
    Schema::create('suspicious_activities', function (Blueprint $table) {
      $table->uuid('id')->primary();
      $table->uuid('user_id')->nullable();
      $table->string('activity_type'); // brute_force, unusual_location, etc.
      $table->string('severity')->default('medium'); // low, medium, high, critical
      $table->string('ip_address', 45);
      $table->string('user_agent')->nullable();
      $table->json('details')->nullable();
      $table->boolean('is_resolved')->default(false);
      $table->uuid('resolved_by')->nullable();
      $table->timestamp('resolved_at')->nullable();
      $table->timestamps();

      $table->foreign('user_id')
        ->references('id')
        ->on('users')
        ->onDelete('set null');

      $table->index(['activity_type', 'created_at']);
      $table->index(['severity', 'is_resolved']);
    });

    // API access tokens (for external integrations)
    Schema::create('api_tokens', function (Blueprint $table) {
      $table->uuid('id')->primary();
      $table->uuid('user_id');
      $table->string('name');
      $table->string('token_hash')->unique();
      $table->json('abilities')->nullable(); // Specific permissions for this token
      $table->timestamp('last_used_at')->nullable();
      $table->timestamp('expires_at')->nullable();
      $table->timestamps();

      $table->foreign('user_id')
        ->references('id')
        ->on('users')
        ->onDelete('cascade');

      $table->index(['user_id', 'expires_at']);
    });

    // Content Security Policy violation reports
    Schema::create('csp_reports', function (Blueprint $table) {
      $table->uuid('id')->primary();
      $table->string('blocked_uri')->nullable();
      $table->string('violated_directive')->nullable();
      $table->text('original_policy')->nullable();
      $table->string('document_uri')->nullable();
      $table->string('source_file')->nullable();
      $table->integer('line_number')->nullable();
      $table->string('column_number')->nullable();
      $table->string('user_agent')->nullable();
      $table->string('ip_address', 45)->nullable();
      $table->timestamp('created_at');

      $table->index('created_at');
    });

    // Two-factor authentication
    Schema::table('users', function (Blueprint $table) {
      if (!Schema::hasColumn('users', 'two_factor_secret')) {
        $table->text('two_factor_secret')->nullable()->after('remember_token');
      }
      if (!Schema::hasColumn('users', 'two_factor_recovery_codes')) {
        $table->text('two_factor_recovery_codes')->nullable()->after('two_factor_secret');
      }
      if (!Schema::hasColumn('users', 'two_factor_confirmed_at')) {
        $table->timestamp('two_factor_confirmed_at')->nullable()->after('two_factor_recovery_codes');
      }
      if (!Schema::hasColumn('users', 'password_changed_at')) {
        $table->timestamp('password_changed_at')->nullable()->after('password');
      }
      if (!Schema::hasColumn('users', 'must_change_password')) {
        $table->boolean('must_change_password')->default(false)->after('password_changed_at');
      }
    });
  }

  /**
   * Reverse the migrations.
   */
  public function down(): void
  {
    Schema::dropIfExists('csp_reports');
    Schema::dropIfExists('api_tokens');
    Schema::dropIfExists('suspicious_activities');
    Schema::dropIfExists('failed_login_attempts');
    Schema::dropIfExists('password_histories');

    Schema::table('users', function (Blueprint $table) {
      $columns = ['two_factor_secret', 'two_factor_recovery_codes', 'two_factor_confirmed_at', 'password_changed_at', 'must_change_password'];
      foreach ($columns as $column) {
        if (Schema::hasColumn('users', $column)) {
          $table->dropColumn($column);
        }
      }
    });
  }
};
