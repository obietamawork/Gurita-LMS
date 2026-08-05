<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
  /**
   * Add department, grade level, and classroom associations to courses.
   * This allows courses to be targeted to specific classes/departments in SMK.
   */
  public function up(): void
  {
    Schema::table('courses', function (Blueprint $table) {
      // Course can be targeted to specific department (jurusan)
      $table->foreignUuid('department_id')->nullable()->after('category_id')->constrained()->nullOnDelete();

      // Course can be targeted to specific grade level (X, XI, XII)
      $table->foreignUuid('grade_level_id')->nullable()->after('department_id')->constrained()->nullOnDelete();

      // Course can be assigned to specific classroom
      $table->foreignUuid('classroom_id')->nullable()->after('grade_level_id')->constrained()->nullOnDelete();

      // Academic year and semester for the course
      $table->foreignUuid('academic_year_id')->nullable()->after('classroom_id')->constrained()->nullOnDelete();
      $table->foreignUuid('semester_id')->nullable()->after('academic_year_id')->constrained()->nullOnDelete();

      // Course visibility type
      // 'public' = semua bisa akses
      // 'department' = hanya jurusan tertentu
      // 'grade' = hanya tingkat tertentu
      // 'classroom' = hanya kelas tertentu
      $table->enum('visibility', ['public', 'department', 'grade', 'classroom'])->default('public')->after('status');
    });
  }

  /**
   * Reverse the migrations.
   */
  public function down(): void
  {
    Schema::table('courses', function (Blueprint $table) {
      $table->dropForeign(['department_id']);
      $table->dropForeign(['grade_level_id']);
      $table->dropForeign(['classroom_id']);
      $table->dropForeign(['academic_year_id']);
      $table->dropForeign(['semester_id']);

      $table->dropColumn([
        'department_id',
        'grade_level_id',
        'classroom_id',
        'academic_year_id',
        'semester_id',
        'visibility',
      ]);
    });
  }
};
