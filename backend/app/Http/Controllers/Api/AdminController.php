<?php

namespace App\Http\Controllers\Api;

use App\Models\AcademicYear;
use App\Models\Classroom;
use App\Models\ClassroomStudent;
use App\Models\Department;
use App\Models\GradeLevel;
use App\Models\StudentProfile;
use App\Models\TeacherProfile;
use App\Models\User;
use App\Services\StudentSpreadsheetImportService;
use App\Services\TeacherSpreadsheetImportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Csv;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AdminController extends BaseController
{
    /**
     * Get dashboard statistics
     *
     * Counter definitions (all values are point-in-time aggregates):
     * - totalUsers      : total of guru + siswa only (excludes admin/auditor service accounts)
     * - totalStudents   : active student-role users
     * - totalTeachers   : active teacher-role users
     * - totalCourses    : all course rows regardless of status (counted by id)
     * - publishedCourses: courses with status='published' (the count users expect)
     * - activeEnrollments : rows in enrollments with status='active'
     * - aiRequestsToday : ai_usage_logs created_at dated today (Asia/Jakarta window)
     * - securityAlerts  : ai_blocked_attempts that are not yet reviewed
     * - recentLogins    : successful login events (security_events, event_type='login_success') dated today
     */
    public function dashboardStats(): JsonResponse
    {
        try {
            $nowInAppTz = now(); // Carbon already uses app.timezone = Asia/Jakarta
            $todayInAppTz = $nowInAppTz->toDateString();
            $yesterdayInAppTz = $nowInAppTz->copy()->subDay()->toDateString();

            $totalStudents = User::role('student')->count();
            $totalTeachers = User::role('teacher')->count();
            $archivedStudents = DB::table('users')
                ->join('model_has_roles', 'users.id', '=', 'model_has_roles.model_id')
                ->join('roles', 'roles.id', '=', 'model_has_roles.role_id')
                ->where('roles.name', 'student')
                ->whereNotNull('users.deleted_at')
                ->count();
            $totalUsers = $totalStudents + $totalTeachers;

            $totalCourses = DB::table('courses')->count();
            $publishedCourses = DB::table('courses')
                ->where('status', 'published')
                ->count();
            $draftCourses = DB::table('courses')
                ->where('status', 'draft')
                ->count();
            $archivedCourses = DB::table('courses')
                ->where('status', 'archived')
                ->count();
            $activeEnrollments = DB::table('enrollments')
                ->where('status', 'active')
                ->count();

            // AI requests today - windowed in Asia/Jakarta and translated to UTC
            // because all written timestamps are stored against DB session timezone (UTC).
            $aiRequestsToday = 0;
            if (DB::getSchemaBuilder()->hasTable('ai_usage_logs')) {
                $startUtc = \Carbon\Carbon::createFromFormat(
                    'Y-m-d H:i:s',
                    $todayInAppTz.' 00:00:00',
                    'Asia/Jakarta',
                )->setTimezone('UTC');
                $endUtc = \Carbon\Carbon::createFromFormat(
                    'Y-m-d H:i:s',
                    $yesterdayInAppTz.' 00:00:00',
                    'Asia/Jakarta',
                )->setTimezone('UTC');
                $aiRequestsToday = DB::table('ai_usage_logs')
                    ->where('created_at', '>=', $startUtc)
                    ->where('created_at', '<', $endUtc)
                    ->count();
            }

            // Security alerts - unreviewed AI blocks
            $securityAlerts = 0;
            if (DB::getSchemaBuilder()->hasTable('ai_blocked_attempts')) {
                $securityAlerts = DB::table('ai_blocked_attempts')
                    ->where('reviewed', false)
                    ->count();
            }

            // Recent logins - successful login events in security_events for today (Asia/Jakarta)
            $recentLogins = 0;
            if (DB::getSchemaBuilder()->hasTable('security_events')) {
                $startUtc = \Carbon\Carbon::createFromFormat(
                    'Y-m-d H:i:s',
                    $todayInAppTz.' 00:00:00',
                    'Asia/Jakarta',
                )->setTimezone('UTC');
                $endUtc = \Carbon\Carbon::createFromFormat(
                    'Y-m-d H:i:s',
                    $yesterdayInAppTz.' 00:00:00',
                    'Asia/Jakarta',
                )->setTimezone('UTC');
                $recentLogins = DB::table('security_events')
                    ->where('event_type', 'login_success')
                    ->where('created_at', '>=', $startUtc)
                    ->where('created_at', '<', $endUtc)
                    ->count();
            }

            return $this->sendResponse([
                'totalUsers' => $totalUsers,
                'totalStudents' => $totalStudents,
                'totalTeachers' => $totalTeachers,
                'archivedStudents' => $archivedStudents,
                'totalCourses' => $totalCourses,
                'publishedCourses' => $publishedCourses,
                'draftCourses' => $draftCourses,
                'archivedCourses' => $archivedCourses,
                'activeEnrollments' => $activeEnrollments,
                'aiRequestsToday' => $aiRequestsToday,
                'securityAlerts' => $securityAlerts,
                'recentLogins' => $recentLogins,
                'serverNow' => $this->wib(now()->toDateTimeString()),
            ]);
        } catch (\Exception $e) {
            // Return safe defaults if any error occurs
            return $this->sendResponse([
                'totalUsers' => 0,
                'totalStudents' => 0,
                'totalTeachers' => 0,
                'archivedStudents' => 0,
                'totalCourses' => 0,
                'publishedCourses' => 0,
                'draftCourses' => 0,
                'archivedCourses' => 0,
                'activeEnrollments' => 0,
                'aiRequestsToday' => 0,
                'securityAlerts' => 0,
                'recentLogins' => 0,
                'serverNow' => $this->wib(now()->toDateTimeString()),
            ]);
        }
    }

    /**
     * Get all users
     */
    public function users(Request $request): JsonResponse
    {
        $query = User::with([
            'roles',
            'studentProfile.department:id,code,name',
            'studentProfile.classroom:id,name,full_name,grade_level_id,department_id',
            'studentProfile.classroom.gradeLevel:id,name,level',
            'classrooms:id,name',
            'teacherProfile:id,user_id,expertise,is_active',
        ]);

        if ($request->has('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        if ($request->has('role') && $request->role !== 'all') {
            $query->role($request->role);
        }

        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        // Multi-select filters (kelas/tingkat/konsentrasi keahlian), scoped
        // through the student profile / classroom relation. Any of these can
        // combine with the others (AND across categories).
        if ($request->filled('classroom_ids')) {
            $classroomIds = (array) $request->input('classroom_ids');
            $query->whereHas('studentProfile', function ($q) use ($classroomIds) {
                $q->whereIn('classroom_id', $classroomIds);
            });
        }

        if ($request->filled('department_ids')) {
            $departmentIds = (array) $request->input('department_ids');
            $query->whereHas('studentProfile', function ($q) use ($departmentIds) {
                $q->whereIn('department_id', $departmentIds);
            });
        }

        if ($request->filled('grade_level_ids')) {
            $gradeLevelIds = (array) $request->input('grade_level_ids');
            $query->whereHas('studentProfile.classroom', function ($q) use ($gradeLevelIds) {
                $q->whereIn('grade_level_id', $gradeLevelIds);
            });
        }

        $query->orderBy('created_at', 'desc');

        $mapUser = function ($user) {
            return [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'roles' => $user->getRoleNames(),
                'status' => $user->status,
                'created_at' => $user->created_at,
                'last_login_at' => $user->last_login_at,
                'student_profile' => $user->studentProfile ? [
                    'nis' => $user->studentProfile->nis,
                    'status' => $user->studentProfile->status,
                    'department_code' => $user->studentProfile->department?->code,
                    'department_name' => $user->studentProfile->department?->name,
                    'classroom_id' => $user->studentProfile->classroom_id,
                    'classroom_name' => $user->studentProfile->classroom?->name,
                    'classroom_full_name' => $user->studentProfile->classroom?->full_name,
                    'grade_level_name' => $user->studentProfile->classroom?->gradeLevel?->name,
                    'student_number' => $user->classrooms
                        ->firstWhere('id', $user->studentProfile->classroom_id)?->pivot?->student_number,
                ] : null,
                'teacher_profile' => $user->teacherProfile ? [
                    'subjects' => $user->teacherProfile->expertise ?? [],
                    'is_active' => $user->teacherProfile->is_active,
                ] : null,
            ];
        };

        if ($request->filled('per_page')) {
            $perPage = min(max((int) $request->get('per_page', 20), 1), 100);
            $users = $query->paginate($perPage);
            $users->getCollection()->transform($mapUser);

            return $this->sendPaginatedResponse($users);
        }

        $data = $query->get()->map($mapUser);

        return $this->sendResponse($data);
    }

    /**
     * Get single user
     */
    public function showUser(string $id): JsonResponse
    {
        $user = User::with('roles', 'permissions')->find($id);

        if (! $user) {
            return $this->sendError('User not found', [], 404);
        }

        return $this->sendResponse([
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'avatar' => $user->avatar,
            'roles' => $user->getRoleNames(),
            'permissions' => $user->getAllPermissions()->pluck('name'),
            'status' => $user->status,
            'email_verified_at' => $user->email_verified_at,
            'created_at' => $user->created_at,
            'last_login_at' => $user->last_login_at,
        ]);
    }

    /**
     * Create new user
     */
    public function storeUser(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:users,email',
            'password' => 'nullable|string|min:8',
            'role' => 'required|in:admin,teacher,student,auditor',
        ]);

        $initialPassword = ($validated['password'] ?? null) ?: $this->generateInitialPassword(
            $validated['name'],
            $validated['role'],
        );

        $user = User::create([
            'id' => Str::uuid(),
            'name' => $validated['name'],
            'email' => strtolower($validated['email']),
            'password' => Hash::make($initialPassword),
            'status' => 'active',
            'email_verified_at' => now(),
            'password_changed_at' => null,
        ]);

        $user->assignRole($validated['role']);

        return $this->sendResponse([
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'roles' => $user->getRoleNames(),
            'initial_password' => $initialPassword,
            'credentials_notice' => 'Password awal hanya ditampilkan satu kali.',
        ], 'User created successfully', 201);
    }

    /**
     * Update user
     */
    public function updateUser(Request $request, string $id): JsonResponse
    {
        $user = User::find($id);

        if (! $user) {
            return $this->sendError('User not found', [], 404);
        }

        $request->validate([
            'name' => 'sometimes|string|max:255',
            'email' => 'sometimes|email|unique:users,email,'.$id,
            'role' => 'sometimes|in:admin,teacher,student,auditor',
        ]);

        $user->update($request->only(['name', 'email']));

        if ($request->has('role')) {
            $user->syncRoles([$request->role]);
        }

        return $this->sendResponse([
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'roles' => $user->getRoleNames(),
        ], 'User updated successfully');
    }

    /**
     * Update user status
     */
    public function updateUserStatus(Request $request, string $id): JsonResponse
    {
        $user = User::find($id);

        if (! $user) {
            return $this->sendError('User not found', [], 404);
        }

        $request->validate([
            'status' => 'required|in:active,inactive,banned',
        ]);

        $user->update(['status' => $request->status]);

        return $this->sendResponse([
            'id' => $user->id,
            'status' => $user->status,
        ], 'User status updated successfully');
    }

    /**
     * Reset a user's password to a new admin-issued one-time value. Mirrors
     * the auditor's terminateSession pattern: bumping tokens_invalidated_at
     * rejects any JWT already issued to this user (see Authenticate
     * middleware), so the reset actually forces re-authentication instead
     * of just changing a value nobody is using yet. password_changed_at is
     * cleared so the user gets the same "you're on a temporary password"
     * nudge as a freshly created account.
     */
    public function resetUserPassword(string $id): JsonResponse
    {
        $user = User::find($id);

        if (! $user) {
            return $this->sendError('User not found', [], 404);
        }

        if ($user->id === auth()->id()) {
            return $this->sendError('Gunakan menu ganti password akun sendiri, bukan reset admin', [], 403);
        }

        $newPassword = $this->generateInitialPassword($user->name, $user->getRoleNames()->first() ?? 'User');

        $user->forceFill([
            'password' => Hash::make($newPassword),
            'password_changed_at' => null,
            'tokens_invalidated_at' => now(),
        ])->save();

        return $this->sendResponse([
            'user_id' => $user->id,
            'email' => $user->email,
            'new_password' => $newPassword,
            'credentials_notice' => 'Password baru hanya ditampilkan satu kali. Sesi aktif pengguna otomatis berakhir.',
        ], 'Password pengguna berhasil direset');
    }

    /**
     * Bulk update user status
     */
    public function bulkUpdateUserStatus(Request $request): JsonResponse
    {
        $request->validate([
            'user_ids' => 'required|array|min:1',
            'user_ids.*' => 'required|string',
            'status' => 'required|in:active,inactive,banned',
        ]);

        $requestedIds = collect($request->user_ids)
            ->filter(fn ($id) => is_string($id) && trim($id) !== '')
            ->unique()
            ->values();

        $users = User::whereIn('id', $requestedIds)->get();
        $currentUserId = (string) auth()->id();

        $updatedCount = 0;
        $skippedSelfCount = 0;

        foreach ($users as $user) {
            if ((string) $user->id === $currentUserId) {
                $skippedSelfCount++;

                continue;
            }

            $user->update(['status' => $request->status]);
            $updatedCount++;
        }

        $notFoundCount = max(0, $requestedIds->count() - $users->count());

        return $this->sendResponse([
            'requested_count' => $requestedIds->count(),
            'updated_count' => $updatedCount,
            'skipped_self_count' => $skippedSelfCount,
            'not_found_count' => $notFoundCount,
            'status' => $request->status,
        ], 'Bulk user status updated successfully');
    }

    /**
     * Delete user
     */
    public function deleteUser(string $id): JsonResponse
    {
        $user = User::find($id);

        if (! $user) {
            return $this->sendError('User not found', [], 404);
        }

        // Don't allow deleting yourself
        if ($user->id === auth()->id()) {
            return $this->sendError('Cannot delete your own account', [], 403);
        }

        $user->delete();

        return $this->sendResponse(null, 'User deleted successfully');
    }

    /**
     * Bulk delete users
     */
    public function bulkDeleteUsers(Request $request): JsonResponse
    {
        $request->validate([
            'user_ids' => 'required|array|min:1',
            'user_ids.*' => 'required|string',
        ]);

        $requestedIds = collect($request->user_ids)
            ->filter(fn ($id) => is_string($id) && trim($id) !== '')
            ->unique()
            ->values();

        $users = User::whereIn('id', $requestedIds)->get();
        $currentUserId = (string) auth()->id();

        $deletedCount = 0;
        $skippedSelfCount = 0;

        foreach ($users as $user) {
            if ((string) $user->id === $currentUserId) {
                $skippedSelfCount++;

                continue;
            }

            $user->delete();
            $deletedCount++;
        }

        $notFoundCount = max(0, $requestedIds->count() - $users->count());

        return $this->sendResponse([
            'requested_count' => $requestedIds->count(),
            'deleted_count' => $deletedCount,
            'skipped_self_count' => $skippedSelfCount,
            'not_found_count' => $notFoundCount,
        ], 'Bulk user deletion completed');
    }

    /** Import students from normalized or school-native Excel/CSV files. */
    public function importStudents(Request $request): JsonResponse
    {
        $request->validate([
            'file' => 'required|file|mimes:csv,txt,xlsx,xls|max:5120',
        ]);

        $file = $request->file('file');
        if (! $file) {
            return $this->sendError('File impor tidak ditemukan', [], 422);
        }

        $parsed = app(StudentSpreadsheetImportService::class)->parse($file);
        $result = $this->processStudentImportRows($parsed['rows'], true);
        $result['detected'] = $parsed['meta'];

        return $this->sendResponse($result, 'Student import completed');
    }

    /** Preview mapping and database conflicts without writing student data. */
    public function previewStudentImport(Request $request): JsonResponse
    {
        $request->validate([
            'file' => 'required|file|mimes:csv,txt,xlsx,xls|max:5120',
        ]);

        $file = $request->file('file');
        if (! $file) {
            return $this->sendError('File impor tidak ditemukan', [], 422);
        }

        $parsed = app(StudentSpreadsheetImportService::class)->parse($file);
        $result = $this->processStudentImportRows($parsed['rows'], false);
        $result['detected'] = $parsed['meta'];

        return $this->sendResponse($result, 'Student import preview completed');
    }

    /** Download an Excel-first template, with a semicolon CSV alternative. */
    public function downloadStudentImportTemplate(Request $request): StreamedResponse
    {
        $format = strtolower((string) $request->query('format', 'xlsx'));
        abort_unless(in_array($format, ['xlsx', 'csv'], true), 404);

        $spreadsheet = new Spreadsheet;
        $spreadsheet->getProperties()
            ->setCreator('Gurita LMS')
            ->setTitle('Template Import Siswa');
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Data Siswa');
        $sheet->fromArray([
            ['no_absen', 'nis', 'nama', 'tingkat', 'kelas', 'konsentrasi_keahlian', 'email'],
            [1, '12345', 'Budi Santoso', 'X', 'TKJT 1', 'TKJT', ''],
        ]);
        $sheet->freezePane('A2');
        $sheet->setAutoFilter('A1:G2');
        $sheet->getStyle('A1:G1')->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '2563EB']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER],
        ]);
        foreach (['A' => 12, 'B' => 16, 'C' => 28, 'D' => 12, 'E' => 18, 'F' => 26, 'G' => 32] as $column => $width) {
            $sheet->getColumnDimension($column)->setWidth($width);
        }

        $guide = $spreadsheet->createSheet();
        $guide->setTitle('Petunjuk');
        $guide->fromArray([
            ['PETUNJUK IMPORT SISWA'],
            ['1. Gunakan satu baris untuk satu siswa.'],
            ['2. Email boleh kosong; sistem membuat email dari NIS.'],
            ['3. Kelas boleh ditulis "XI TKJT 1" atau "TKJT 1".'],
            ['4. Konsentrasi boleh berupa kode (TKJT) atau nama lengkap.'],
            ['5. Sistem menampilkan preview dan konflik sebelum data disimpan.'],
        ]);
        $guide->getStyle('A1')->getFont()->setBold(true)->setSize(14);
        $guide->getColumnDimension('A')->setWidth(82);

        if ($format === 'csv') {
            $filename = 'template-import-siswa.csv';
            $writer = new Csv($spreadsheet);
            $writer->setDelimiter(';');
            $writer->setEnclosure('"');
            $writer->setUseBOM(true);
            $writer->setSheetIndex(0);
            $contentType = 'text/csv; charset=UTF-8';
        } else {
            $filename = 'template-import-siswa.xlsx';
            $writer = new Xlsx($spreadsheet);
            $contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        }

        return response()->streamDownload(function () use ($writer, $spreadsheet) {
            $writer->save('php://output');
            $spreadsheet->disconnectWorksheets();
        }, $filename, ['Content-Type' => $contentType]);
    }

    public function storeStudent(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255', 'unique:users,email'],
            'nis' => ['required', 'string', 'max:20', 'unique:student_profiles,nis'],
            'classroom_id' => ['required', 'uuid', 'exists:classrooms,id'],
            'student_number' => ['required', 'integer', 'min:1', 'max:99'],
        ]);

        $classroom = Classroom::active()->with('academicYear')->findOrFail($validated['classroom_id']);
        $this->assertStudentNumberAvailable($classroom, (int) $validated['student_number']);

        $email = strtolower(($validated['email'] ?? null) ?: $validated['nis'].'@'.config('lms.accounts.student_email_domain'));
        if (User::withTrashed()->where('email', $email)->exists()) {
            return $this->sendError('Email sudah terdaftar atau pernah diarsipkan', [], 422);
        }

        $initialPassword = $this->generateInitialPassword($validated['name'], $classroom->name);
        $student = DB::transaction(function () use ($validated, $classroom, $email, $initialPassword) {
            $student = User::create([
                'name' => $validated['name'],
                'email' => $email,
                'password' => Hash::make($initialPassword),
                'status' => 'active',
                'email_verified_at' => now(),
                'password_changed_at' => null,
            ]);
            $student->assignRole('student');

            StudentProfile::create([
                'user_id' => $student->id,
                'nis' => $validated['nis'],
                'department_id' => $classroom->department_id,
                'classroom_id' => $classroom->id,
                'entry_year' => (int) $classroom->academicYear->start_date->format('Y'),
                'status' => 'active',
            ]);
            ClassroomStudent::create([
                'classroom_id' => $classroom->id,
                'student_id' => $student->id,
                'academic_year_id' => $classroom->academic_year_id,
                'student_number' => (int) $validated['student_number'],
                'status' => 'active',
            ]);

            return $student;
        });

        return $this->sendResponse([
            'student_id' => $student->id,
            'email' => $student->email,
            'initial_password' => $initialPassword,
            'credentials_notice' => 'Password awal hanya ditampilkan satu kali.',
        ], 'Siswa berhasil dibuat', 201);
    }

    public function updateStudent(Request $request, string $id): JsonResponse
    {
        $student = User::role('student')->with('studentProfile')->findOrFail($id);
        $profile = $student->studentProfile;
        if (! $profile) {
            return $this->sendError('Profil siswa tidak ditemukan', [], 404);
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'email' => ['sometimes', 'required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($student->id)],
            'nis' => ['sometimes', 'required', 'string', 'max:20', Rule::unique('student_profiles', 'nis')->ignore($profile->id)],
            'classroom_id' => ['sometimes', 'required', 'uuid', 'exists:classrooms,id'],
            'student_number' => ['sometimes', 'required', 'integer', 'min:1', 'max:99'],
            'status' => ['sometimes', 'required', Rule::in(['active', 'inactive', 'banned'])],
        ]);

        $targetClassroom = isset($validated['classroom_id'])
            ? Classroom::active()->findOrFail($validated['classroom_id'])
            : Classroom::findOrFail($profile->classroom_id);
        $membership = ClassroomStudent::where('student_id', $student->id)
            ->where('classroom_id', $targetClassroom->id)
            ->where('academic_year_id', $targetClassroom->academic_year_id)
            ->first();
        $studentNumber = (int) ($validated['student_number'] ?? $membership?->student_number ?? 0);
        if ($studentNumber <= 0) {
            return $this->sendError('Nomor absen wajib diisi', [], 422);
        }
        $this->assertStudentNumberAvailable($targetClassroom, $studentNumber, $student->id);

        DB::transaction(function () use ($student, $profile, $validated, $targetClassroom, $studentNumber) {
            $student->update(collect($validated)->only(['name', 'email', 'status'])->all());

            if ($profile->classroom_id !== $targetClassroom->id) {
                ClassroomStudent::where('student_id', $student->id)
                    ->where('academic_year_id', $targetClassroom->academic_year_id)
                    ->where('status', 'active')
                    ->update(['status' => 'moved']);
            }

            ClassroomStudent::updateOrCreate(
                [
                    'classroom_id' => $targetClassroom->id,
                    'student_id' => $student->id,
                    'academic_year_id' => $targetClassroom->academic_year_id,
                ],
                ['student_number' => $studentNumber, 'status' => 'active'],
            );
            $profile->update([
                'nis' => $validated['nis'] ?? $profile->nis,
                'department_id' => $targetClassroom->department_id,
                'classroom_id' => $targetClassroom->id,
            ]);
        });

        return $this->sendResponse(null, 'Data siswa berhasil diperbarui');
    }

    public function graduateStudent(string $id): JsonResponse
    {
        $student = User::role('student')->with('studentProfile')->findOrFail($id);
        DB::transaction(function () use ($student) {
            $student->studentProfile?->update(['status' => 'graduated']);
            ClassroomStudent::where('student_id', $student->id)
                ->where('status', 'active')
                ->update(['status' => 'graduated']);
            $student->update(['status' => 'inactive']);
        });

        return $this->sendResponse(null, 'Siswa ditandai lulus dan akun dinonaktifkan');
    }

    public function deleteStudent(string $id): JsonResponse
    {
        $student = User::role('student')->with('studentProfile')->findOrFail($id);
        DB::transaction(function () use ($student) {
            $student->studentProfile?->update(['status' => 'transferred']);
            ClassroomStudent::where('student_id', $student->id)
                ->where('status', 'active')
                ->update(['status' => 'moved']);
            $student->update(['status' => 'inactive']);
            $student->delete();
        });

        return $this->sendResponse(null, 'Siswa diarsipkan tanpa menghapus histori belajar');
    }

    /**
     * Teacher directory uses the existing profile expertise JSON as a temporary
     * subject list until the curriculum catalog is introduced.
     */
    public function teachers(): JsonResponse
    {
        $teachers = User::role('teacher')
            ->with('teacherProfile:id,user_id,expertise,is_active')
            ->orderBy('name')
            ->get()
            ->map(fn (User $teacher) => [
                'id' => $teacher->id,
                'name' => $teacher->name,
                'email' => $teacher->email,
                'status' => $teacher->status,
                'subjects' => $teacher->teacherProfile?->expertise ?? [],
            ]);

        return $this->sendResponse($teachers);
    }

    public function storeTeacher(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|max:255|unique:users,email',
            'subjects' => 'required|array|min:1',
            'subjects.*' => 'required|string|max:100',
        ]);
        $subjects = collect($validated['subjects'])->map(fn ($value) => trim($value))->filter()->unique()->values()->all();
        $initialPassword = $this->generateInitialPassword($validated['name'], $subjects[0]);

        $teacher = DB::transaction(function () use ($validated, $subjects, $initialPassword) {
            $teacher = User::create([
                'id' => (string) Str::uuid(),
                'name' => $validated['name'],
                'email' => strtolower($validated['email']),
                'password' => Hash::make($initialPassword),
                'status' => 'active',
                'email_verified_at' => now(),
                'password_changed_at' => null,
            ]);
            $teacher->assignRole('teacher');
            TeacherProfile::create([
                'id' => (string) Str::uuid(),
                'user_id' => $teacher->id,
                'expertise' => $subjects,
                'is_active' => true,
            ]);

            return $teacher;
        });

        return $this->sendResponse([
            'teacher' => [
                'id' => $teacher->id,
                'name' => $teacher->name,
                'email' => $teacher->email,
                'subjects' => $subjects,
            ],
            'initial_password' => $initialPassword,
            'credentials_notice' => 'Password awal hanya ditampilkan satu kali.',
        ], 'Guru berhasil dibuat', 201);
    }

    public function updateTeacher(Request $request, string $id): JsonResponse
    {
        $teacher = User::role('teacher')->findOrFail($id);
        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'email' => 'sometimes|required|email|max:255|unique:users,email,'.$id,
            'subjects' => 'sometimes|required|array|min:1',
            'subjects.*' => 'required|string|max:100',
            'status' => 'sometimes|required|in:active,inactive',
        ]);

        DB::transaction(function () use ($teacher, $validated) {
            $teacher->update(collect($validated)->only(['name', 'email', 'status'])->all());
            if (array_key_exists('subjects', $validated)) {
                $subjects = collect($validated['subjects'])->map(fn ($value) => trim($value))->filter()->unique()->values()->all();
                TeacherProfile::updateOrCreate(
                    ['user_id' => $teacher->id],
                    ['expertise' => $subjects, 'is_active' => ($validated['status'] ?? $teacher->status) === 'active'],
                );
            }
        });

        return $this->sendResponse(null, 'Data guru berhasil diperbarui');
    }

    public function deleteTeacher(string $id): JsonResponse
    {
        $teacher = User::role('teacher')->with('teacherProfile')->findOrFail($id);
        DB::transaction(function () use ($teacher) {
            $teacher->teacherProfile?->update(['is_active' => false]);
            $teacher->update(['status' => 'inactive']);
            $teacher->delete();
        });

        return $this->sendResponse(null, 'Guru diarsipkan tanpa menghapus kursus dan histori nilai');
    }

    public function importTeachers(Request $request): JsonResponse
    {
        $request->validate([
            'file' => 'required|file|mimes:csv,txt,xlsx,xls|max:5120',
        ]);

        $file = $request->file('file');
        if (! $file) {
            return $this->sendError('File impor tidak ditemukan', [], 422);
        }

        $parsed = app(TeacherSpreadsheetImportService::class)->parse($file);
        $result = $this->processTeacherImportRows($parsed['rows'], true);
        $result['detected'] = $parsed['meta'];

        return $this->sendResponse($result, 'Teacher import completed');
    }

    /** Preview mapping and database conflicts without writing teacher data. */
    public function previewTeacherImport(Request $request): JsonResponse
    {
        $request->validate([
            'file' => 'required|file|mimes:csv,txt,xlsx,xls|max:5120',
        ]);

        $file = $request->file('file');
        if (! $file) {
            return $this->sendError('File impor tidak ditemukan', [], 422);
        }

        $parsed = app(TeacherSpreadsheetImportService::class)->parse($file);
        $result = $this->processTeacherImportRows($parsed['rows'], false);
        $result['detected'] = $parsed['meta'];

        return $this->sendResponse($result, 'Teacher import preview completed');
    }

    public function downloadTeacherImportTemplate(Request $request): StreamedResponse
    {
        $format = strtolower((string) $request->query('format', 'xlsx'));
        abort_unless(in_array($format, ['xlsx', 'csv'], true), 404);

        $spreadsheet = new Spreadsheet;
        $spreadsheet->getProperties()
            ->setCreator('Gurita LMS')
            ->setTitle('Template Import Guru');
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Data Guru');
        $sheet->fromArray([
            ['nama', 'email', 'mata_pelajaran', 'konsentrasi_keahlian'],
            ['Budi Santoso, S.Pd', 'budi.santoso@smkn1sragen.sch.id', 'Matematika, Fisika', 'TKJT'],
        ]);
        $sheet->freezePane('A2');
        $sheet->setAutoFilter('A1:D2');
        $sheet->getStyle('A1:D1')->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '2563EB']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER],
        ]);
        foreach (['A' => 28, 'B' => 32, 'C' => 30, 'D' => 26] as $column => $width) {
            $sheet->getColumnDimension($column)->setWidth($width);
        }

        $guide = $spreadsheet->createSheet();
        $guide->setTitle('Petunjuk');
        $guide->fromArray([
            ['PETUNJUK IMPORT GURU'],
            ['1. Gunakan satu baris untuk satu guru.'],
            ['2. Mata pelajaran boleh lebih dari satu, pisahkan dengan koma.'],
            ['3. Konsentrasi keahlian bersifat opsional, boleh berupa kode (TKJT) atau nama lengkap.'],
            ['4. Sistem menampilkan preview dan konflik sebelum data disimpan.'],
        ]);
        $guide->getStyle('A1')->getFont()->setBold(true)->setSize(14);
        $guide->getColumnDimension('A')->setWidth(82);

        if ($format === 'csv') {
            $filename = 'template-import-guru.csv';
            $writer = new Csv($spreadsheet);
            $writer->setDelimiter(';');
            $writer->setEnclosure('"');
            $writer->setUseBOM(true);
            $writer->setSheetIndex(0);
            $contentType = 'text/csv; charset=UTF-8';
        } else {
            $filename = 'template-import-guru.xlsx';
            $writer = new Xlsx($spreadsheet);
            $contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        }

        return response()->streamDownload(function () use ($writer, $spreadsheet) {
            $writer->save('php://output');
            $spreadsheet->disconnectWorksheets();
        }, $filename, ['Content-Type' => $contentType]);
    }

    /**
     * @param  array<int, array<string, mixed>>  $rows
     * @return array<string, mixed>
     */
    private function processTeacherImportRows(array $rows, bool $persist): array
    {
        $departments = Department::active()->get();
        $seenEmails = [];
        $imported = 0;
        $ready = 0;
        $skipped = 0;
        $errors = [];
        $credentials = [];
        $previewRows = [];

        foreach ($rows as $raw) {
            $rowNumber = (int) ($raw['_row'] ?? 0);
            $data = [
                'name' => trim((string) ($raw['name'] ?? '')),
                'email' => strtolower(trim((string) ($raw['email'] ?? ''))),
                'subjects' => trim((string) ($raw['subjects'] ?? '')),
                'department' => trim((string) ($raw['department'] ?? '')),
            ];

            $subjects = collect(preg_split('/[,;]/', $data['subjects']))
                ->map(fn ($value) => trim($value))
                ->filter()
                ->unique()
                ->values()
                ->all();

            $department = $data['department'] !== '' ? $departments->first(function (Department $candidate) use ($data) {
                $needle = strtoupper($data['department']);

                return $needle === strtoupper($candidate->code) || $needle === strtoupper($candidate->name);
            }) : null;

            $validator = Validator::make($data, [
                'name' => 'required|string|max:255',
                'email' => 'required|email|max:255',
            ]);

            $reason = $validator->fails() ? $validator->errors()->first() : null;
            if (! $reason && $subjects === []) {
                $reason = 'Minimal satu mata pelajaran wajib diisi';
            }
            if (! $reason && $data['department'] !== '' && ! $department) {
                $reason = "Konsentrasi {$data['department']} tidak ditemukan";
            }
            if (! $reason && (isset($seenEmails[$data['email']]) || User::where('email', $data['email'])->exists())) {
                $reason = 'Email sudah terdaftar atau berulang di dalam file';
            }

            $preview = [
                'row' => $rowNumber,
                'name' => $data['name'],
                'email' => $data['email'],
                'subjects' => $subjects,
                'department' => $department?->name,
                'status' => $reason ? 'error' : 'ready',
                'reason' => $reason,
            ];

            if ($reason) {
                $skipped++;
                $errors[] = ['row' => $rowNumber, 'email' => $data['email'] ?: null, 'reason' => $reason];
                $previewRows[] = $preview;

                continue;
            }

            $seenEmails[$data['email']] = true;
            $ready++;

            if (! $persist) {
                $previewRows[] = $preview;

                continue;
            }

            $initialPassword = $this->generateInitialPassword($data['name'], $subjects[0] ?? 'Guru');
            DB::transaction(function () use ($data, $subjects, $initialPassword) {
                $teacher = User::create([
                    'id' => (string) Str::uuid(),
                    'name' => $data['name'],
                    'email' => $data['email'],
                    'password' => Hash::make($initialPassword),
                    'status' => 'active',
                    'email_verified_at' => now(),
                    'password_changed_at' => null,
                ]);
                $teacher->assignRole('teacher');
                TeacherProfile::create([
                    'id' => (string) Str::uuid(),
                    'user_id' => $teacher->id,
                    'expertise' => $subjects,
                    'is_active' => true,
                ]);
            });

            $imported++;
            $credentials[] = [
                'row' => $rowNumber,
                'name' => $data['name'],
                'email' => $data['email'],
                'initial_password' => $initialPassword,
            ];
            $preview['status'] = 'imported';
            $previewRows[] = $preview;
        }

        return [
            'imported_count' => $imported,
            'ready_count' => $ready,
            'skipped_count' => $skipped,
            'preview_rows' => $previewRows,
            'error_rows' => $errors,
            'credentials' => $credentials,
            'credentials_notice' => $persist
                ? 'Password awal hanya ditampilkan pada respons ini. Simpan secara aman dan distribusikan secara privat.'
                : null,
        ];
    }

    private function assertStudentNumberAvailable(Classroom $classroom, int $studentNumber, ?string $exceptStudentId = null): void
    {
        $query = ClassroomStudent::where('classroom_id', $classroom->id)
            ->where('academic_year_id', $classroom->academic_year_id)
            ->where('student_number', $studentNumber)
            ->where('status', 'active');
        if ($exceptStudentId) {
            $query->where('student_id', '!=', $exceptStudentId);
        }
        if ($query->exists()) {
            throw ValidationException::withMessages([
                'student_number' => "Nomor absen {$studentNumber} sudah digunakan di {$classroom->full_name}",
            ]);
        }
    }

    /**
     * @param  array<int, array<string, mixed>>  $rows
     * @return array<string, mixed>
     */
    private function processStudentImportRows(array $rows, bool $persist): array
    {
        $activeYear = AcademicYear::where('is_active', true)->first();
        if (! $activeYear) {
            throw ValidationException::withMessages([
                'academic_year' => 'Tahun ajaran aktif belum ditentukan.',
            ]);
        }

        $departments = Department::active()->get();
        $gradeLevels = GradeLevel::active()->get();
        $seenNis = [];
        $seenEmails = [];
        $seenStudentNumbers = [];
        $previewReservations = [];
        $imported = 0;
        $ready = 0;
        $skipped = 0;
        $errors = [];
        $credentials = [];
        $previewRows = [];

        foreach ($rows as $raw) {
            $rowNumber = (int) ($raw['_row'] ?? 0);
            $sheet = (string) ($raw['_sheet'] ?? 'Data');
            $data = [
                'student_number' => trim((string) ($raw['student_number'] ?? '')),
                'nis' => trim((string) ($raw['nis'] ?? '')),
                'name' => trim((string) ($raw['name'] ?? '')),
                'email' => trim((string) ($raw['email'] ?? '')),
                'grade' => strtoupper(trim((string) ($raw['grade'] ?? ''))),
                'classroom' => strtoupper(trim((string) preg_replace('/\s+/', ' ', (string) ($raw['classroom'] ?? '')))),
                'department' => trim((string) ($raw['department'] ?? '')),
            ];

            if (preg_match('/^(XII|XI|X)\s+(.+)$/', $data['classroom'], $matches)) {
                $data['grade'] = $data['grade'] ?: $matches[1];
                $data['classroom'] = trim($matches[2]);
            }

            $department = $departments->first(function (Department $candidate) use ($data) {
                $needle = $this->normalizeImportLookup($data['department']);

                return $needle !== '' && (
                    $needle === $this->normalizeImportLookup($candidate->code)
                    || $needle === $this->normalizeImportLookup($candidate->name)
                );
            });

            if (! $department && preg_match('/^([A-Z]{2,6})\b/', $data['classroom'], $matches)) {
                $department = $departments->first(
                    fn (Department $candidate) => strtoupper($candidate->code) === strtoupper($matches[1])
                );
            }
            if ($department) {
                $data['department'] = strtoupper($department->code);
            }

            $gradeLevel = $gradeLevels->first(
                fn (GradeLevel $candidate) => strtoupper($candidate->name) === $data['grade']
            );

            $validator = Validator::make($data, [
                'student_number' => 'required|integer|min:1|max:99',
                'nis' => 'required|string|max:20',
                'name' => 'required|string|max:255',
                'email' => 'nullable|email|max:255',
                'grade' => 'required|string|max:10',
                'classroom' => 'required|string|max:30',
                'department' => 'required|string|max:40',
            ]);

            $reason = $validator->fails() ? $validator->errors()->first() : null;
            if (! $reason && ! $department) {
                $reason = "Konsentrasi {$data['department']} tidak ditemukan";
            }
            if (! $reason && ! $gradeLevel) {
                $reason = "Tingkat {$data['grade']} tidak ditemukan";
            }

            $classroom = null;
            if (! $reason && $department && $gradeLevel) {
                $classroomName = $this->normalizeImportedClassroomName(
                    $data['classroom'],
                    $data['grade'],
                    $department->code,
                );
                $data['classroom'] = $classroomName;
                $classroom = Classroom::active()
                    ->where('academic_year_id', $activeYear->id)
                    ->where('department_id', $department->id)
                    ->where('grade_level_id', $gradeLevel->id)
                    ->whereRaw('UPPER(name) = ?', [strtoupper($classroomName)])
                    ->first();
                if (! $classroom) {
                    $reason = "Kelas {$data['grade']} {$classroomName} belum tersedia pada {$activeYear->name}";
                }
            }

            $studentNumber = (int) $data['student_number'];
            $nisKey = strtoupper($data['nis']);
            $studentNumberKey = $classroom ? $classroom->id.'|'.$studentNumber : '';
            $studentEmailDomain = config('lms.accounts.student_email_domain');
            $email = strtolower($data['email'] ?: $data['nis'].'@'.$studentEmailDomain);

            if (! $reason && (isset($seenNis[$nisKey]) || StudentProfile::where('nis', $data['nis'])->exists())) {
                $reason = 'NIS sudah terdaftar atau berulang di dalam file';
            }
            if (! $reason && (isset($seenEmails[$email]) || User::where('email', $email)->exists())) {
                $reason = 'Email sudah terdaftar atau berulang di dalam file';
            }
            if (! $reason && $classroom && (
                isset($seenStudentNumbers[$studentNumberKey])
                || ClassroomStudent::where('classroom_id', $classroom->id)
                    ->where('academic_year_id', $activeYear->id)
                    ->where('student_number', $studentNumber)
                    ->exists()
            )) {
                $reason = "Nomor absen {$studentNumber} sudah dipakai di {$classroom->full_name}";
            }

            if (! $reason && $classroom) {
                $memberCount = ClassroomStudent::where('classroom_id', $classroom->id)
                    ->where('academic_year_id', $activeYear->id)
                    ->where('status', 'active')
                    ->count();
                $reserved = $persist ? 0 : ($previewReservations[$classroom->id] ?? 0);
                if (($memberCount + $reserved) >= $classroom->capacity) {
                    $reason = "Kapasitas {$classroom->full_name} sudah penuh";
                }
            }

            $preview = [
                'row' => $rowNumber,
                'sheet' => $sheet,
                'student_number' => $studentNumber ?: null,
                'nis' => $data['nis'],
                'name' => $data['name'],
                'email' => $email,
                'grade' => $data['grade'],
                'classroom' => $classroom?->full_name ?? $data['classroom'],
                'department' => $department?->code ?? $data['department'],
                'status' => $reason ? 'error' : 'ready',
                'reason' => $reason,
            ];

            if ($reason) {
                $skipped++;
                $errors[] = [
                    'row' => $rowNumber,
                    'sheet' => $sheet,
                    'email' => $email ?: null,
                    'reason' => $reason,
                ];
                if (count($previewRows) < 100) {
                    $previewRows[] = $preview;
                }

                continue;
            }

            $seenNis[$nisKey] = true;
            $seenEmails[$email] = true;
            $seenStudentNumbers[$studentNumberKey] = true;
            if ($classroom) {
                $previewReservations[$classroom->id] = ($previewReservations[$classroom->id] ?? 0) + 1;
            }
            $ready++;

            if (! $persist) {
                if (count($previewRows) < 100) {
                    $previewRows[] = $preview;
                }

                continue;
            }

            $initialPassword = $this->generateInitialPassword($data['name'], $classroom->name);
            try {
                DB::transaction(function () use (
                    $data,
                    $email,
                    $initialPassword,
                    $department,
                    $classroom,
                    $activeYear,
                    $studentNumber,
                    &$credentials,
                    $rowNumber,
                ) {
                    $user = User::create([
                        'id' => (string) Str::uuid(),
                        'name' => $data['name'],
                        'email' => $email,
                        'password' => Hash::make($initialPassword),
                        'status' => 'active',
                        'email_verified_at' => now(),
                        'password_changed_at' => null,
                    ]);
                    $user->assignRole('student');

                    StudentProfile::create([
                        'id' => (string) Str::uuid(),
                        'user_id' => $user->id,
                        'nis' => $data['nis'],
                        'department_id' => $department->id,
                        'classroom_id' => $classroom->id,
                        'entry_year' => (int) $activeYear->start_date->format('Y'),
                        'status' => 'active',
                    ]);

                    ClassroomStudent::create([
                        'id' => (string) Str::uuid(),
                        'classroom_id' => $classroom->id,
                        'student_id' => $user->id,
                        'academic_year_id' => $activeYear->id,
                        'student_number' => $studentNumber,
                        'status' => 'active',
                    ]);

                    $credentials[] = [
                        'row' => $rowNumber,
                        'nis' => $data['nis'],
                        'name' => $data['name'],
                        'email' => $email,
                        'classroom' => $classroom->full_name,
                        'initial_password' => $initialPassword,
                    ];
                });
                $imported++;
            } catch (\Throwable $error) {
                report($error);
                $ready--;
                $skipped++;
                $errors[] = [
                    'row' => $rowNumber,
                    'sheet' => $sheet,
                    'email' => $email,
                    'reason' => 'Baris gagal disimpan secara atomik',
                ];
            }
        }

        return [
            'imported_count' => $imported,
            'ready_count' => $ready,
            'skipped_count' => $skipped,
            'preview_rows' => $previewRows,
            'error_rows' => $errors,
            'credentials' => $credentials,
            'credentials_notice' => $persist
                ? 'Password awal hanya ditampilkan pada respons ini. Simpan secara aman dan distribusikan secara privat.'
                : null,
        ];
    }

    private function normalizeImportLookup(string $value): string
    {
        return strtolower((string) preg_replace('/[^a-z0-9]+/', '', Str::ascii(trim($value))));
    }

    private function normalizeImportedClassroomName(string $classroom, string $grade, string $department): string
    {
        $value = strtoupper(trim((string) preg_replace('/\s+/', ' ', $classroom)));
        $value = (string) preg_replace('/^'.preg_quote($grade, '/').'\s+/i', '', $value);
        $value = (string) preg_replace('/^'.preg_quote($department, '/').'\s+/i', '', $value);

        return trim($department.' '.$value);
    }

    private function generateInitialPassword(string $name, string $context): string
    {
        $asciiName = Str::ascii(trim($name));
        $firstName = preg_split('/\s+/', $asciiName)[0] ?? 'User';
        $safeName = ucfirst(strtolower((string) preg_replace('/[^A-Za-z0-9]/', '', $firstName)));
        $safeContext = strtoupper((string) preg_replace('/[^A-Za-z0-9]/', '', Str::ascii($context)));

        return ($safeName ?: 'User').'@'.($safeContext ?: 'LMS').'#'.random_int(1000, 9999);
    }

    /**
     * Get audit logs
     */
    public function auditLogs(Request $request): JsonResponse
    {
        $query = DB::table('activity_log')
            ->select([
                'activity_log.id',
                'activity_log.log_name',
                'activity_log.description',
                'activity_log.subject_type',
                'activity_log.event',
                'activity_log.properties',
                'activity_log.created_at',
                'users.name as user_name',
                'users.email as user_email',
            ])
            ->leftJoin('users', 'activity_log.causer_id', '=', 'users.id')
            ->orderBy('activity_log.created_at', 'desc');

        if ($request->date === 'today') {
            $query->whereDate('activity_log.created_at', today());
        } elseif ($request->date === 'week') {
            $query->where('activity_log.created_at', '>=', now()->subWeek());
        } elseif ($request->date === 'month') {
            $query->where('activity_log.created_at', '>=', now()->subMonth());
        }

        $logs = $query->limit(100)->get();

        // Also get login attempts
        $loginAttempts = DB::table('audit.login_attempts')
            ->select([
                'id',
                'email',
                'ip_address',
                'user_agent',
                'successful',
                'failure_reason',
                'created_at',
            ])
            ->orderBy('created_at', 'desc')
            ->limit(50)
            ->get();

        // Pre-resolve user names for the email addresses captured in login_attempts
        $loginEmails = $loginAttempts->pluck('email')->filter()->unique()->all();
        $loginUsers = collect();
        if (! empty($loginEmails)) {
            $loginUsers = DB::table('users')
                ->whereIn('email', $loginEmails)
                ->select('id', 'email', 'name')
                ->get()
                ->keyBy('email');
        }

        $formattedLogs = collect($logs)->map(function ($log) {
            return [
                'id' => $log->id,
                'user_name' => $log->user_name ?? 'System',
                'user_email' => $log->user_email ?? 'system@gurita.local',
                'action' => $log->event ?? 'activity',
                'description' => $log->description,
                'ip_address' => json_decode($log->properties ?? '{}', true)['ip'] ?? '-',
                'user_agent' => json_decode($log->properties ?? '{}', true)['user_agent'] ?? '-',
                'created_at' => $this->wib($log->created_at),
                'properties' => json_decode($log->properties ?? '{}', true),
            ];
        });

        $loginLogs = collect($loginAttempts)->map(function ($log) use ($loginUsers) {
            $matchedUser = $loginUsers->get($log->email);
            $resolvedName = $matchedUser?->name
                ?? ($matchedUser?->email
                    ?: $log->email
                    ?: 'Tanpa identitas');

            return [
                'id' => 'login_'.$log->id,
                'user_name' => $log->successful ? $resolvedName : ($resolvedName ?: 'Unknown'),
                'user_email' => $log->email,
                'action' => $log->successful ? 'login' : 'login_failed',
                'description' => $log->successful
                  ? ($resolvedName ?: $log->email).' berhasil login.'
                  : 'Percobaan login gagal - '.($log->failure_reason ?? 'kredensial tidak valid').' ('.$log->email.')',
                'ip_address' => $log->ip_address,
                'user_agent' => $log->user_agent,
                'created_at' => $this->wib($log->created_at),
                'properties' => ['reason' => $log->failure_reason],
            ];
        });

        $allLogs = $formattedLogs->merge($loginLogs)
            ->sortByDesc('created_at')
            ->values();

        return $this->sendResponse($allLogs);
    }

    /**
     * Get AI usage logs
     */
    public function aiLogs(Request $request): JsonResponse
    {
        $todayStart = now()->startOfDay();
        $todayEnd = now()->endOfDay();

        $logsQuery = DB::table('ai_usage_logs')
            ->select([
                'ai_usage_logs.*',
                'users.name as user_name',
                'users.email as user_email',
            ])
            ->leftJoin('users', 'ai_usage_logs.user_id', '=', 'users.id');

        $blockedQuery = DB::table('ai_blocked_attempts')
            ->select([
                'ai_blocked_attempts.*',
                'users.name as user_name',
                'users.email as user_email',
            ])
            ->leftJoin('users', 'ai_blocked_attempts.user_id', '=', 'users.id');

        if ($request->boolean('today_only')) {
            $logsQuery->whereBetween('ai_usage_logs.created_at', [
                $todayStart,
                $todayEnd,
            ]);
            $blockedQuery->whereBetween('ai_blocked_attempts.created_at', [
                $todayStart,
                $todayEnd,
            ]);
        }

        $logs = $logsQuery
            ->orderBy('ai_usage_logs.created_at', 'desc')
            ->limit(100)
            ->get();
        $logs = $this->normalizeTimestamps($logs, ['created_at', 'updated_at']);

        $blockedAttempts = $blockedQuery
            ->orderBy('ai_blocked_attempts.created_at', 'desc')
            ->limit(50)
            ->get();
        $blockedAttempts = $this->normalizeTimestamps($blockedAttempts, [
            'created_at',
            'updated_at',
            'reviewed_at',
        ]);

        // Summary for cards
        $totalToday = DB::table('ai_usage_logs')
            ->whereBetween('created_at', [$todayStart, $todayEnd])
            ->count();
        $blockedToday = DB::table('ai_blocked_attempts')
            ->whereBetween('created_at', [$todayStart, $todayEnd])
            ->count();
        $successful = DB::table('ai_usage_logs')
            ->where('was_successful', true)
            ->count();
        $totalForRate = DB::table('ai_usage_logs')->count();
        $successRate = $totalForRate === 0
            ? 0
            : (int) round(($successful / $totalForRate) * 100);
        $lastBlockedAt = DB::table('ai_blocked_attempts')
            ->orderBy('created_at', 'desc')
            ->value('created_at');

        return $this->sendResponse([
            'usage_logs' => $logs,
            'blocked_attempts' => $blockedAttempts,
            'summary' => [
                'total_today' => $totalToday,
                'blocked_today' => $blockedToday,
                'success_rate' => $successRate,
                'last_blocked_at' => $this->wib($lastBlockedAt),
            ],
        ]);
    }

    /**
     * Get analytics
     */
    public function analytics(): JsonResponse
    {
        // User growth
        $userGrowth = DB::table('users')
            ->select(DB::raw('DATE(created_at) as date'), DB::raw('COUNT(*) as count'))
            ->where('created_at', '>=', now()->subDays(30))
            ->groupBy('date')
            ->orderBy('date')
            ->get();

        // Course statistics
        $courseStats = DB::table('courses')
            ->select('status', DB::raw('COUNT(*) as count'))
            ->groupBy('status')
            ->get();

        // Enrollment trends
        $enrollmentTrends = DB::table('enrollments')
            ->select(DB::raw('DATE(created_at) as date'), DB::raw('COUNT(*) as count'))
            ->where('created_at', '>=', now()->subDays(30))
            ->groupBy('date')
            ->orderBy('date')
            ->get();

        return $this->sendResponse([
            'user_growth' => $userGrowth,
            'course_stats' => $courseStats,
            'enrollment_trends' => $enrollmentTrends,
        ]);
    }
}
