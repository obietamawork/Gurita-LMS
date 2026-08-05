<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class SystemConfigurationSeeder extends Seeder
{
    /**
     * Seed System Configurations for Gurita LMS
     */
    public function run(): void
    {
        $configs = [
            // ===================================================
            // GENERAL SETTINGS
            // ===================================================
            [
                'key' => 'school_name',
                'value' => 'SMK Negeri 1 Sragen',
                'type' => 'string',
                'group' => 'general',
                'description' => 'Nama sekolah',
                'is_public' => true,
            ],
            [
                'key' => 'school_address',
                'value' => 'Jl. Raya Sukowati, Sragen, Jawa Tengah',
                'type' => 'string',
                'group' => 'general',
                'description' => 'Alamat sekolah',
                'is_public' => true,
            ],
            [
                'key' => 'school_logo',
                'value' => '/images/logo-smkn1sragen.png',
                'type' => 'string',
                'group' => 'general',
                'description' => 'Path logo sekolah',
                'is_public' => true,
            ],
            [
                'key' => 'app_tagline',
                'value' => 'Guru dan Cita - Platform Pembelajaran Digital SMK',
                'type' => 'string',
                'group' => 'general',
                'description' => 'Tagline aplikasi',
                'is_public' => true,
            ],

            // ===================================================
            // ACADEMIC SETTINGS
            // ===================================================
            [
                'key' => 'current_academic_year',
                'value' => '2025/2026',
                'type' => 'string',
                'group' => 'academic',
                'description' => 'Tahun ajaran aktif',
                'is_public' => true,
            ],
            [
                'key' => 'current_semester',
                'value' => 'ganjil',
                'type' => 'string',
                'group' => 'academic',
                'description' => 'Semester aktif (ganjil/genap)',
                'is_public' => true,
            ],
            [
                'key' => 'max_students_per_class',
                'value' => '36',
                'type' => 'integer',
                'group' => 'academic',
                'description' => 'Maksimum siswa per kelas',
                'is_public' => false,
            ],
            [
                'key' => 'passing_grade',
                'value' => '75',
                'type' => 'integer',
                'group' => 'academic',
                'description' => 'Nilai KKM default',
                'is_public' => true,
            ],

            // ===================================================
            // AI SETTINGS
            // ===================================================
            [
                'key' => 'ai_enabled',
                'value' => 'true',
                'type' => 'boolean',
                'group' => 'ai',
                'description' => 'Fitur AI aktif',
                'is_public' => false,
            ],
            [
                'key' => 'ai_default_model',
                'value' => 'anthropic/claude-3.5-sonnet',
                'type' => 'string',
                'group' => 'ai',
                'description' => 'Model AI default',
                'is_public' => false,
            ],
            [
                'key' => 'ai_fallback_model',
                'value' => 'meta-llama/llama-3.1-8b-instruct',
                'type' => 'string',
                'group' => 'ai',
                'description' => 'Model AI fallback (jika rate limit)',
                'is_public' => false,
            ],
            [
                'key' => 'ai_max_prompt_length',
                'value' => '4000',
                'type' => 'integer',
                'group' => 'ai',
                'description' => 'Panjang maksimal prompt (karakter)',
                'is_public' => false,
            ],
            [
                'key' => 'ai_block_during_exam',
                'value' => 'true',
                'type' => 'boolean',
                'group' => 'ai',
                'description' => 'Blokir AI saat ujian',
                'is_public' => false,
            ],
            [
                'key' => 'ai_student_monitoring',
                'value' => 'true',
                'type' => 'boolean',
                'group' => 'ai',
                'description' => 'Monitoring penggunaan AI siswa',
                'is_public' => false,
            ],

            // ===================================================
            // SECURITY SETTINGS
            // ===================================================
            [
                'key' => 'max_login_attempts',
                'value' => '5',
                'type' => 'integer',
                'group' => 'security',
                'description' => 'Maksimum percobaan login gagal',
                'is_public' => false,
            ],
            [
                'key' => 'lockout_duration_minutes',
                'value' => '30',
                'type' => 'integer',
                'group' => 'security',
                'description' => 'Durasi lockout (menit)',
                'is_public' => false,
            ],
            [
                'key' => 'password_min_length',
                'value' => '8',
                'type' => 'integer',
                'group' => 'security',
                'description' => 'Panjang minimum password',
                'is_public' => true,
            ],
            [
                'key' => 'require_password_complexity',
                'value' => 'true',
                'type' => 'boolean',
                'group' => 'security',
                'description' => 'Wajib password kompleks (huruf, angka, simbol)',
                'is_public' => true,
            ],
            [
                'key' => 'session_timeout_minutes',
                'value' => '120',
                'type' => 'integer',
                'group' => 'security',
                'description' => 'Timeout sesi (menit)',
                'is_public' => false,
            ],
            [
                'key' => 'audit_log_retention_days',
                'value' => '365',
                'type' => 'integer',
                'group' => 'security',
                'description' => 'Retensi log audit (hari)',
                'is_public' => false,
            ],

            // ===================================================
            // NOTIFICATION SETTINGS
            // ===================================================
            [
                'key' => 'email_notifications_enabled',
                'value' => 'true',
                'type' => 'boolean',
                'group' => 'notification',
                'description' => 'Notifikasi email aktif',
                'is_public' => false,
            ],
            [
                'key' => 'push_notifications_enabled',
                'value' => 'false',
                'type' => 'boolean',
                'group' => 'notification',
                'description' => 'Push notification aktif',
                'is_public' => false,
            ],

            // ===================================================
            // UPLOAD SETTINGS
            // ===================================================
            [
                'key' => 'max_file_size_mb',
                'value' => '50',
                'type' => 'integer',
                'group' => 'upload',
                'description' => 'Ukuran maksimal file upload (MB)',
                'is_public' => true,
            ],
            [
                'key' => 'allowed_document_types',
                'value' => '["pdf","doc","docx","ppt","pptx","xls","xlsx"]',
                'type' => 'json',
                'group' => 'upload',
                'description' => 'Tipe dokumen yang diperbolehkan',
                'is_public' => true,
            ],
            [
                'key' => 'allowed_video_types',
                'value' => '["mp4","webm","mov"]',
                'type' => 'json',
                'group' => 'upload',
                'description' => 'Tipe video yang diperbolehkan',
                'is_public' => true,
            ],
            [
                'key' => 'allowed_image_types',
                'value' => '["jpg","jpeg","png","gif","webp"]',
                'type' => 'json',
                'group' => 'upload',
                'description' => 'Tipe gambar yang diperbolehkan',
                'is_public' => true,
            ],
        ];

        foreach ($configs as $config) {
            DB::table('system_configurations')->insert([
                'id' => Str::uuid(),
                'key' => $config['key'],
                'value' => $config['value'],
                'type' => $config['type'],
                'group' => $config['group'],
                'description' => $config['description'],
                'is_public' => $config['is_public'],
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        $this->command->info('✅ System Configurations seeded: ' . count($configs) . ' settings');
    }
}
