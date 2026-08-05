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
    Schema::create('ids_action_logs', function (Blueprint $table) {
      $table->uuid('id')->primary();
      $table->uuid('alert_id')->nullable();
      $table->uuid('actor_user_id')->nullable();
      $table->string('action_type', 50);
      $table->string('target_ip', 45)->nullable();
      $table->string('severity', 20)->nullable();
      $table->integer('risk_score')->nullable();
      $table->string('decision', 50)->nullable();
      $table->text('reason')->nullable();
      $table->json('metadata')->nullable();
      $table->timestamp('created_at')->useCurrent();

      $table->index(['action_type', 'created_at']);
      $table->index(['target_ip', 'created_at']);
      $table->index(['alert_id', 'created_at']);
    });
  }

  /**
   * Reverse the migrations.
   */
  public function down(): void
  {
    Schema::dropIfExists('ids_action_logs');
  }
};
