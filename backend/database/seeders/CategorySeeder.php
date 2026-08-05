<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class CategorySeeder extends Seeder
{
    /**
     * Seed Mata Pelajaran SMK berdasarkan Kurikulum Merdeka
     */
    public function run(): void
    {
        $categories = [
            // ===================================================
            // KELOMPOK A: MUATAN NASIONAL
            // ===================================================
            [
                'id' => $muatanNasional = Str::uuid(),
                'name' => 'Muatan Nasional',
                'slug' => 'muatan-nasional',
                'description' => 'Mata pelajaran wajib untuk semua jurusan',
                'parent_id' => null,
                'is_active' => true,
                'order' => 1,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Pendidikan Agama dan Budi Pekerti',
                'slug' => 'pendidikan-agama',
                'description' => 'Pendidikan karakter dan nilai-nilai keagamaan',
                'parent_id' => $muatanNasional,
                'is_active' => true,
                'order' => 1,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Pendidikan Pancasila',
                'slug' => 'pendidikan-pancasila',
                'description' => 'Pembelajaran nilai-nilai Pancasila dan kewarganegaraan',
                'parent_id' => $muatanNasional,
                'is_active' => true,
                'order' => 2,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Bahasa Indonesia',
                'slug' => 'bahasa-indonesia',
                'description' => 'Keterampilan berbahasa Indonesia',
                'parent_id' => $muatanNasional,
                'is_active' => true,
                'order' => 3,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Matematika',
                'slug' => 'matematika',
                'description' => 'Matematika dasar dan terapan',
                'parent_id' => $muatanNasional,
                'is_active' => true,
                'order' => 4,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Bahasa Inggris',
                'slug' => 'bahasa-inggris',
                'description' => 'Bahasa Inggris umum dan vokasi',
                'parent_id' => $muatanNasional,
                'is_active' => true,
                'order' => 5,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Sejarah Indonesia',
                'slug' => 'sejarah-indonesia',
                'description' => 'Sejarah bangsa Indonesia',
                'parent_id' => $muatanNasional,
                'is_active' => true,
                'order' => 6,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Pendidikan Jasmani',
                'slug' => 'penjas',
                'description' => 'Pendidikan jasmani, olahraga, dan kesehatan',
                'parent_id' => $muatanNasional,
                'is_active' => true,
                'order' => 7,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Informatika',
                'slug' => 'informatika',
                'description' => 'Dasar-dasar informatika dan computational thinking',
                'parent_id' => $muatanNasional,
                'is_active' => true,
                'order' => 8,
            ],

            // ===================================================
            // KELOMPOK B: MUATAN KEWILAYAHAN
            // ===================================================
            [
                'id' => $muatanKewilayahan = Str::uuid(),
                'name' => 'Muatan Kewilayahan',
                'slug' => 'muatan-kewilayahan',
                'description' => 'Mata pelajaran muatan lokal',
                'parent_id' => null,
                'is_active' => true,
                'order' => 2,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Bahasa Jawa',
                'slug' => 'bahasa-jawa',
                'description' => 'Bahasa dan budaya Jawa',
                'parent_id' => $muatanKewilayahan,
                'is_active' => true,
                'order' => 1,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Seni Budaya',
                'slug' => 'seni-budaya',
                'description' => 'Seni rupa, musik, dan tari',
                'parent_id' => $muatanKewilayahan,
                'is_active' => true,
                'order' => 2,
            ],

            // ===================================================
            // KELOMPOK C1: DASAR BIDANG KEAHLIAN (TI)
            // ===================================================
            [
                'id' => $dasarTI = Str::uuid(),
                'name' => 'Dasar Bidang Keahlian TI',
                'slug' => 'dasar-ti',
                'description' => 'Dasar-dasar Teknologi Informasi',
                'parent_id' => null,
                'is_active' => true,
                'order' => 3,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Dasar-dasar Teknik Komputer',
                'slug' => 'dasar-tekkom',
                'description' => 'Hardware, software, dan sistem komputer',
                'parent_id' => $dasarTI,
                'is_active' => true,
                'order' => 1,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Pemrograman Dasar',
                'slug' => 'pemrograman-dasar',
                'description' => 'Algoritma dan pemrograman dasar',
                'parent_id' => $dasarTI,
                'is_active' => true,
                'order' => 2,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Jaringan Komputer Dasar',
                'slug' => 'jarkom-dasar',
                'description' => 'Konsep dasar jaringan komputer',
                'parent_id' => $dasarTI,
                'is_active' => true,
                'order' => 3,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Sistem Operasi',
                'slug' => 'sistem-operasi',
                'description' => 'Sistem operasi Windows dan Linux',
                'parent_id' => $dasarTI,
                'is_active' => true,
                'order' => 4,
            ],

            // ===================================================
            // KELOMPOK C2: KOMPETENSI KEAHLIAN TKJ
            // ===================================================
            [
                'id' => $kkTKJ = Str::uuid(),
                'name' => 'Kompetensi Keahlian TKJ',
                'slug' => 'kk-tkj',
                'description' => 'Teknik Komputer dan Jaringan',
                'parent_id' => null,
                'is_active' => true,
                'order' => 4,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Komputer dan Jaringan',
                'slug' => 'tkj-komputer-jaringan',
                'description' => 'Perakitan dan troubleshooting komputer',
                'parent_id' => $kkTKJ,
                'is_active' => true,
                'order' => 1,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Administrasi Infrastruktur Jaringan',
                'slug' => 'tkj-aij',
                'description' => 'Konfigurasi router, switch, dan firewall',
                'parent_id' => $kkTKJ,
                'is_active' => true,
                'order' => 2,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Administrasi Sistem Jaringan',
                'slug' => 'tkj-asj',
                'description' => 'Administrasi server dan layanan jaringan',
                'parent_id' => $kkTKJ,
                'is_active' => true,
                'order' => 3,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Teknologi Layanan Jaringan',
                'slug' => 'tkj-tlj',
                'description' => 'VoIP, cloud, dan layanan jaringan modern',
                'parent_id' => $kkTKJ,
                'is_active' => true,
                'order' => 4,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Keamanan Jaringan',
                'slug' => 'tkj-keamanan-jaringan',
                'description' => 'Network security dan ethical hacking',
                'parent_id' => $kkTKJ,
                'is_active' => true,
                'order' => 5,
            ],

            // ===================================================
            // KELOMPOK C2: KOMPETENSI KEAHLIAN RPL
            // ===================================================
            [
                'id' => $kkRPL = Str::uuid(),
                'name' => 'Kompetensi Keahlian RPL',
                'slug' => 'kk-rpl',
                'description' => 'Rekayasa Perangkat Lunak',
                'parent_id' => null,
                'is_active' => true,
                'order' => 5,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Pemrograman Web',
                'slug' => 'rpl-pemrograman-web',
                'description' => 'HTML, CSS, JavaScript, PHP',
                'parent_id' => $kkRPL,
                'is_active' => true,
                'order' => 1,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Pemrograman Berorientasi Objek',
                'slug' => 'rpl-pbo',
                'description' => 'OOP dengan Java/C#',
                'parent_id' => $kkRPL,
                'is_active' => true,
                'order' => 2,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Pemrograman Mobile',
                'slug' => 'rpl-mobile',
                'description' => 'Pengembangan aplikasi Android/iOS',
                'parent_id' => $kkRPL,
                'is_active' => true,
                'order' => 3,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Basis Data',
                'slug' => 'rpl-basis-data',
                'description' => 'SQL, MySQL, PostgreSQL',
                'parent_id' => $kkRPL,
                'is_active' => true,
                'order' => 4,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Produk Kreatif dan Kewirausahaan',
                'slug' => 'rpl-pkk',
                'description' => 'Project-based learning dan entrepreneurship',
                'parent_id' => $kkRPL,
                'is_active' => true,
                'order' => 5,
            ],

            // ===================================================
            // KELOMPOK C2: KOMPETENSI KEAHLIAN MULTIMEDIA
            // ===================================================
            [
                'id' => $kkMM = Str::uuid(),
                'name' => 'Kompetensi Keahlian Multimedia',
                'slug' => 'kk-multimedia',
                'description' => 'Desain dan Produksi Multimedia',
                'parent_id' => null,
                'is_active' => true,
                'order' => 6,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Desain Grafis',
                'slug' => 'mm-desain-grafis',
                'description' => 'Adobe Photoshop, Illustrator, CorelDraw',
                'parent_id' => $kkMM,
                'is_active' => true,
                'order' => 1,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Animasi 2D dan 3D',
                'slug' => 'mm-animasi',
                'description' => 'After Effects, Blender, Maya',
                'parent_id' => $kkMM,
                'is_active' => true,
                'order' => 2,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Video Editing',
                'slug' => 'mm-video-editing',
                'description' => 'Premiere Pro, DaVinci Resolve',
                'parent_id' => $kkMM,
                'is_active' => true,
                'order' => 3,
            ],
            [
                'id' => Str::uuid(),
                'name' => 'Fotografi dan Videografi',
                'slug' => 'mm-fotografi',
                'description' => 'Teknik pengambilan gambar dan video',
                'parent_id' => $kkMM,
                'is_active' => true,
                'order' => 4,
            ],
        ];

        // Insert categories
        foreach ($categories as $category) {
            $data = array_merge($category, [
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            DB::table('categories')->insert($data);
        }

        $this->command->info('✅ Categories (Mata Pelajaran) seeded: ' . count($categories) . ' kategori');
    }
}
