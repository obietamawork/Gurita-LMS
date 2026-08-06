<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\AcademicYear;
use App\Models\Classroom;
use App\Models\ClassroomStudent;
use App\Models\Department;
use App\Models\Enrollment;
use App\Models\GradeLevel;
use App\Models\Semester;
use App\Models\StudentProfile;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ClassManagementController extends Controller
{
    /**
     * Get all departments (jurusan)
     */
    public function getDepartments(Request $request): JsonResponse
    {
        $query = Department::with('headTeacher:id,name')
            ->withCount([
                'classrooms as classrooms_count' => fn ($classrooms) => $classrooms
                    ->where('is_active', true)
                    ->whereHas('academicYear', fn ($year) => $year->where('is_active', true)),
                'studentProfiles',
            ])
            ->orderBy('sort_order');

        if (! $request->boolean('include_inactive', false)) {
            $query->active();
        }

        $departments = $query->get();

        return response()->json([
            'success' => true,
            'data' => $departments,
        ]);
    }

    /**
     * Create new department
     */
    public function createDepartment(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'code' => 'required|string|max:10|unique:departments,code',
            'name' => 'required|string|max:255',
            'description' => 'nullable|string',
            'head_teacher_id' => 'nullable|uuid|exists:users,id',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation error',
                'errors' => $validator->errors(),
            ], 422);
        }

        $department = Department::create([
            ...$validator->validated(),
            'code' => strtoupper($request->code),
            'sort_order' => ((int) Department::max('sort_order')) + 1,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Konsentrasi keahlian berhasil dibuat',
            'data' => $department,
        ], 201);
    }

    /**
     * Update department
     */
    public function updateDepartment(Request $request, string $id): JsonResponse
    {
        $department = Department::findOrFail($id);

        $validator = Validator::make($request->all(), [
            'code' => 'sometimes|string|max:10|unique:departments,code,'.$id,
            'name' => 'sometimes|string|max:255',
            'description' => 'nullable|string',
            'head_teacher_id' => 'nullable|uuid|exists:users,id',
            'is_active' => 'sometimes|boolean',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation error',
                'errors' => $validator->errors(),
            ], 422);
        }

        $oldCode = strtoupper($department->code);
        $validated = $validator->validated();
        if (isset($validated['code'])) {
            $validated['code'] = strtoupper($validated['code']);
        }

        DB::transaction(function () use ($department, $validated, $oldCode) {
            $department->update($validated);
            $department->refresh();

            Classroom::with('gradeLevel:id,name')
                ->where('department_id', $department->id)
                ->get()
                ->each(function (Classroom $classroom) use ($department, $oldCode) {
                    $suffix = preg_replace('/^'.preg_quote($oldCode, '/').'\s+/i', '', $classroom->name);
                    $name = strtoupper($department->code).' '.trim((string) $suffix);
                    $classroom->update([
                        'name' => $name,
                        'full_name' => Classroom::generateFullName($classroom->gradeLevel, $department, $name),
                    ]);
                });
        });

        return response()->json([
            'success' => true,
            'message' => 'Konsentrasi keahlian berhasil diupdate',
            'data' => $department,
        ]);
    }

    /**
     * Delete department
     */
    public function deleteDepartment(string $id): JsonResponse
    {
        $department = Department::withCount('classrooms')->findOrFail($id);

        if ($department->classrooms_count > 0) {
            DB::transaction(function () use ($department) {
                $department->update(['is_active' => false]);
                Classroom::where('department_id', $department->id)->update(['is_active' => false]);
            });

            return response()->json([
                'success' => true,
                'message' => 'Konsentrasi diarsipkan; kelas dan histori lama tetap tersimpan',
                'data' => ['archived' => true],
            ]);
        }

        $department->delete();

        return response()->json([
            'success' => true,
            'message' => 'Konsentrasi keahlian berhasil dihapus',
        ]);
    }

    /**
     * Get all grade levels
     */
    public function getGradeLevels(Request $request): JsonResponse
    {
        $query = GradeLevel::withCount([
            'classrooms as classrooms_count' => fn ($classrooms) => $classrooms
                ->where('is_active', true)
                ->whereHas('academicYear', fn ($year) => $year->where('is_active', true)),
        ])->orderBy('level');
        if (! $request->boolean('include_inactive', false)) {
            $query->active();
        }
        $levels = $query->get();

        return response()->json([
            'success' => true,
            'data' => $levels,
        ]);
    }

    public function createGradeLevel(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:10', 'unique:grade_levels,name'],
            'level' => ['required', 'integer', 'min:1', 'max:20', 'unique:grade_levels,level'],
            'description' => ['nullable', 'string', 'max:500'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $gradeLevel = GradeLevel::create($validated);

        return response()->json([
            'success' => true,
            'message' => 'Tingkat berhasil dibuat',
            'data' => $gradeLevel,
        ], 201);
    }

    public function updateGradeLevel(Request $request, string $id): JsonResponse
    {
        $gradeLevel = GradeLevel::findOrFail($id);
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:10', Rule::unique('grade_levels', 'name')->ignore($id)],
            'level' => ['sometimes', 'required', 'integer', 'min:1', 'max:20', Rule::unique('grade_levels', 'level')->ignore($id)],
            'description' => ['nullable', 'string', 'max:500'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        DB::transaction(function () use ($gradeLevel, $validated) {
            $gradeLevel->update($validated);
            $gradeLevel->refresh();

            Classroom::with('department:id,code')
                ->where('grade_level_id', $gradeLevel->id)
                ->get()
                ->each(function (Classroom $classroom) use ($gradeLevel) {
                    $classroom->update([
                        'full_name' => Classroom::generateFullName($gradeLevel, $classroom->department, $classroom->name),
                    ]);
                });
        });

        return response()->json([
            'success' => true,
            'message' => 'Tingkat berhasil diperbarui',
            'data' => $gradeLevel->fresh(),
        ]);
    }

    public function deleteGradeLevel(string $id): JsonResponse
    {
        $gradeLevel = GradeLevel::withCount('classrooms')->findOrFail($id);
        if ($gradeLevel->classrooms_count > 0) {
            $gradeLevel->update(['is_active' => false]);
            Classroom::where('grade_level_id', $gradeLevel->id)->update(['is_active' => false]);

            return response()->json([
                'success' => true,
                'message' => 'Tingkat diarsipkan; histori kelas tetap tersimpan',
                'data' => ['archived' => true],
            ]);
        }

        $gradeLevel->delete();

        return response()->json([
            'success' => true,
            'message' => 'Tingkat berhasil dihapus',
        ]);
    }

    /**
     * Get all academic years
     */
    public function getAcademicYears(): JsonResponse
    {
        $years = AcademicYear::with('semesters')
            ->orderByDesc('start_date')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $years,
        ]);
    }

    /**
     * Create academic year
     */
    public function createAcademicYear(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name' => 'required|string|max:255|unique:academic_years,name',
            'start_date' => 'required|date',
            'end_date' => 'required|date|after:start_date',
            'is_active' => 'boolean',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation error',
                'errors' => $validator->errors(),
            ], 422);
        }

        DB::transaction(function () use ($request, &$academicYear) {
            // Deactivate other years if this one is active
            if ($request->is_active) {
                AcademicYear::where('is_active', true)->update(['is_active' => false]);
            }

            $academicYear = AcademicYear::create($request->all());

            // Create semesters
            Semester::create([
                'academic_year_id' => $academicYear->id,
                'semester' => 'ganjil',
                'name' => "Semester Ganjil {$academicYear->name}",
                'start_date' => $academicYear->start_date,
                'end_date' => $academicYear->start_date->copy()->addMonths(5),
                'is_active' => $request->boolean('is_active'),
            ]);

            Semester::create([
                'academic_year_id' => $academicYear->id,
                'semester' => 'genap',
                'name' => "Semester Genap {$academicYear->name}",
                'start_date' => $academicYear->start_date->copy()->addMonths(6),
                'end_date' => $academicYear->end_date,
                'is_active' => false,
            ]);
        });

        return response()->json([
            'success' => true,
            'message' => 'Tahun ajaran berhasil dibuat',
            'data' => $academicYear->load('semesters'),
        ], 201);
    }

    public function updateAcademicYear(Request $request, string $id): JsonResponse
    {
        $academicYear = AcademicYear::findOrFail($id);
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255', Rule::unique('academic_years', 'name')->ignore($id)],
            'start_date' => ['sometimes', 'required', 'date'],
            'end_date' => ['sometimes', 'required', 'date', 'after:start_date'],
        ]);
        $academicYear->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'Tahun ajaran berhasil diperbarui',
            'data' => $academicYear->fresh('semesters'),
        ]);
    }

    public function activateAcademicYear(string $id): JsonResponse
    {
        $academicYear = AcademicYear::findOrFail($id);
        DB::transaction(function () use ($academicYear) {
            AcademicYear::query()->update(['is_active' => false]);
            Semester::query()->update(['is_active' => false]);
            $academicYear->update(['is_active' => true]);
            $academicYear->semesters()->orderBy('start_date')->first()?->update(['is_active' => true]);

            // Enrollments left incomplete in a year that just stopped being
            // current no longer count as "active" or eligible to become
            // "completed" later — they're archived as expired instead.
            // Scoped to status='active' only, so this is safe to re-run.
            $this->expireStaleEnrollments(function ($query) use ($academicYear) {
                $query->whereHas('course', function ($q) use ($academicYear) {
                    $q->where('academic_year_id', '!=', $academicYear->id);
                });
            });
        });

        return response()->json(['success' => true, 'message' => 'Tahun ajaran aktif diperbarui']);
    }

    /**
     * Mark still-active, not-yet-100%-progress enrollments matching the given
     * scope as 'expired'. Never touches already completed/expired/cancelled
     * rows, so calling this repeatedly (re-activating a year, re-running a
     * partial promotion) has no side effects beyond the first run.
     */
    private function expireStaleEnrollments(\Closure $scopeCallback): int
    {
        $query = Enrollment::query()
            ->where('status', 'active')
            ->where('progress', '<', 100);

        $scopeCallback($query);

        return $query->update(['status' => 'expired', 'updated_at' => now()]);
    }

    public function deleteAcademicYear(string $id): JsonResponse
    {
        $academicYear = AcademicYear::withCount('classrooms')->findOrFail($id);
        if ($academicYear->is_active) {
            return response()->json([
                'success' => false,
                'message' => 'Aktifkan tahun ajaran lain sebelum mengarsipkan tahun ini',
            ], 422);
        }

        $academicYear->delete();

        return response()->json([
            'success' => true,
            'message' => $academicYear->classrooms_count > 0
                ? 'Tahun ajaran diarsipkan dan histori kelas tetap tersimpan'
                : 'Tahun ajaran dihapus',
        ]);
    }

    /**
     * Get all classrooms with filters
     */
    public function getClassrooms(Request $request): JsonResponse
    {
        $query = Classroom::with([
            'department:id,code,name',
            'gradeLevel:id,name,level',
            'academicYear:id,name,is_active',
            'homeroomTeacher:id,name',
        ])->withCount('students');

        // Filter by department
        if ($request->has('department_id')) {
            $query->where('department_id', $request->department_id);
        }

        // Filter by grade level
        if ($request->has('grade_level_id')) {
            $query->where('grade_level_id', $request->grade_level_id);
        }

        // Filter by academic year (default to active year). Callers that need
        // to find classrooms regardless of year — e.g. a student search
        // filter, where a student may sit in a prior-year classroom — can
        // pass all_years=1 to skip this scoping entirely.
        if ($request->has('academic_year_id')) {
            $query->where('academic_year_id', $request->academic_year_id);
        } elseif (! $request->boolean('all_years', false)) {
            $query->whereHas('academicYear', fn ($q) => $q->where('is_active', true));
        }

        // Filter active only
        if ($request->boolean('active_only', true)) {
            $query->where('is_active', true);
        }

        $classrooms = $query->orderBy('full_name')->get();

        return response()->json([
            'success' => true,
            'data' => $classrooms,
        ]);
    }

    /**
     * Create classroom
     */
    public function createClassroom(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'department_id' => 'required|uuid|exists:departments,id',
            'grade_level_id' => 'required|uuid|exists:grade_levels,id',
            'academic_year_id' => 'required|uuid|exists:academic_years,id',
            'name' => 'required|string|max:30',
            'homeroom_teacher_id' => 'nullable|uuid|exists:users,id',
            'capacity' => 'sometimes|integer|min:1|max:50',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation error',
                'errors' => $validator->errors(),
            ], 422);
        }

        $department = Department::find($request->department_id);
        $gradeLevel = GradeLevel::find($request->grade_level_id);

        $name = $this->normalizeClassroomName($department, $gradeLevel, $request->name);
        $fullName = Classroom::generateFullName($gradeLevel, $department, $name);

        $duplicate = Classroom::withTrashed()
            ->where('department_id', $department->id)
            ->where('grade_level_id', $gradeLevel->id)
            ->where('academic_year_id', $request->academic_year_id)
            ->where('name', $name)
            ->first();
        if ($duplicate) {
            if ($duplicate->trashed() || ! $duplicate->is_active) {
                DB::transaction(function () use ($duplicate, $validator, $name, $fullName) {
                    if ($duplicate->trashed()) {
                        $duplicate->restore();
                    }

                    $duplicate->update([
                        ...$validator->validated(),
                        'name' => $name,
                        'full_name' => $fullName,
                        'is_active' => true,
                    ]);
                });

                return response()->json([
                    'success' => true,
                    'message' => 'Kelas lama ditemukan dan berhasil diaktifkan kembali',
                    'data' => $duplicate->fresh()->load(['department', 'gradeLevel', 'academicYear']),
                ]);
            }

            return response()->json([
                'success' => false,
                'message' => "Kelas {$fullName} sudah tersedia pada tahun ajaran tersebut",
            ], 422);
        }

        $classroom = Classroom::create([
            ...$validator->validated(),
            'name' => $name,
            'full_name' => $fullName,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Kelas berhasil dibuat',
            'data' => $classroom->load(['department', 'gradeLevel', 'academicYear']),
        ], 201);
    }

    /**
     * Update classroom
     */
    public function updateClassroom(Request $request, string $id): JsonResponse
    {
        $classroom = Classroom::findOrFail($id);

        $validator = Validator::make($request->all(), [
            'department_id' => 'sometimes|required|uuid|exists:departments,id',
            'grade_level_id' => 'sometimes|required|uuid|exists:grade_levels,id',
            'academic_year_id' => 'sometimes|required|uuid|exists:academic_years,id',
            'name' => 'sometimes|required|string|max:30',
            'homeroom_teacher_id' => 'nullable|uuid|exists:users,id',
            'capacity' => 'sometimes|integer|min:1|max:50',
            'is_active' => 'sometimes|boolean',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation error',
                'errors' => $validator->errors(),
            ], 422);
        }

        $data = $validator->validated();

        if (isset($data['name']) || isset($data['department_id']) || isset($data['grade_level_id'])) {
            $department = Department::find($data['department_id'] ?? $classroom->department_id);
            $gradeLevel = GradeLevel::find($data['grade_level_id'] ?? $classroom->grade_level_id);
            $data['name'] = $this->normalizeClassroomName(
                $department,
                $gradeLevel,
                $data['name'] ?? $classroom->name,
            );
            $data['full_name'] = Classroom::generateFullName($gradeLevel, $department, $data['name']);

            $duplicate = Classroom::withTrashed()
                ->where('department_id', $department->id)
                ->where('grade_level_id', $gradeLevel->id)
                ->where('academic_year_id', $data['academic_year_id'] ?? $classroom->academic_year_id)
                ->where('name', $data['name'])
                ->where('id', '!=', $classroom->id)
                ->exists();
            if ($duplicate) {
                return response()->json([
                    'success' => false,
                    'message' => "Kelas {$data['full_name']} sudah tersedia pada tahun ajaran tersebut",
                ], 422);
            }
        }

        $classroom->update($data);

        return response()->json([
            'success' => true,
            'message' => 'Kelas berhasil diupdate',
            'data' => $classroom->load(['department', 'gradeLevel', 'academicYear', 'homeroomTeacher']),
        ]);
    }

    /**
     * Delete classroom
     */
    public function deleteClassroom(string $id): JsonResponse
    {
        $classroom = Classroom::withCount('students')->findOrFail($id);
        $classroom->update(['is_active' => false]);

        return response()->json([
            'success' => true,
            'message' => $classroom->students_count > 0
                ? 'Kelas diarsipkan; anggota dan histori belajar tetap tersimpan'
                : 'Kelas diarsipkan',
            'data' => ['archived' => true],
        ]);
    }

    public function graduateClassroom(string $id): JsonResponse
    {
        $classroom = Classroom::findOrFail($id);
        $studentIds = ClassroomStudent::where('classroom_id', $classroom->id)
            ->where('academic_year_id', $classroom->academic_year_id)
            ->where('status', 'active')
            ->pluck('student_id');

        DB::transaction(function () use ($classroom, $studentIds) {
            ClassroomStudent::where('classroom_id', $classroom->id)
                ->where('academic_year_id', $classroom->academic_year_id)
                ->where('status', 'active')
                ->update(['status' => 'graduated']);
            StudentProfile::whereIn('user_id', $studentIds)->update(['status' => 'graduated']);
            User::whereIn('id', $studentIds)->update(['status' => 'inactive']);
        });

        return response()->json([
            'success' => true,
            'message' => $studentIds->count().' siswa ditandai lulus',
            'data' => ['graduated_count' => $studentIds->count()],
        ]);
    }

    /**
     * Get students in a classroom
     */
    public function getClassroomStudents(string $classroomId): JsonResponse
    {
        $classroom = Classroom::with([
            'students' => fn ($q) => $q->with('studentProfile')->orderBy('classroom_students.student_number'),
            'department:id,code,name',
            'gradeLevel:id,name',
            'homeroomTeacher:id,name',
        ])->findOrFail($classroomId);

        return response()->json([
            'success' => true,
            'data' => $classroom,
        ]);
    }

    /**
     * Add student to classroom
     */
    public function addStudentToClassroom(Request $request, string $classroomId): JsonResponse
    {
        $classroom = Classroom::findOrFail($classroomId);

        $validator = Validator::make($request->all(), [
            'student_id' => 'required|uuid|exists:users,id',
            'student_number' => 'nullable|integer|min:1',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation error',
                'errors' => $validator->errors(),
            ], 422);
        }

        $student = User::find($request->student_id);
        $result = $this->placeStudentInClassroom(
            $classroom,
            $student,
            $request->student_number,
        );

        if (! $result['success']) {
            return response()->json([
                'success' => false,
                'message' => $result['message'],
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Siswa berhasil ditambahkan ke kelas',
        ]);
    }

    /**
     * Bulk add students to classroom from CSV file
     */
    public function bulkAddStudentsFromCsv(Request $request, string $classroomId): JsonResponse
    {
        $classroom = Classroom::findOrFail($classroomId);

        $validator = Validator::make($request->all(), [
            'file' => 'required|file|mimes:csv,txt|max:5120',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation error',
                'errors' => $validator->errors(),
            ], 422);
        }

        $path = $request->file('file')?->getRealPath();
        if (! $path) {
            return response()->json([
                'success' => false,
                'message' => 'File CSV tidak valid',
            ], 422);
        }

        $handle = fopen($path, 'r');
        if (! $handle) {
            return response()->json([
                'success' => false,
                'message' => 'Tidak dapat membaca file CSV',
            ], 422);
        }

        $header = fgetcsv($handle);
        if (! $header || count($header) === 0) {
            fclose($handle);

            return response()->json([
                'success' => false,
                'message' => 'Header CSV wajib ada',
            ], 422);
        }

        $columns = collect($header)
            ->map(fn ($col) => strtolower(trim((string) $col)))
            ->values();

        if (! $columns->contains('email')) {
            fclose($handle);

            return response()->json([
                'success' => false,
                'message' => 'CSV wajib memiliki kolom email',
            ], 422);
        }

        $imported = 0;
        $skipped = 0;
        $rowNum = 1;
        $errors = [];

        while (($row = fgetcsv($handle)) !== false) {
            $rowNum++;

            if (count(array_filter($row, fn ($v) => trim((string) $v) !== '')) === 0) {
                continue;
            }

            $payload = [];
            foreach ($columns as $i => $name) {
                $payload[$name] = trim((string) ($row[$i] ?? ''));
            }

            $email = strtolower($payload['email'] ?? '');
            if ($email === '') {
                $skipped++;
                $errors[] = [
                    'row' => $rowNum,
                    'email' => null,
                    'reason' => 'Email wajib diisi',
                ];

                continue;
            }

            $student = User::where('email', $email)->first();
            if (! $student || ! $student->hasRole('student')) {
                $skipped++;
                $errors[] = [
                    'row' => $rowNum,
                    'email' => $email,
                    'reason' => 'Akun siswa tidak ditemukan',
                ];

                continue;
            }

            $studentNumber = isset($payload['student_number']) && $payload['student_number'] !== ''
              ? (int) $payload['student_number']
              : null;

            $result = $this->placeStudentInClassroom($classroom, $student, $studentNumber);
            if ($result['success']) {
                $imported++;
            } else {
                $skipped++;
                $errors[] = [
                    'row' => $rowNum,
                    'email' => $email,
                    'reason' => $result['message'],
                ];
            }
        }

        fclose($handle);

        return response()->json([
            'success' => true,
            'message' => 'Import siswa kelas selesai',
            'data' => [
                'imported_count' => $imported,
                'skipped_count' => $skipped,
                'error_rows' => $errors,
            ],
        ]);
    }

    /**
     * Bulk add students to classroom from pasted email list
     */
    public function bulkAddStudentsByEmail(Request $request, string $classroomId): JsonResponse
    {
        $classroom = Classroom::findOrFail($classroomId);

        $validator = Validator::make($request->all(), [
            'email_text' => 'nullable|string',
            'emails' => 'nullable|array',
            'emails.*' => 'string',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation error',
                'errors' => $validator->errors(),
            ], 422);
        }

        $emails = collect();

        if ($request->filled('email_text')) {
            $textEmails = preg_split('/\r\n|\r|\n|,|;/', (string) $request->email_text) ?: [];
            $emails = $emails->merge($textEmails);
        }

        if (is_array($request->emails)) {
            $emails = $emails->merge($request->emails);
        }

        $emails = $emails
            ->map(fn ($e) => strtolower(trim((string) $e)))
            ->filter(fn ($e) => $e !== '')
            ->unique()
            ->values();

        if ($emails->isEmpty()) {
            return response()->json([
                'success' => false,
                'message' => 'Daftar email tidak boleh kosong',
            ], 422);
        }

        $imported = 0;
        $skipped = 0;
        $errors = [];

        foreach ($emails as $index => $email) {
            if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $skipped++;
                $errors[] = [
                    'row' => $index + 1,
                    'email' => $email,
                    'reason' => 'Format email tidak valid',
                ];

                continue;
            }

            $student = User::where('email', $email)->first();
            if (! $student || ! $student->hasRole('student')) {
                $skipped++;
                $errors[] = [
                    'row' => $index + 1,
                    'email' => $email,
                    'reason' => 'Akun siswa tidak ditemukan',
                ];

                continue;
            }

            $result = $this->placeStudentInClassroom($classroom, $student, null);
            if ($result['success']) {
                $imported++;
            } else {
                $skipped++;
                $errors[] = [
                    'row' => $index + 1,
                    'email' => $email,
                    'reason' => $result['message'],
                ];
            }
        }

        return response()->json([
            'success' => true,
            'message' => 'Batch email siswa selesai diproses',
            'data' => [
                'imported_count' => $imported,
                'skipped_count' => $skipped,
                'error_rows' => $errors,
            ],
        ]);
    }

    /**
     * Preview promotion plan between academic years
     */
    public function previewPromotion(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'source_academic_year_id' => 'required|uuid|exists:academic_years,id',
            'target_academic_year_id' => 'required|uuid|exists:academic_years,id|different:source_academic_year_id',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation error',
                'errors' => $validator->errors(),
            ], 422);
        }

        $plan = $this->buildPromotionPlan(
            $request->source_academic_year_id,
            $request->target_academic_year_id,
        );

        return response()->json([
            'success' => true,
            'data' => $plan,
        ]);
    }

    /**
     * Execute promotion plan between academic years
     */
    public function executePromotion(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'source_academic_year_id' => 'required|uuid|exists:academic_years,id',
            'target_academic_year_id' => 'required|uuid|exists:academic_years,id|different:source_academic_year_id',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation error',
                'errors' => $validator->errors(),
            ], 422);
        }

        $plan = $this->buildPromotionPlan(
            $request->source_academic_year_id,
            $request->target_academic_year_id,
        );

        $promoted = 0;
        $graduated = 0;
        $skipped = 0;
        $movedStudentIds = [];

        DB::transaction(function () use (&$promoted, &$graduated, &$skipped, &$movedStudentIds, $plan, $request) {
            foreach ($plan['class_summaries'] as $summary) {
                if ($summary['action'] === 'graduate') {
                    $graduatingStudentIds = ClassroomStudent::where('classroom_id', $summary['source_classroom_id'])
                        ->where('academic_year_id', $request->source_academic_year_id)
                        ->where('status', 'active')
                        ->pluck('student_id');

                    ClassroomStudent::where('classroom_id', $summary['source_classroom_id'])
                        ->where('academic_year_id', $request->source_academic_year_id)
                        ->where('status', 'active')
                        ->update(['status' => 'graduated']);

                    StudentProfile::whereIn('user_id', $graduatingStudentIds)
                        ->update(['status' => 'graduated', 'updated_at' => now()]);

                    $graduated += (int) $summary['student_count'];
                    $movedStudentIds = array_merge($movedStudentIds, $graduatingStudentIds->all());

                    continue;
                }

                if ($summary['action'] !== 'promote' || ! $summary['target_classroom_id']) {
                    $skipped += (int) $summary['student_count'];

                    continue;
                }

                $members = ClassroomStudent::where('classroom_id', $summary['source_classroom_id'])
                    ->where('academic_year_id', $request->source_academic_year_id)
                    ->where('status', 'active')
                    ->get();

                $targetClassroom = Classroom::find($summary['target_classroom_id']);
                if (! $targetClassroom) {
                    $skipped += $members->count();

                    continue;
                }

                foreach ($members as $member) {
                    $student = User::find($member->student_id);
                    if (! $student || ! $student->hasRole('student')) {
                        $skipped++;

                        continue;
                    }

                    $result = $this->placeStudentInClassroom($targetClassroom, $student, null);
                    if ($result['success']) {
                        $promoted++;
                        $member->update(['status' => 'moved']);
                        $movedStudentIds[] = $student->id;
                    } else {
                        $skipped++;
                    }
                }
            }

            // Students who were promoted or graduated out of the source year
            // leave behind any still-active, unfinished enrollment there —
            // archive those as expired rather than leaving them "active"
            // forever. Scoped to status='active' only, safe to re-run.
            if (!empty($movedStudentIds)) {
                $this->expireStaleEnrollments(function ($query) use ($movedStudentIds, $request) {
                    $query->whereIn('user_id', array_unique($movedStudentIds))
                        ->whereHas('course', function ($q) use ($request) {
                            $q->where('academic_year_id', $request->source_academic_year_id);
                        });
                });
            }
        });

        return response()->json([
            'success' => true,
            'message' => 'Promosi tahun ajaran selesai diproses',
            'data' => [
                'source_academic_year_id' => $request->source_academic_year_id,
                'target_academic_year_id' => $request->target_academic_year_id,
                'promoted_count' => $promoted,
                'graduated_count' => $graduated,
                'skipped_count' => $skipped,
            ],
        ]);
    }

    /**
     * Remove student from classroom
     */
    public function removeStudentFromClassroom(string $classroomId, string $studentId): JsonResponse
    {
        $classroom = Classroom::findOrFail($classroomId);

        $deleted = ClassroomStudent::where('classroom_id', $classroomId)
            ->where('student_id', $studentId)
            ->where('academic_year_id', $classroom->academic_year_id)
            ->delete();

        if (! $deleted) {
            return response()->json([
                'success' => false,
                'message' => 'Siswa tidak ditemukan di kelas ini',
            ], 404);
        }

        return response()->json([
            'success' => true,
            'message' => 'Siswa berhasil dihapus dari kelas',
        ]);
    }

    /**
     * Get dashboard stats for admin
     */
    public function getDashboardStats(): JsonResponse
    {
        $activeYear = AcademicYear::where('is_active', true)->first();

        $stats = [
            'total_departments' => Department::active()->count(),
            'total_grade_levels' => GradeLevel::active()->count(),
            // Unfiltered — every classroom ever created, including archived
            // ones and those from past academic years. Distinct from
            // active_classrooms below, which is scoped to "currently running".
            'total_classrooms' => Classroom::count(),
            'active_classrooms' => $activeYear
              ? Classroom::where('academic_year_id', $activeYear->id)->active()->count()
              : 0,
            'total_students' => User::role('student')->active()->count(),
            'total_teachers' => User::role('teacher')->active()->count(),
            'active_academic_year' => $activeYear?->name,
            'departments' => Department::active()
                ->withCount([
                    'studentProfiles',
                    'classrooms' => fn ($q) => $activeYear ? $q->where('academic_year_id', $activeYear->id) : $q,
                ])
                ->orderBy('sort_order')
                ->get(['id', 'code', 'name']),
        ];

        return response()->json([
            'success' => true,
            'data' => $stats,
        ]);
    }

    /**
     * Shared placement logic with anti-duplicate constraints per academic year.
     */
    private function placeStudentInClassroom(Classroom $classroom, User $student, ?int $studentNumber = null): array
    {
        $alreadyInClass = ClassroomStudent::where('classroom_id', $classroom->id)
            ->where('student_id', $student->id)
            ->where('academic_year_id', $classroom->academic_year_id)
            ->exists();

        if ($alreadyInClass) {
            return [
                'success' => false,
                'message' => 'Siswa sudah terdaftar di kelas ini',
            ];
        }

        $alreadyInOtherClass = ClassroomStudent::where('student_id', $student->id)
            ->where('academic_year_id', $classroom->academic_year_id)
            ->where('classroom_id', '!=', $classroom->id)
            ->exists();

        if ($alreadyInOtherClass) {
            return [
                'success' => false,
                'message' => 'Siswa sudah terdaftar di kelas lain pada tahun ajaran yang sama',
            ];
        }

        $nextStudentNumber = $studentNumber;
        if (! $nextStudentNumber) {
            $currentMax = ClassroomStudent::where('classroom_id', $classroom->id)
                ->where('academic_year_id', $classroom->academic_year_id)
                ->max('student_number');

            $nextStudentNumber = ((int) $currentMax) + 1;
            if ($nextStudentNumber <= 0) {
                $nextStudentNumber = 1;
            }
        }

        ClassroomStudent::create([
            'id' => (string) Str::uuid(),
            'classroom_id' => $classroom->id,
            'student_id' => $student->id,
            'academic_year_id' => $classroom->academic_year_id,
            'student_number' => $nextStudentNumber,
            'status' => 'active',
        ]);

        if ($student->studentProfile) {
            $student->studentProfile->update([
                'classroom_id' => $classroom->id,
                'department_id' => $classroom->department_id,
            ]);
        }

        return [
            'success' => true,
            'message' => 'ok',
        ];
    }

    /**
     * Build promotion plan from source year to target year by department + class name + next grade level.
     */
    private function buildPromotionPlan(string $sourceYearId, string $targetYearId): array
    {
        $sourceYear = AcademicYear::findOrFail($sourceYearId);
        $targetYear = AcademicYear::findOrFail($targetYearId);

        $maxGradeLevel = (int) GradeLevel::active()->max('level');

        $sourceClassrooms = Classroom::with(['gradeLevel:id,name,level', 'department:id,code,name'])
            ->where('academic_year_id', $sourceYearId)
            ->where('is_active', true)
            ->get();

        $targetClassrooms = Classroom::with(['gradeLevel:id,name,level', 'department:id,code,name'])
            ->where('academic_year_id', $targetYearId)
            ->where('is_active', true)
            ->get();

        $targetMap = [];
        foreach ($targetClassrooms as $target) {
            $key = implode('|', [
                $target->department_id,
                $target->gradeLevel?->level,
                strtolower((string) $target->name),
            ]);
            $targetMap[$key] = $target;
        }

        $classSummaries = [];
        $totalActiveStudents = 0;
        $totalPromotable = 0;
        $totalGraduates = 0;
        $totalUnmapped = 0;
        $totalDuplicateInTarget = 0;

        foreach ($sourceClassrooms as $sourceClassroom) {
            $students = ClassroomStudent::where('classroom_id', $sourceClassroom->id)
                ->where('academic_year_id', $sourceYearId)
                ->where('status', 'active')
                ->get();

            $studentCount = $students->count();
            $totalActiveStudents += $studentCount;

            $currentLevel = (int) ($sourceClassroom->gradeLevel?->level ?? 0);
            if ($currentLevel <= 0) {
                $classSummaries[] = [
                    'source_classroom_id' => $sourceClassroom->id,
                    'source_classroom_name' => $sourceClassroom->full_name,
                    'student_count' => $studentCount,
                    'action' => 'unmapped',
                    'target_classroom_id' => null,
                    'target_classroom_name' => null,
                    'promotable_count' => 0,
                    'duplicate_in_target_count' => 0,
                    'unmapped_count' => $studentCount,
                ];
                $totalUnmapped += $studentCount;

                continue;
            }

            if ($currentLevel >= $maxGradeLevel) {
                $classSummaries[] = [
                    'source_classroom_id' => $sourceClassroom->id,
                    'source_classroom_name' => $sourceClassroom->full_name,
                    'student_count' => $studentCount,
                    'action' => 'graduate',
                    'target_classroom_id' => null,
                    'target_classroom_name' => null,
                    'promotable_count' => 0,
                    'duplicate_in_target_count' => 0,
                    'unmapped_count' => 0,
                ];
                $totalGraduates += $studentCount;

                continue;
            }

            $nextLevel = $currentLevel + 1;
            $targetKey = implode('|', [
                $sourceClassroom->department_id,
                $nextLevel,
                strtolower((string) $sourceClassroom->name),
            ]);

            $targetClassroom = $targetMap[$targetKey] ?? null;

            if (! $targetClassroom) {
                $classSummaries[] = [
                    'source_classroom_id' => $sourceClassroom->id,
                    'source_classroom_name' => $sourceClassroom->full_name,
                    'student_count' => $studentCount,
                    'action' => 'unmapped',
                    'target_classroom_id' => null,
                    'target_classroom_name' => null,
                    'promotable_count' => 0,
                    'duplicate_in_target_count' => 0,
                    'unmapped_count' => $studentCount,
                ];
                $totalUnmapped += $studentCount;

                continue;
            }

            $duplicateInTarget = 0;
            foreach ($students as $student) {
                $exists = ClassroomStudent::where('student_id', $student->student_id)
                    ->where('academic_year_id', $targetYearId)
                    ->exists();

                if ($exists) {
                    $duplicateInTarget++;
                }
            }

            $promotable = max(0, $studentCount - $duplicateInTarget);
            $totalPromotable += $promotable;
            $totalDuplicateInTarget += $duplicateInTarget;

            $classSummaries[] = [
                'source_classroom_id' => $sourceClassroom->id,
                'source_classroom_name' => $sourceClassroom->full_name,
                'student_count' => $studentCount,
                'action' => 'promote',
                'target_classroom_id' => $targetClassroom->id,
                'target_classroom_name' => $targetClassroom->full_name,
                'promotable_count' => $promotable,
                'duplicate_in_target_count' => $duplicateInTarget,
                'unmapped_count' => 0,
            ];
        }

        return [
            'source_year' => [
                'id' => $sourceYear->id,
                'name' => $sourceYear->name,
            ],
            'target_year' => [
                'id' => $targetYear->id,
                'name' => $targetYear->name,
            ],
            'totals' => [
                'active_students' => $totalActiveStudents,
                'promotable_students' => $totalPromotable,
                'graduate_students' => $totalGraduates,
                'unmapped_students' => $totalUnmapped,
                'duplicate_in_target_students' => $totalDuplicateInTarget,
            ],
            'class_summaries' => $classSummaries,
        ];
    }

    /** Store card labels as CODE + rombel while full_name keeps the grade. */
    private function normalizeClassroomName(Department $department, GradeLevel $gradeLevel, string $input): string
    {
        $value = strtoupper(trim((string) preg_replace('/\s+/', ' ', $input)));
        $value = (string) preg_replace('/^'.preg_quote(strtoupper($gradeLevel->name), '/').'\s+/i', '', $value);
        $value = (string) preg_replace('/^'.preg_quote(strtoupper($department->code), '/').'\s+/i', '', $value);
        $suffix = trim($value);

        if ($suffix === '' || ! preg_match('/^[A-Z0-9-]+$/', $suffix)) {
            abort(422, 'Nama kelas harus berupa nomor/rombel, misalnya 1, 2, 3, atau I.');
        }

        return strtoupper($department->code).' '.$suffix;
    }
}
