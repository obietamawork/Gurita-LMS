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
    Schema::table('quiz_attempts', function (Blueprint $table) {
      if (!Schema::hasColumn('quiz_attempts', 'grading_source')) {
        $table->string('grading_source', 20)->default('pending')->after('status');
      }

      if (!Schema::hasColumn('quiz_attempts', 'ai_score')) {
        $table->integer('ai_score')->nullable()->after('score');
      }

      if (!Schema::hasColumn('quiz_attempts', 'manual_score')) {
        $table->integer('manual_score')->nullable()->after('ai_score');
      }

      if (!Schema::hasColumn('quiz_attempts', 'teacher_review_required')) {
        $table->boolean('teacher_review_required')->default(false)->after('passed');
      }

      if (!Schema::hasColumn('quiz_attempts', 'ai_feedback')) {
        $table->json('ai_feedback')->nullable()->after('answers');
      }

      if (!Schema::hasColumn('quiz_attempts', 'flagged')) {
        $table->boolean('flagged')->default(false)->after('teacher_review_required');
      }

      if (!Schema::hasColumn('quiz_attempts', 'flag_reason')) {
        $table->text('flag_reason')->nullable()->after('flagged');
      }
    });
  }

  /**
   * Reverse the migrations.
   */
  public function down(): void
  {
    Schema::table('quiz_attempts', function (Blueprint $table) {
      $columns = [
        'grading_source',
        'ai_score',
        'manual_score',
        'teacher_review_required',
        'ai_feedback',
        'flagged',
        'flag_reason',
      ];

      foreach ($columns as $column) {
        if (Schema::hasColumn('quiz_attempts', $column)) {
          $table->dropColumn($column);
        }
      }
    });
  }
};
