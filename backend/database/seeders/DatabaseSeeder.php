<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->command->info('Seeding Gurita LMS reference data...');

        $this->call([
            RolePermissionSeeder::class,
            SMKStructureSeeder::class,
            CategorySeeder::class,
            AIRateLimitSeeder::class,
            SystemConfigurationSeeder::class,
        ]);

        if (app()->environment(['local', 'testing'])) {
            $this->call(AdminSeeder::class);
        } else {
            $this->command->warn('Demo users were skipped outside local/testing. Use app:create-admin.');
        }

        $this->command->info('Gurita LMS reference data seeded successfully.');
    }
}
