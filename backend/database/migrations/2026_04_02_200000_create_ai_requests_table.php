<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
  /**
   * Run the migrations.
   */
  public function up(): void
  {
    Schema::create('ai_requests', function (Blueprint $table) {
      $table->uuid('id')->primary();
      $table->uuid('user_id');
      $table->uuid('usage_log_id')->nullable();
      $table->string('feature_type', 100);
      $table->string('status', 30)->default('queued');
      $table->json('request_payload');
      $table->json('context_payload')->nullable();
      $table->json('response_payload')->nullable();
      $table->text('error_message')->nullable();
      $table->unsignedInteger('attempts')->default(0);
      $table->timestamp('queued_at')->nullable();
      $table->timestamp('started_at')->nullable();
      $table->timestamp('completed_at')->nullable();
      $table->timestamps();

      $table->index(['user_id', 'status']);
      $table->index(['feature_type', 'status']);
      $table->index('created_at');

      $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
    });
  }

  /**
   * Reverse the migrations.
   */
  public function down(): void
  {
    Schema::dropIfExists('ai_requests');
  }
};
