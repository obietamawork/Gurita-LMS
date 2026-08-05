<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    /**
     * Align the academic master data with SMK Negeri 1 Sragen without
     * deleting legacy rows that may still be referenced by historical data.
     */
    public function up(): void
    {
        $renames = [
            'TKJ' => ['code' => 'TKJT', 'name' => 'Teknik Jaringan Komputer dan Telekomunikasi'],
            'OTKP' => ['code' => 'MPLB', 'name' => 'Manajemen Perkantoran dan Layanan Bisnis'],
            'BDP' => ['code' => 'PM', 'name' => 'Pemasaran'],
            'MM' => ['code' => 'DKV', 'name' => 'Desain Komunikasi Visual'],
        ];

        foreach ($renames as $oldCode => $replacement) {
            $department = DB::table('departments')
                ->where('code', $oldCode)
                ->whereNull('deleted_at')
                ->first();

            if (! $department) {
                continue;
            }

            DB::table('departments')->where('id', $department->id)->update([
                'code' => $replacement['code'],
                'name' => $replacement['name'],
                'is_active' => true,
                'updated_at' => now(),
            ]);

            $classrooms = DB::table('classrooms')
                ->where('department_id', $department->id)
                ->whereNull('deleted_at')
                ->get();

            foreach ($classrooms as $classroom) {
                $grade = DB::table('grade_levels')->where('id', $classroom->grade_level_id)->first();
                $suffix = trim((string) preg_replace(
                    '/^(?:XII|XI|X)\s+|^'.preg_quote($oldCode, '/').'\s+/i',
                    '',
                    (string) $classroom->name,
                ));
                $suffix = trim((string) preg_replace(
                    '/^'.preg_quote($oldCode, '/').'\s+/i',
                    '',
                    $suffix,
                ));
                $name = trim($replacement['code'].' '.($suffix !== '' ? $suffix : '1'));

                DB::table('classrooms')->where('id', $classroom->id)->update([
                    'name' => $name,
                    'full_name' => trim(($grade?->name ?? '').' '.$name),
                    'updated_at' => now(),
                ]);
            }
        }

        $canonical = [
            ['code' => 'AKL', 'name' => 'Akuntansi dan Keuangan Lembaga'],
            ['code' => 'MPLB', 'name' => 'Manajemen Perkantoran dan Layanan Bisnis'],
            ['code' => 'PM', 'name' => 'Pemasaran'],
            ['code' => 'TKJT', 'name' => 'Teknik Jaringan Komputer dan Telekomunikasi'],
            ['code' => 'DKV', 'name' => 'Desain Komunikasi Visual'],
            ['code' => 'BSN', 'name' => 'Busana'],
        ];

        foreach ($canonical as $index => $item) {
            $existing = DB::table('departments')->where('code', $item['code'])->first();

            if ($existing) {
                DB::table('departments')->where('id', $existing->id)->update([
                    'name' => $item['name'],
                    'is_active' => true,
                    'sort_order' => $index + 1,
                    'deleted_at' => null,
                    'updated_at' => now(),
                ]);

                continue;
            }

            DB::table('departments')->insert([
                'id' => (string) Str::uuid(),
                'code' => $item['code'],
                'name' => $item['name'],
                'description' => null,
                'head_teacher_id' => null,
                'is_active' => true,
                'sort_order' => $index + 1,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        $canonicalCodes = array_column($canonical, 'code');
        $legacyDepartmentIds = DB::table('departments')
            ->whereNotIn('code', $canonicalCodes)
            ->whereNull('deleted_at')
            ->pluck('id');

        DB::table('departments')
            ->whereIn('id', $legacyDepartmentIds)
            ->update(['is_active' => false, 'updated_at' => now()]);

        DB::table('classrooms')
            ->whereIn('department_id', $legacyDepartmentIds)
            ->whereNull('deleted_at')
            ->update(['is_active' => false, 'updated_at' => now()]);

        if (Schema::hasColumn('classrooms', 'room_location')) {
            Schema::table('classrooms', function (Blueprint $table) {
                $table->dropColumn('room_location');
            });
        }
    }

    public function down(): void
    {
        if (! Schema::hasColumn('classrooms', 'room_location')) {
            Schema::table('classrooms', function (Blueprint $table) {
                $table->string('room_location')->nullable();
            });
        }
    }
};
