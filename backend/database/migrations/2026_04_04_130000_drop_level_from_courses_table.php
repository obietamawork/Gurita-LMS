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
    Schema::table('courses', function (Blueprint $table) {
      if (Schema::hasColumn('courses', 'level')) {
        $table->dropColumn('level');
      }
    });
  }

  /**
   * Reverse the migrations.
   */
  public function down(): void
  {
    Schema::table('courses', function (Blueprint $table) {
      if (!Schema::hasColumn('courses', 'level')) {
        $table->enum('level', ['beginner', 'intermediate', 'advanced', 'all_levels'])
          ->default('all_levels')
          ->after('discount_price');
        $table->index('level');
      }
    });
  }
};
