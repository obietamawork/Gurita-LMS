<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Role;
use Spatie\Permission\Models\Permission;

class RoleAndPermissionSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // Reset cached roles and permissions
        app()[\Spatie\Permission\PermissionRegistrar::class]->forgetCachedPermissions();

        // Define permissions by category
        $permissions = [
            // User management
            'users.view',
            'users.create',
            'users.update',
            'users.delete',
            'users.manage-roles',
            
            // Course management
            'courses.view',
            'courses.create',
            'courses.update',
            'courses.delete',
            'courses.publish',
            'courses.manage-enrollments',
            
            // Module & Lesson management
            'modules.create',
            'modules.update',
            'modules.delete',
            'lessons.create',
            'lessons.update',
            'lessons.delete',
            
            // Quiz management
            'quizzes.create',
            'quizzes.update',
            'quizzes.delete',
            'quizzes.view-attempts',
            'quizzes.grade',
            
            // Assignment management
            'assignments.create',
            'assignments.update',
            'assignments.delete',
            'assignments.grade',
            'assignments.view-submissions',
            
            // Enrollment & Progress
            'enrollments.view',
            'enrollments.enroll',
            'enrollments.unenroll',
            'progress.view',
            'progress.update',
            
            // Discussion management
            'discussions.create',
            'discussions.update',
            'discussions.delete',
            'discussions.moderate',
            'discussions.pin',
            'discussions.lock',
            
            // Announcement management
            'announcements.view',
            'announcements.create',
            'announcements.update',
            'announcements.delete',
            
            // Category management
            'categories.view',
            'categories.create',
            'categories.update',
            'categories.delete',
            
            // AI Features
            'ai.study-help',
            'ai.quiz-generation',
            'ai.content-generation',
            'ai.view-logs',
            
            // Reports & Analytics
            'reports.view',
            'reports.export',
            'analytics.view',
            
            // Audit logs
            'audit.view',
            'audit.export',
            
            // System settings
            'settings.view',
            'settings.update',
        ];

        // Create permissions
        foreach ($permissions as $permission) {
            Permission::create(['name' => $permission]);
        }

        // Create roles and assign permissions
        
        // Admin - Full access
        $adminRole = Role::create(['name' => 'admin']);
        $adminRole->givePermissionTo(Permission::all());

        // Teacher - Course management and grading
        $teacherRole = Role::create(['name' => 'teacher']);
        $teacherRole->givePermissionTo([
            'courses.view',
            'courses.create',
            'courses.update',
            'courses.publish',
            'courses.manage-enrollments',
            'modules.create',
            'modules.update',
            'modules.delete',
            'lessons.create',
            'lessons.update',
            'lessons.delete',
            'quizzes.create',
            'quizzes.update',
            'quizzes.delete',
            'quizzes.view-attempts',
            'quizzes.grade',
            'assignments.create',
            'assignments.update',
            'assignments.delete',
            'assignments.grade',
            'assignments.view-submissions',
            'enrollments.view',
            'progress.view',
            'discussions.create',
            'discussions.update',
            'discussions.moderate',
            'discussions.pin',
            'discussions.lock',
            'announcements.view',
            'announcements.create',
            'ai.quiz-generation',
            'ai.content-generation',
            'reports.view',
            'analytics.view',
        ]);

        // Student - Learning and participation
        $studentRole = Role::create(['name' => 'student']);
        $studentRole->givePermissionTo([
            'courses.view',
            'enrollments.enroll',
            'progress.view',
            'progress.update',
            'discussions.create',
            'discussions.update',
            'announcements.view',
            'ai.study-help',
        ]);

        // Auditor - Read-only access for compliance
        $auditorRole = Role::create(['name' => 'auditor']);
        $auditorRole->givePermissionTo([
            'users.view',
            'courses.view',
            'enrollments.view',
            'progress.view',
            'announcements.view',
            'ai.view-logs',
            'reports.view',
            'reports.export',
            'analytics.view',
            'audit.view',
            'audit.export',
        ]);

        $this->command->info('Roles and permissions created successfully!');
        $this->command->table(
            ['Role', 'Permissions Count'],
            [
                ['admin', $adminRole->permissions->count()],
                ['teacher', $teacherRole->permissions->count()],
                ['student', $studentRole->permissions->count()],
                ['auditor', $auditorRole->permissions->count()],
            ]
        );
    }
}
