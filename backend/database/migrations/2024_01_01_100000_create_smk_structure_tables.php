<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * SMK Structure:
     * - Departments (Jurusan): TKJ, RPL, MM, etc.
     * - Academic Years (Tahun Ajaran): 2025/2026
     * - Grade Levels (Tingkat): X, XI, XII
     * - Classrooms (Kelas): X TKJ 1, X TKJ 2, etc.
     */
    public function up(): void
    {
        // ===========================================
        // DEPARTMENTS (JURUSAN)
        // ===========================================
        Schema::create('departments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('code', 10)->unique(); // TKJ, RPL, MM, etc.
            $table->string('name'); // Teknik Komputer dan Jaringan
            $table->text('description')->nullable();
            $table->uuid('head_teacher_id')->nullable(); // Ketua Jurusan
            $table->boolean('is_active')->default(true);
            $table->integer('sort_order')->default(0);
            $table->timestamps();
            $table->softDeletes();
        });

        // ===========================================
        // ACADEMIC YEARS (TAHUN AJARAN)
        // ===========================================
        Schema::create('academic_years', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name'); // 2025/2026
            $table->date('start_date');
            $table->date('end_date');
            $table->boolean('is_active')->default(false); // Only one can be active
            $table->timestamps();
            $table->softDeletes();
        });

        // ===========================================
        // SEMESTERS
        // ===========================================
        Schema::create('semesters', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('academic_year_id')->constrained()->cascadeOnDelete();
            $table->enum('semester', ['ganjil', 'genap']); // 1 or 2
            $table->string('name'); // Semester Ganjil 2025/2026
            $table->date('start_date');
            $table->date('end_date');
            $table->boolean('is_active')->default(false);
            $table->timestamps();
            
            $table->unique(['academic_year_id', 'semester']);
        });

        // ===========================================
        // GRADE LEVELS (TINGKAT KELAS)
        // ===========================================
        Schema::create('grade_levels', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name'); // X, XI, XII
            $table->integer('level'); // 10, 11, 12
            $table->text('description')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        // ===========================================
        // CLASSROOMS (KELAS)
        // ===========================================
        Schema::create('classrooms', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('department_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('grade_level_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('academic_year_id')->constrained()->cascadeOnDelete();
            $table->string('name'); // TKJ 1, TKJ 2, etc.
            $table->string('full_name'); // X TKJ 1
            $table->uuid('homeroom_teacher_id')->nullable(); // Wali Kelas
            $table->integer('capacity')->default(36);
            $table->string('room_location')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['department_id', 'grade_level_id', 'academic_year_id', 'name']);
        });

        // ===========================================
        // STUDENT PROFILES (Extended User Info)
        // ===========================================
        Schema::create('student_profiles', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('user_id')->constrained()->cascadeOnDelete();
            $table->string('nis', 20)->unique(); // Nomor Induk Siswa
            $table->string('nisn', 20)->nullable()->unique(); // Nomor Induk Siswa Nasional
            $table->foreignUuid('department_id')->constrained();
            $table->foreignUuid('classroom_id')->nullable()->constrained();
            $table->enum('gender', ['L', 'P'])->nullable();
            $table->date('birth_date')->nullable();
            $table->string('birth_place')->nullable();
            $table->text('address')->nullable();
            $table->string('parent_name')->nullable();
            $table->string('parent_phone')->nullable();
            $table->year('entry_year'); // Tahun masuk
            $table->enum('status', ['active', 'graduated', 'transferred', 'dropped'])->default('active');
            $table->timestamps();
        });

        // ===========================================
        // TEACHER PROFILES (Extended User Info)
        // ===========================================
        Schema::create('teacher_profiles', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('user_id')->constrained()->cascadeOnDelete();
            $table->string('nip', 30)->nullable()->unique(); // Nomor Induk Pegawai
            $table->string('nuptk', 30)->nullable()->unique(); // Nomor Unik Pendidik
            $table->foreignUuid('department_id')->nullable()->constrained();
            $table->enum('gender', ['L', 'P'])->nullable();
            $table->date('birth_date')->nullable();
            $table->text('address')->nullable();
            $table->string('education_level')->nullable(); // S1, S2, etc.
            $table->string('education_major')->nullable();
            $table->date('join_date')->nullable();
            $table->enum('employment_status', ['pns', 'p3k', 'honorer', 'gtk'])->nullable();
            $table->json('expertise')->nullable(); // Bidang keahlian
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        // ===========================================
        // CLASSROOM STUDENTS (Pivot)
        // ===========================================
        Schema::create('classroom_students', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('classroom_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('student_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUuid('academic_year_id')->constrained();
            $table->integer('student_number')->nullable(); // Nomor absen
            $table->enum('status', ['active', 'moved', 'graduated'])->default('active');
            $table->timestamps();

            $table->unique(['classroom_id', 'student_id', 'academic_year_id']);
        });

        // ===========================================
        // TEACHER ASSIGNMENTS (Guru mengajar di kelas mana)
        // Foreign key to courses will be added later after courses table exists
        // ===========================================
        Schema::create('teacher_assignments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('teacher_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUuid('classroom_id')->constrained()->cascadeOnDelete();
            $table->uuid('course_id'); // FK added later
            $table->foreignUuid('academic_year_id')->constrained();
            $table->foreignUuid('semester_id')->constrained();
            $table->integer('hours_per_week')->default(2); // Jam per minggu
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->unique(['teacher_id', 'classroom_id', 'course_id', 'semester_id'], 'teacher_class_course_semester_unique');
        });

        // Add foreign key for homeroom_teacher after users table exists
        Schema::table('classrooms', function (Blueprint $table) {
            $table->foreign('homeroom_teacher_id')->references('id')->on('users')->nullOnDelete();
        });

        // Add foreign key for department head
        Schema::table('departments', function (Blueprint $table) {
            $table->foreign('head_teacher_id')->references('id')->on('users')->nullOnDelete();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('departments', function (Blueprint $table) {
            $table->dropForeign(['head_teacher_id']);
        });
        
        Schema::table('classrooms', function (Blueprint $table) {
            $table->dropForeign(['homeroom_teacher_id']);
        });

        Schema::dropIfExists('teacher_assignments');
        Schema::dropIfExists('classroom_students');
        Schema::dropIfExists('teacher_profiles');
        Schema::dropIfExists('student_profiles');
        Schema::dropIfExists('classrooms');
        Schema::dropIfExists('grade_levels');
        Schema::dropIfExists('semesters');
        Schema::dropIfExists('academic_years');
        Schema::dropIfExists('departments');
    }
};
