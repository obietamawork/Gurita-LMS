<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class SMKStructureSeeder extends Seeder
{
    /** Seed the canonical SMK Negeri 1 Sragen academic structure. */
    public function run(): void
    {
        $departments = [
            ['code' => 'AKL', 'name' => 'Akuntansi dan Keuangan Lembaga'],
            ['code' => 'MPLB', 'name' => 'Manajemen Perkantoran dan Layanan Bisnis'],
            ['code' => 'PM', 'name' => 'Pemasaran'],
            ['code' => 'TKJT', 'name' => 'Teknik Jaringan Komputer dan Telekomunikasi'],
            ['code' => 'DKV', 'name' => 'Desain Komunikasi Visual'],
            ['code' => 'BSN', 'name' => 'Busana'],
        ];

        foreach ($departments as $index => $department) {
            $existing = DB::table('departments')->where('code', $department['code'])->first();
            $payload = [
                'name' => $department['name'],
                'description' => null,
                'is_active' => true,
                'sort_order' => $index + 1,
                'deleted_at' => null,
                'updated_at' => now(),
            ];

            if ($existing) {
                DB::table('departments')->where('id', $existing->id)->update($payload);
            } else {
                DB::table('departments')->insert([
                    'id' => (string) Str::uuid(),
                    'code' => $department['code'],
                    'head_teacher_id' => null,
                    'created_at' => now(),
                    ...$payload,
                ]);
            }
        }

        $activeYear = DB::table('academic_years')->where('name', '2025/2026')->first();
        if (! $activeYear) {
            $academicYearId = (string) Str::uuid();
            DB::table('academic_years')->insert([
                'id' => $academicYearId,
                'name' => '2025/2026',
                'start_date' => '2025-07-14',
                'end_date' => '2026-06-20',
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        } else {
            $academicYearId = $activeYear->id;
        }

        foreach ([
            ['name' => 'ganjil', 'label' => 'Ganjil', 'start' => '2025-07-14', 'end' => '2025-12-20', 'active' => true],
            ['name' => 'genap', 'label' => 'Genap', 'start' => '2026-01-05', 'end' => '2026-06-20', 'active' => false],
        ] as $semester) {
            $existingSemester = DB::table('semesters')
                ->where('academic_year_id', $academicYearId)
                ->where('semester', $semester['name'])
                ->first();
            $semesterPayload = [
                'name' => "Semester {$semester['label']} 2025/2026",
                'start_date' => $semester['start'],
                'end_date' => $semester['end'],
                'is_active' => $semester['active'],
                'updated_at' => now(),
            ];

            if ($existingSemester) {
                DB::table('semesters')->where('id', $existingSemester->id)->update($semesterPayload);
            } else {
                DB::table('semesters')->insert([
                    'id' => (string) Str::uuid(),
                    'academic_year_id' => $academicYearId,
                    'semester' => $semester['name'],
                    'created_at' => now(),
                    ...$semesterPayload,
                ]);
            }
        }

        $gradeIds = [];
        foreach ([['X', 10], ['XI', 11], ['XII', 12]] as [$name, $level]) {
            $grade = DB::table('grade_levels')->where('level', $level)->first();
            if ($grade) {
                DB::table('grade_levels')->where('id', $grade->id)->update([
                    'name' => $name,
                    'description' => "Kelas {$name}",
                    'is_active' => true,
                    'updated_at' => now(),
                ]);
                $gradeIds[$name] = $grade->id;
            } else {
                $gradeIds[$name] = (string) Str::uuid();
                DB::table('grade_levels')->insert([
                    'id' => $gradeIds[$name],
                    'name' => $name,
                    'level' => $level,
                    'description' => "Kelas {$name}",
                    'is_active' => true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        }

        // Small reproducible demo set; administrators manage the real class list.
        $demoClasses = [
            'TKJT' => [1, 2, 3],
            'DKV' => [1, 2],
        ];

        foreach ($demoClasses as $departmentCode => $numbers) {
            $departmentId = DB::table('departments')->where('code', $departmentCode)->value('id');
            foreach ($gradeIds as $gradeName => $gradeId) {
                foreach ($numbers as $number) {
                    $name = "{$departmentCode} {$number}";
                    $existingClassroom = DB::table('classrooms')
                        ->where('department_id', $departmentId)
                        ->where('grade_level_id', $gradeId)
                        ->where('academic_year_id', $academicYearId)
                        ->where('name', $name)
                        ->first();
                    $classroomPayload = [
                        'full_name' => "{$gradeName} {$name}",
                        'capacity' => 36,
                        'is_active' => true,
                        'deleted_at' => null,
                        'updated_at' => now(),
                    ];

                    if ($existingClassroom) {
                        DB::table('classrooms')->where('id', $existingClassroom->id)->update($classroomPayload);
                    } else {
                        DB::table('classrooms')->insert([
                            'id' => (string) Str::uuid(),
                            'department_id' => $departmentId,
                            'grade_level_id' => $gradeId,
                            'academic_year_id' => $academicYearId,
                            'name' => $name,
                            'homeroom_teacher_id' => null,
                            'created_at' => now(),
                            ...$classroomPayload,
                        ]);
                    }
                }
            }
        }
    }
}
