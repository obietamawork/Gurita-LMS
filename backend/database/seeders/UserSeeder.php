<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use App\Models\User;

class UserSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        // Create Admin
        $admin = User::create([
            'name' => 'Administrator',
            'email' => 'admin@lms.local',
            'email_verified_at' => now(),
            'password' => Hash::make('password'),
            'status' => 'active',
        ]);
        $admin->assignRole('admin');

        // Create Teachers
        $teachers = [
            [
                'name' => 'Dr. Budi Santoso',
                'email' => 'budi.santoso@lms.local',
                'bio' => 'Dosen senior dengan pengalaman 15 tahun di bidang pemrograman dan software engineering.',
            ],
            [
                'name' => 'Ibu Siti Rahayu, M.Kom',
                'email' => 'siti.rahayu@lms.local',
                'bio' => 'Spesialis web development dengan fokus pada React dan Laravel.',
            ],
            [
                'name' => 'Pak Ahmad Fauzi, M.T.',
                'email' => 'ahmad.fauzi@lms.local',
                'bio' => 'Praktisi data science dan machine learning dengan berbagai proyek industri.',
            ],
        ];

        foreach ($teachers as $teacherData) {
            $teacher = User::create([
                'name' => $teacherData['name'],
                'email' => $teacherData['email'],
                'email_verified_at' => now(),
                'password' => Hash::make('password'),
                'bio' => $teacherData['bio'],
                'status' => 'active',
            ]);
            $teacher->assignRole('teacher');
        }

        // Create Students
        $students = [
            ['name' => 'Andi Wijaya', 'email' => 'andi.wijaya@lms.local'],
            ['name' => 'Dewi Lestari', 'email' => 'dewi.lestari@lms.local'],
            ['name' => 'Rizki Pratama', 'email' => 'rizki.pratama@lms.local'],
            ['name' => 'Putri Handayani', 'email' => 'putri.handayani@lms.local'],
            ['name' => 'Fajar Nugroho', 'email' => 'fajar.nugroho@lms.local'],
        ];

        foreach ($students as $studentData) {
            $student = User::create([
                'name' => $studentData['name'],
                'email' => $studentData['email'],
                'email_verified_at' => now(),
                'password' => Hash::make('password'),
                'status' => 'active',
            ]);
            $student->assignRole('student');
        }

        // Create Auditor
        $auditor = User::create([
            'name' => 'Auditor System',
            'email' => 'auditor@lms.local',
            'email_verified_at' => now(),
            'password' => Hash::make('password'),
            'status' => 'active',
        ]);
        $auditor->assignRole('auditor');

        $this->command->info('Users created successfully!');
        $this->command->table(
            ['Name', 'Email', 'Role'],
            [
                ['Administrator', 'admin@lms.local', 'admin'],
                ['Dr. Budi Santoso', 'budi.santoso@lms.local', 'teacher'],
                ['Ibu Siti Rahayu', 'siti.rahayu@lms.local', 'teacher'],
                ['Pak Ahmad Fauzi', 'ahmad.fauzi@lms.local', 'teacher'],
                ['Andi Wijaya', 'andi.wijaya@lms.local', 'student'],
                ['Dewi Lestari', 'dewi.lestari@lms.local', 'student'],
                ['Rizki Pratama', 'rizki.pratama@lms.local', 'student'],
                ['Putri Handayani', 'putri.handayani@lms.local', 'student'],
                ['Fajar Nugroho', 'fajar.nugroho@lms.local', 'student'],
                ['Auditor System', 'auditor@lms.local', 'auditor'],
            ]
        );
    }
}
