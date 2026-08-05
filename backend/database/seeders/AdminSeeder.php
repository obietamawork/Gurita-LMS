<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class AdminSeeder extends Seeder
{
    /**
     * Run the database seeds.
     * Create demo users for Gurita LMS - SMK Negeri 1 Sragen
     */
    public function run(): void
    {
        // Disable activity logging during seeding
        User::$logDisabled = true;

        // Create Super Admin
        $admin = User::updateOrCreate(
            ['email' => 'admin@smkn1sragen.sch.id'],
            [
                'id' => User::where('email', 'admin@smkn1sragen.sch.id')->value('id') ?? Str::uuid(),
                'name' => 'Administrator',
                'password' => Hash::make('Admin@Gurita2026'),
                'email_verified_at' => now(),
                'status' => 'active',
            ]
        );
        $admin->assignRole('admin');

        // Create Demo Teacher (Guru)
        $teacher = User::updateOrCreate(
            ['email' => 'guru@smkn1sragen.sch.id'],
            [
                'id' => User::where('email', 'guru@smkn1sragen.sch.id')->value('id') ?? Str::uuid(),
                'name' => 'Budi Santoso, S.Pd',
                'password' => Hash::make('Guru@Gurita2026'),
                'email_verified_at' => now(),
                'status' => 'active',
            ]
        );
        $teacher->assignRole('teacher');

        // Create Demo Student (Siswa)
        $student = User::updateOrCreate(
            ['email' => 'siswa@smkn1sragen.sch.id'],
            [
                'id' => User::where('email', 'siswa@smkn1sragen.sch.id')->value('id') ?? Str::uuid(),
                'name' => 'Ahmad Rizki',
                'password' => Hash::make('Siswa@Gurita2026'),
                'email_verified_at' => now(),
                'status' => 'active',
            ]
        );
        $student->assignRole('student');

        // Create Demo Auditor (Security Monitor)
        $auditor = User::updateOrCreate(
            ['email' => 'auditor@smkn1sragen.sch.id'],
            [
                'id' => User::where('email', 'auditor@smkn1sragen.sch.id')->value('id') ?? Str::uuid(),
                'name' => 'Security Auditor',
                'password' => Hash::make('Auditor@Gurita2026'),
                'email_verified_at' => now(),
                'status' => 'active',
            ]
        );
        $auditor->assignRole('auditor');

        // Re-enable activity logging
        User::$logDisabled = false;

        $this->command->info('Demo users seeded successfully.');
        $this->command->newLine();
        $this->command->table(
            ['Role', 'Email', 'Password'],
            [
                ['Admin', 'admin@smkn1sragen.sch.id', 'Admin@Gurita2026'],
                ['Guru', 'guru@smkn1sragen.sch.id', 'Guru@Gurita2026'],
                ['Siswa', 'siswa@smkn1sragen.sch.id', 'Siswa@Gurita2026'],
                ['Auditor', 'auditor@smkn1sragen.sch.id', 'Auditor@Gurita2026'],
            ]
        );
    }
}
