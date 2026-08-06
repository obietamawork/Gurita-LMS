<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

class RolePermissionSeeder extends Seeder
{
    /**
     * Run the database seeds.
     * 
     * 4 Roles for Gurita LMS:
     * 1. Admin - Full system control
     * 2. Teacher (Guru) - Content creator & facilitator  
     * 3. Student (Siswa) - Learner with restricted AI
     * 4. Auditor - Security monitoring (view-only)
     */
    public function run(): void
    {
        // Reset cached roles and permissions
        app()[\Spatie\Permission\PermissionRegistrar::class]->forgetCachedPermissions();

        // ===================================================
        // DEFINE ALL PERMISSIONS
        // ===================================================
        
        $permissions = [
            // === USER MANAGEMENT ===
            'users.view',
            'users.create',
            'users.edit',
            'users.delete',
            'users.import',
            'users.export',
            
            // === ACADEMIC STRUCTURE ===
            'departments.view',
            'departments.manage',
            'academic-years.view',
            'academic-years.manage',
            'classrooms.view',
            'classrooms.manage',
            'classrooms.assign-students',
            
            // === COURSE/SUBJECT MANAGEMENT ===
            'courses.view-all',
            'courses.view-own',
            'courses.view-enrolled',
            'courses.create',
            'courses.edit-own',
            'courses.edit-all',
            'courses.delete',
            'courses.publish',
            
            // === MODULE & LESSON ===
            'modules.view',
            'modules.manage',
            'lessons.view',
            'lessons.manage',
            'lessons.mark-complete',
            
            // === ASSIGNMENTS ===
            'assignments.view-all',
            'assignments.view-own',
            'assignments.create',
            'assignments.edit',
            'assignments.delete',
            'assignments.grade',
            'assignments.submit',
            
            // === QUIZZES & EXAMS ===
            'quizzes.view-all',
            'quizzes.view-own',
            'quizzes.create',
            'quizzes.edit',
            'quizzes.delete',
            'quizzes.attempt',
            'quizzes.grade',
            'quizzes.view-results',
            'exams.manage-sessions',
            
            // === ANNOUNCEMENTS ===
            'announcements.view',
            'announcements.create-school',
            'announcements.create-class',
            'announcements.edit',
            'announcements.delete',
            
            // === DISCUSSIONS ===
            'discussions.view',
            'discussions.create',
            'discussions.reply',
            'discussions.moderate',
            'discussions.delete',
            
            // === GRADES & REPORTS ===
            'grades.view-own',
            'grades.view-class',
            'grades.view-all',
            'grades.manage',
            'grades.export',
            'reports.view-own',
            'reports.view-class',
            'reports.view-school',
            'reports.generate',
            
            // === AI FEATURES - TEACHER ===
            'ai.content-generator',
            'ai.quiz-generator',
            'ai.auto-grading',
            'ai.plagiarism-check',
            'ai.learning-analytics',
            'ai.feedback-generator',
            'ai.lesson-planner',
            
            // === AI FEATURES - STUDENT (RESTRICTED) ===
            'ai.learning-assistant',
            'ai.concept-explanation',
            'ai.practice-questions',
            'ai.study-planner',
            'ai.writing-helper',
            'ai.note-summarizer',
            
            // === AI FEATURES - ADMIN ===
            'ai.school-analytics',
            'ai.predictive-analytics',
            'ai.report-generator',
            'ai.anomaly-detection',
            
            // === AI FEATURES - AUDITOR ===
            'ai.log-analysis',
            'ai.threat-detection',
            'ai.pattern-recognition',
            
            // === SYSTEM & SECURITY ===
            'system.settings',
            'system.configurations',
            'system.backup',
            'system.logs-view',
            'security.audit-logs',
            'security.activity-logs',
            'security.ai-logs',
            'security.login-logs',
            'security.alerts',
            'security.reports',
            
            // === DASHBOARD ===
            'dashboard.admin',
            'dashboard.teacher',
            'dashboard.student',
            'dashboard.auditor',
        ];

        // Create all permissions
        foreach ($permissions as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'api']);
        }

        // ===================================================
        // CREATE ROLES WITH PERMISSIONS
        // ===================================================

        // === ADMIN ROLE ===
        $adminRole = Role::firstOrCreate(['name' => 'admin', 'guard_name' => 'api']);
        $adminRole->syncPermissions([
            // User management
            'users.view', 'users.create', 'users.edit', 'users.delete', 'users.import', 'users.export',
            // Academic structure
            'departments.view', 'departments.manage',
            'academic-years.view', 'academic-years.manage',
            'classrooms.view', 'classrooms.manage', 'classrooms.assign-students',
            // Course management
            'courses.view-all', 'courses.create', 'courses.edit-all', 'courses.delete', 'courses.publish',
            'modules.view', 'modules.manage',
            'lessons.view', 'lessons.manage',
            // Assignments & quizzes
            'assignments.view-all', 'assignments.create', 'assignments.edit', 'assignments.delete', 'assignments.grade',
            'quizzes.view-all', 'quizzes.create', 'quizzes.edit', 'quizzes.delete', 'quizzes.grade', 'quizzes.view-results',
            'exams.manage-sessions',
            // Announcements
            'announcements.view', 'announcements.create-school', 'announcements.create-class', 'announcements.edit', 'announcements.delete',
            // Discussions
            'discussions.view', 'discussions.create', 'discussions.reply', 'discussions.moderate', 'discussions.delete',
            // Grades & Reports
            'grades.view-all', 'grades.manage', 'grades.export',
            'reports.view-school', 'reports.generate',
            // AI - Admin features
            'ai.school-analytics', 'ai.predictive-analytics', 'ai.report-generator', 'ai.anomaly-detection',
            // System
            'system.settings', 'system.configurations', 'system.backup', 'system.logs-view',
            'security.audit-logs', 'security.activity-logs', 'security.ai-logs', 'security.login-logs', 'security.alerts', 'security.reports',
            // Dashboard
            'dashboard.admin',
        ]);

        // === ADMINISTRATOR ROLE ===
        // Same functional/LMS-management permissions as admin ("Superadmin"
        // in the UI), minus everything security-monitoring related. Lets a
        // school assign day-to-day admin work without granting IDS/activity
        // log/AI monitoring visibility.
        $administratorRole = Role::firstOrCreate(['name' => 'administrator', 'guard_name' => 'api']);
        $administratorRole->syncPermissions([
            // User management
            'users.view', 'users.create', 'users.edit', 'users.delete', 'users.import', 'users.export',
            // Academic structure
            'departments.view', 'departments.manage',
            'academic-years.view', 'academic-years.manage',
            'classrooms.view', 'classrooms.manage', 'classrooms.assign-students',
            // Course management
            'courses.view-all', 'courses.create', 'courses.edit-all', 'courses.delete', 'courses.publish',
            'modules.view', 'modules.manage',
            'lessons.view', 'lessons.manage',
            // Assignments & quizzes
            'assignments.view-all', 'assignments.create', 'assignments.edit', 'assignments.delete', 'assignments.grade',
            'quizzes.view-all', 'quizzes.create', 'quizzes.edit', 'quizzes.delete', 'quizzes.grade', 'quizzes.view-results',
            'exams.manage-sessions',
            // Announcements
            'announcements.view', 'announcements.create-school', 'announcements.create-class', 'announcements.edit', 'announcements.delete',
            // Discussions
            'discussions.view', 'discussions.create', 'discussions.reply', 'discussions.moderate', 'discussions.delete',
            // Grades & Reports
            'grades.view-all', 'grades.manage', 'grades.export',
            'reports.view-school', 'reports.generate',
            // AI - Admin features (excludes ai.log-analysis/threat-detection/pattern-recognition, those are auditor's)
            'ai.school-analytics', 'ai.predictive-analytics', 'ai.report-generator', 'ai.anomaly-detection',
            // System (excludes system.logs-view and all security.* — that's the security-team surface)
            'system.settings', 'system.configurations', 'system.backup',
            // Dashboard
            'dashboard.admin',
        ]);

        // === TEACHER (GURU) ROLE ===
        $teacherRole = Role::firstOrCreate(['name' => 'teacher', 'guard_name' => 'api']);
        $teacherRole->syncPermissions([
            // View academic structure
            'departments.view', 'academic-years.view', 'classrooms.view',
            // Course management (own)
            'courses.view-all', 'courses.view-own', 'courses.create', 'courses.edit-own', 'courses.publish',
            'modules.view', 'modules.manage',
            'lessons.view', 'lessons.manage',
            // Assignments
            'assignments.view-all', 'assignments.view-own', 'assignments.create', 'assignments.edit', 'assignments.delete', 'assignments.grade',
            // Quizzes
            'quizzes.view-all', 'quizzes.view-own', 'quizzes.create', 'quizzes.edit', 'quizzes.delete', 'quizzes.grade', 'quizzes.view-results',
            'exams.manage-sessions',
            // Announcements (class level)
            'announcements.view', 'announcements.create-class',
            // Discussions
            'discussions.view', 'discussions.create', 'discussions.reply', 'discussions.moderate',
            // Grades
            'grades.view-class', 'grades.manage', 'grades.export',
            'reports.view-class', 'reports.generate',
            // AI - Teacher features (UNLOCKED)
            'ai.content-generator', 'ai.quiz-generator', 'ai.auto-grading', 'ai.plagiarism-check',
            'ai.learning-analytics', 'ai.feedback-generator', 'ai.lesson-planner',
            // Dashboard
            'dashboard.teacher',
        ]);

        // === STUDENT (SISWA) ROLE ===
        $studentRole = Role::firstOrCreate(['name' => 'student', 'guard_name' => 'api']);
        $studentRole->syncPermissions([
            // View structure
            'departments.view', 'academic-years.view', 'classrooms.view',
            // Courses (enrolled only)
            'courses.view-enrolled',
            'modules.view',
            'lessons.view', 'lessons.mark-complete',
            // Assignments (submit)
            'assignments.view-own', 'assignments.submit',
            // Quizzes (attempt)
            'quizzes.view-own', 'quizzes.attempt',
            // Announcements
            'announcements.view',
            // Discussions
            'discussions.view', 'discussions.create', 'discussions.reply',
            // Grades (own)
            'grades.view-own',
            'reports.view-own',
            // AI - Student features (RESTRICTED & MONITORED)
            'ai.learning-assistant', 'ai.concept-explanation', 'ai.practice-questions',
            'ai.study-planner', 'ai.writing-helper', 'ai.note-summarizer',
            // Dashboard
            'dashboard.student',
        ]);

        // === AUDITOR ROLE (Security Monitor) ===
        $auditorRole = Role::firstOrCreate(['name' => 'auditor', 'guard_name' => 'api']);
        $auditorRole->syncPermissions([
            // View-only academic structure
            'departments.view', 'academic-years.view', 'classrooms.view',
            // View-only courses
            'courses.view-all',
            'modules.view',
            'lessons.view',
            // View-only assignments & quizzes
            'assignments.view-all',
            'quizzes.view-all', 'quizzes.view-results',
            // Security & Audit (main purpose)
            'security.audit-logs', 'security.activity-logs', 'security.ai-logs', 
            'security.login-logs', 'security.alerts', 'security.reports',
            'system.logs-view',
            // AI - Auditor features
            'ai.log-analysis', 'ai.threat-detection', 'ai.pattern-recognition',
            // Dashboard
            'dashboard.auditor',
        ]);

        $this->command->info('✅ Roles and permissions seeded successfully!');
        $this->command->newLine();
        $this->command->table(
            ['Role', 'Permissions Count', 'Description'],
            [
                ['admin', $adminRole->permissions->count(), 'Full system control'],
                ['teacher', $teacherRole->permissions->count(), 'Content creator & AI unlocked'],
                ['student', $studentRole->permissions->count(), 'Learner with restricted AI'],
                ['auditor', $auditorRole->permissions->count(), 'Security monitor (view-only)'],
            ]
        );
    }
}
