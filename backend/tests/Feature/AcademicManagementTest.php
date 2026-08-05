<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\CourseController;
use App\Http\Controllers\Api\LessonController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\QuizController;
use App\Http\Controllers\Api\TeacherController;
use App\Http\Controllers\Api\V1\Admin\ClassManagementController;
use App\Models\AcademicYear;
use App\Models\Assignment;
use App\Models\Classroom;
use App\Models\ClassroomStudent;
use App\Models\Course;
use App\Models\Department;
use App\Models\Enrollment;
use App\Models\GradeLevel;
use App\Models\Lesson;
use App\Models\LessonProgress;
use App\Models\Module;
use App\Models\Quiz;
use App\Models\QuizAttempt;
use App\Models\StudentProfile;
use App\Models\TeacherProfile;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class AcademicManagementTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        User::$logDisabled = true;
        Role::findOrCreate('admin', 'api');
        Role::findOrCreate('auditor', 'api');
        Role::findOrCreate('student', 'api');
        Role::findOrCreate('teacher', 'api');
    }

    protected function tearDown(): void
    {
        User::$logDisabled = false;
        parent::tearDown();
    }

    public function test_classroom_name_is_canonical_and_tracks_department_rename(): void
    {
        [$department, $grade, $year] = $this->academicStructure('RN'.Str::upper(Str::random(4)));
        $controller = app(ClassManagementController::class);

        $createResponse = $controller->createClassroom(new Request([
            'department_id' => $department->id,
            'grade_level_id' => $grade->id,
            'academic_year_id' => $year->id,
            'name' => 'X '.$department->code.' 1',
            'capacity' => 36,
        ]));
        $created = $createResponse->getData(true)['data'];

        $this->assertSame($department->code.' 1', $created['name']);
        $this->assertSame('X '.$department->code.' 1', $created['full_name']);

        $newCode = 'UP'.Str::upper(Str::random(4));
        $controller->updateDepartment(new Request(['code' => $newCode]), $department->id);

        $classroom = Classroom::findOrFail($created['id']);
        $this->assertSame($newCode.' 1', $classroom->name);
        $this->assertSame('X '.$newCode.' 1', $classroom->full_name);
    }

    public function test_grade_counts_only_active_classrooms_in_active_year(): void
    {
        AcademicYear::query()->update(['is_active' => false]);
        [$department, $grade, $activeYear] = $this->academicStructure('CT'.Str::upper(Str::random(4)), true);
        $oldYear = $this->year('2029/2030');
        $this->classroom($department, $grade, $activeYear, 1);
        $this->classroom($department, $grade, $oldYear, 2);
        $archived = $this->classroom($department, $grade, $activeYear, 3);
        $archived->update(['is_active' => false]);

        $levels = collect(app(ClassManagementController::class)
            ->getGradeLevels(new Request)
            ->getData(true)['data']);

        $this->assertSame(1, $levels->firstWhere('id', $grade->id)['classrooms_count']);
    }

    public function test_creating_archived_duplicate_classroom_reactivates_it(): void
    {
        [$department, $grade, $year] = $this->academicStructure('RC'.Str::upper(Str::random(4)));
        $classroom = $this->classroom($department, $grade, $year, 1);
        $classroom->update(['is_active' => false]);

        $response = app(ClassManagementController::class)->createClassroom(new Request([
            'department_id' => $department->id,
            'grade_level_id' => $grade->id,
            'academic_year_id' => $year->id,
            'name' => '1',
            'capacity' => 40,
        ]));

        $this->assertSame(200, $response->getStatusCode());
        $this->assertSame($classroom->id, $response->getData(true)['data']['id']);
        $this->assertTrue(Classroom::findOrFail($classroom->id)->is_active);
        $this->assertSame(40, Classroom::findOrFail($classroom->id)->capacity);
    }

    public function test_academic_year_crud_validates_dates_and_preserves_active_year(): void
    {
        $controller = app(ClassManagementController::class);
        $name = '2045/2046-'.Str::random(4);
        $create = $controller->createAcademicYear(new Request([
            'name' => $name,
            'start_date' => '2045-07-01',
            'end_date' => '2046-06-30',
            'is_active' => false,
        ]));
        $yearId = $create->getData(true)['data']['id'];

        $this->assertSame(201, $create->getStatusCode());
        $update = $controller->updateAcademicYear(new Request([
            'name' => $name,
            'start_date' => '2045-07-01',
            'end_date' => '2046-07-15',
        ]), $yearId);
        $this->assertSame(200, $update->getStatusCode());

        $activate = $controller->activateAcademicYear($yearId);
        $this->assertSame(200, $activate->getStatusCode());
        $this->assertTrue(AcademicYear::findOrFail($yearId)->is_active);
        $this->assertSame(422, $controller->deleteAcademicYear($yearId)->getStatusCode());

        AcademicYear::findOrFail($yearId)->update(['is_active' => false]);
        $this->assertSame(200, $controller->deleteAcademicYear($yearId)->getStatusCode());
        $this->assertSoftDeleted('academic_years', ['id' => $yearId]);
    }

    public function test_referenced_legacy_department_is_archived_without_breaking_class_history(): void
    {
        [$department, $grade, $year] = $this->academicStructure('LEG'.Str::upper(Str::random(3)));
        $classroom = $this->classroom($department, $grade, $year, 1);

        $response = app(ClassManagementController::class)->deleteDepartment($department->id);

        $this->assertSame(200, $response->getStatusCode());
        $this->assertFalse(Department::findOrFail($department->id)->is_active);
        $this->assertFalse(Classroom::findOrFail($classroom->id)->is_active);
    }

    public function test_student_csv_import_creates_profile_and_class_membership_atomically(): void
    {
        AcademicYear::query()->update(['is_active' => false]);
        [$department, $grade, $year] = $this->academicStructure('IM'.Str::upper(Str::random(4)), true);
        $classroom = $this->classroom($department, $grade, $year, 1);
        $this->assertTrue(Classroom::active()
            ->where('academic_year_id', $year->id)
            ->where('department_id', $department->id)
            ->where('grade_level_id', $grade->id)
            ->whereRaw('UPPER(name) = ?', [strtoupper($department->code.' 1')])
            ->exists(), json_encode($classroom->toArray()));
        $nis = 'NIS'.random_int(100000, 999999);
        $csv = implode("\n", [
            'no_absen,nis,nama,tingkat,kelas,konsentrasi_keahlian,email',
            "7,{$nis},Budi Santoso,{$grade->name},{$department->code} 1,{$department->code},",
        ]);
        $file = UploadedFile::fake()->createWithContent('students.csv', $csv);
        $request = Request::create('/api/v1/admin/users/import-students', 'POST', [], [], ['file' => $file]);

        $response = app(AdminController::class)->importStudents($request)->getData(true);

        $this->assertSame(1, $response['data']['imported_count'], json_encode($response));
        $this->assertSame(0, $response['data']['skipped_count']);
        $this->assertCount(1, $response['data']['credentials']);
        $this->assertStringContainsString('@'.config('lms.accounts.student_email_domain'), $response['data']['credentials'][0]['email']);
        $this->assertNotSame('Budi'.$classroom->name, $response['data']['credentials'][0]['initial_password']);

        $profile = StudentProfile::where('nis', $nis)->firstOrFail();
        $this->assertSame($classroom->id, $profile->classroom_id);
        $this->assertDatabaseHas('classroom_students', [
            'student_id' => $profile->user_id,
            'classroom_id' => $classroom->id,
            'student_number' => 7,
            'status' => 'active',
        ]);
    }

    public function test_semicolon_csv_infers_grade_and_department_from_school_class_name(): void
    {
        AcademicYear::query()->update(['is_active' => false]);
        [$department, $grade, $year] = $this->academicStructure('SC'.Str::upper(Str::random(4)), true);
        $classroom = $this->classroom($department, $grade, $year, 1);
        $nis = 'SEM'.random_int(100000, 999999);
        $csv = implode("\n", [
            'no_absen;nis;nama;kelas;konsentrasi_keahlian;email',
            "8;{$nis};Siswa Titik Koma;{$grade->name} {$classroom->name};{$department->name};",
        ]);
        $file = UploadedFile::fake()->createWithContent('students.csv', $csv);
        $request = Request::create('/api/v1/admin/users/import-students', 'POST', [], [], ['file' => $file]);

        $response = app(AdminController::class)->importStudents($request)->getData(true);

        $this->assertSame(1, $response['data']['imported_count'], json_encode($response));
        $this->assertSame(';', $response['data']['detected']['delimiter']);
        $this->assertSame($classroom->id, StudentProfile::where('nis', $nis)->firstOrFail()->classroom_id);
    }

    public function test_attendance_excel_is_mapped_from_metadata_and_preview_does_not_write(): void
    {
        AcademicYear::query()->update(['is_active' => false]);
        [$department, $grade, $year] = $this->academicStructure('XL'.Str::upper(Str::random(4)), true);
        $classroom = $this->classroom($department, $grade, $year, 1);
        $nis = 'XLS'.random_int(100000, 999999);
        $spreadsheet = new Spreadsheet;
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->fromArray([
            ['SEKOLAH', '', 'SMK NEGERI 1 SRAGEN'],
            ['KELAS '.$grade->name.' '.$classroom->name.' / '.$department->name],
            [],
            ['NO.', 'NIS', 'NAMA SISWA'],
            [9, $nis, 'Siswa Workbook'],
        ]);
        $temporaryBase = tempnam(sys_get_temp_dir(), 'student-import-');
        $path = $temporaryBase.'.xlsx';
        @unlink($temporaryBase);
        (new Xlsx($spreadsheet))->save($path);
        $spreadsheet->disconnectWorksheets();

        try {
            $file = new UploadedFile(
                $path,
                'daftar-hadir.xlsx',
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                null,
                true,
            );
            $request = Request::create('/api/v1/admin/users/import-students/preview', 'POST', [], [], ['file' => $file]);
            $response = app(AdminController::class)->previewStudentImport($request)->getData(true);

            $this->assertSame(1, $response['data']['ready_count'], json_encode($response));
            $this->assertSame($classroom->full_name, $response['data']['preview_rows'][0]['classroom']);
            $this->assertFalse(StudentProfile::where('nis', $nis)->exists());
        } finally {
            @unlink($path);
        }
    }

    public function test_student_import_templates_are_downloadable_as_excel_and_semicolon_csv(): void
    {
        $controller = app(AdminController::class);

        $excelResponse = $controller->downloadStudentImportTemplate(new Request(['format' => 'xlsx']));
        ob_start();
        $excelResponse->sendContent();
        $excelContent = (string) ob_get_clean();
        $this->assertStringStartsWith('PK', $excelContent);

        $csvResponse = $controller->downloadStudentImportTemplate(new Request(['format' => 'csv']));
        ob_start();
        $csvResponse->sendContent();
        $csvContent = (string) ob_get_clean();
        $this->assertStringContainsString('"no_absen";"nis";"nama"', $csvContent);
    }

    public function test_teacher_management_stores_subjects_and_returns_one_time_password(): void
    {
        $email = 'teacher-'.Str::lower(Str::random(8)).'@example.sch.id';
        $response = app(AdminController::class)->storeTeacher(new Request([
            'name' => 'Siti Aminah',
            'email' => $email,
            'subjects' => ['Matematika', 'Informatika', 'Matematika'],
        ]))->getData(true);

        $teacher = User::where('email', $email)->firstOrFail();
        $this->assertTrue($teacher->hasRole('teacher'));
        $this->assertSame(['Matematika', 'Informatika'], TeacherProfile::where('user_id', $teacher->id)->firstOrFail()->expertise);
        $this->assertNotEmpty($response['data']['initial_password']);
    }

    public function test_account_management_generates_one_time_password_when_omitted(): void
    {
        $email = 'auditor-'.Str::lower(Str::random(8)).'@example.sch.id';
        $response = app(AdminController::class)->storeUser(new Request([
            'name' => 'Security Auditor',
            'email' => $email,
            'role' => 'auditor',
        ]))->getData(true);

        $account = User::where('email', $email)->firstOrFail();
        $this->assertTrue($account->hasRole('auditor'));
        $this->assertNotEmpty($response['data']['initial_password']);
        $this->assertNull($account->password_changed_at);
    }

    public function test_account_batch_actions_update_and_archive_without_touching_self(): void
    {
        $admin = $this->user('admin');
        $first = $this->user('auditor');
        $second = $this->user('auditor');
        auth()->setUser($admin);
        $controller = app(AdminController::class);

        $updated = $controller->bulkUpdateUserStatus(new Request([
            'user_ids' => [$admin->id, $first->id, $second->id],
            'status' => 'inactive',
        ]))->getData(true)['data'];

        $this->assertSame(2, $updated['updated_count']);
        $this->assertSame(1, $updated['skipped_self_count']);
        $this->assertSame('active', $admin->fresh()->status);
        $this->assertSame('inactive', $first->fresh()->status);

        $archived = $controller->bulkDeleteUsers(new Request([
            'user_ids' => [$admin->id, $first->id, $second->id],
        ]))->getData(true)['data'];

        $this->assertSame(2, $archived['deleted_count']);
        $this->assertSame(1, $archived['skipped_self_count']);
        $this->assertNotSoftDeleted('users', ['id' => $admin->id]);
        $this->assertSoftDeleted('users', ['id' => $first->id]);
        $this->assertSoftDeleted('users', ['id' => $second->id]);
    }

    public function test_student_crud_graduation_and_archival_preserve_academic_records(): void
    {
        [$department, $grade, $year] = $this->academicStructure('ST'.Str::upper(Str::random(4)));
        $classroom = $this->classroom($department, $grade, $year, 1);
        $controller = app(AdminController::class);

        $first = $controller->storeStudent(new Request([
            'name' => 'Student One',
            'nis' => 'STU'.random_int(100000, 999999),
            'classroom_id' => $classroom->id,
            'student_number' => 1,
        ]))->getData(true)['data'];
        $this->assertNotEmpty($first['initial_password']);

        $controller->updateStudent(new Request([
            'name' => 'Student One Updated',
            'email' => $first['email'],
            'nis' => StudentProfile::where('user_id', $first['student_id'])->value('nis'),
            'classroom_id' => $classroom->id,
            'student_number' => 11,
        ]), $first['student_id']);
        $this->assertDatabaseHas('classroom_students', [
            'student_id' => $first['student_id'],
            'student_number' => 11,
            'status' => 'active',
        ]);

        $controller->graduateStudent($first['student_id']);
        $this->assertSame('graduated', StudentProfile::where('user_id', $first['student_id'])->value('status'));
        $this->assertSame('inactive', User::findOrFail($first['student_id'])->status);

        $second = $controller->storeStudent(new Request([
            'name' => 'Student Two',
            'nis' => 'STU'.random_int(100000, 999999),
            'classroom_id' => $classroom->id,
            'student_number' => 2,
        ]))->getData(true)['data'];
        app(ClassManagementController::class)->graduateClassroom($classroom->id);
        $this->assertSame('graduated', StudentProfile::where('user_id', $second['student_id'])->value('status'));

        $third = $controller->storeStudent(new Request([
            'name' => 'Student Three',
            'nis' => 'STU'.random_int(100000, 999999),
            'classroom_id' => $classroom->id,
            'student_number' => 3,
        ]))->getData(true)['data'];
        $controller->deleteStudent($third['student_id']);
        $this->assertSoftDeleted('users', ['id' => $third['student_id']]);
        $this->assertSame('transferred', StudentProfile::where('user_id', $third['student_id'])->value('status'));
    }

    public function test_archived_teacher_remains_attributable_on_existing_course(): void
    {
        $controller = app(AdminController::class);
        $email = 'archived-'.Str::lower(Str::random(8)).'@example.sch.id';
        $created = $controller->storeTeacher(new Request([
            'name' => 'Archived Teacher',
            'email' => $email,
            'subjects' => ['Informatika'],
        ]))->getData(true)['data']['teacher'];
        $course = Course::create([
            'teacher_id' => $created['id'],
            'title' => 'Preserved Course '.Str::random(6),
            'slug' => 'preserved-course-'.Str::lower(Str::random(10)),
            'status' => 'published',
            'visibility' => 'public',
        ]);

        $controller->deleteTeacher($created['id']);

        $this->assertSoftDeleted('users', ['id' => $created['id']]);
        $this->assertSame('Archived Teacher', Course::findOrFail($course->id)->teacher->name);
    }

    public function test_completed_enrollment_keeps_first_lesson_available_for_revisit(): void
    {
        $student = $this->user('student');
        $teacher = $this->user('teacher');
        auth()->setUser($student);
        $course = Course::create([
            'teacher_id' => $teacher->id,
            'title' => 'Completed Course '.Str::random(6),
            'slug' => 'completed-course-'.Str::lower(Str::random(10)),
            'status' => 'published',
            'visibility' => 'public',
        ]);
        $module = Module::create([
            'course_id' => $course->id,
            'title' => 'Module One',
            'order' => 1,
            'is_published' => true,
        ]);
        $lesson = Lesson::create([
            'module_id' => $module->id,
            'title' => 'Lesson One',
            'type' => 'text',
            'content' => 'Completed lesson content',
            'order' => 1,
            'is_published' => true,
        ]);
        $enrollment = Enrollment::create([
            'user_id' => $student->id,
            'course_id' => $course->id,
            'status' => 'completed',
            'progress' => 100,
            'enrolled_at' => now(),
            'completed_at' => now(),
        ]);
        LessonProgress::create([
            'user_id' => $student->id,
            'lesson_id' => $lesson->id,
            'enrollment_id' => $enrollment->id,
            'is_completed' => true,
            'progress_percentage' => 100,
            'completed_at' => now(),
        ]);

        $response = app(CourseController::class)->myEnrollments(new Request)->getData(true);
        $result = $response['data'][0];

        $this->assertSame(100.0, (float) $result['progress']);
        $this->assertNull($result['next_lesson']);
        $this->assertSame($lesson->id, $result['first_lesson']['id']);
    }

    public function test_used_course_is_archived_without_deleting_learning_history(): void
    {
        $teacher = $this->user('teacher');
        $student = $this->user('student');
        $course = Course::create([
            'teacher_id' => $teacher->id,
            'title' => 'Archivable Course '.Str::random(6),
            'slug' => 'archivable-course-'.Str::lower(Str::random(10)),
            'status' => 'published',
            'visibility' => 'public',
        ]);
        $enrollment = Enrollment::create([
            'user_id' => $student->id,
            'course_id' => $course->id,
            'status' => 'completed',
            'progress' => 100,
            'enrolled_at' => now()->subWeek(),
            'completed_at' => now(),
        ]);

        auth()->setUser($teacher);
        $response = app(CourseController::class)->destroy($course->id);

        $this->assertSame(200, $response->getStatusCode());
        $this->assertSoftDeleted('courses', ['id' => $course->id]);
        $this->assertDatabaseHas('enrollments', [
            'id' => $enrollment->id,
            'status' => 'completed',
            'progress' => 100,
        ]);
        $this->assertSame(
            'archived',
            Enrollment::findOrFail($enrollment->id)->course->status
        );
    }

    public function test_changing_course_classrooms_reconciles_roster_and_preserves_history(): void
    {
        [$department, $grade, $year] = $this->academicStructure('SYNC'.Str::upper(Str::random(3)));
        $oldClassroom = $this->classroom($department, $grade, $year, 1);
        $newClassroom = $this->classroom($department, $grade, $year, 2);
        $teacher = $this->user('teacher');
        $oldStudent = $this->user('student');
        $newStudent = $this->user('student');

        ClassroomStudent::create([
            'classroom_id' => $oldClassroom->id,
            'student_id' => $oldStudent->id,
            'academic_year_id' => $year->id,
            'student_number' => 1,
            'status' => 'active',
        ]);
        ClassroomStudent::create([
            'classroom_id' => $newClassroom->id,
            'student_id' => $newStudent->id,
            'academic_year_id' => $year->id,
            'student_number' => 1,
            'status' => 'active',
        ]);

        $course = Course::create([
            'teacher_id' => $teacher->id,
            'title' => 'Roster Sync '.Str::random(6),
            'slug' => 'roster-sync-'.Str::lower(Str::random(10)),
            'status' => 'published',
            'visibility' => 'classroom',
            'classroom_id' => $oldClassroom->id,
            'academic_year_id' => $year->id,
        ]);
        $course->classrooms()->attach($oldClassroom->id, ['id' => (string) Str::uuid()]);

        $oldEnrollment = Enrollment::create([
            'user_id' => $oldStudent->id,
            'course_id' => $course->id,
            'status' => 'completed',
            'progress' => 100,
            'enrolled_at' => now()->subMonth(),
            'completed_at' => now()->subWeek(),
        ]);
        $returningEnrollment = Enrollment::create([
            'user_id' => $newStudent->id,
            'course_id' => $course->id,
            'status' => 'cancelled',
            'progress' => 25,
            'enrolled_at' => now()->subMonth(),
        ]);

        auth()->setUser($teacher);
        $request = Request::create('/api/v1/courses/'.$course->id, 'PUT', [
            'classroom_id' => $newClassroom->id,
            'classroom_ids' => [$newClassroom->id],
            'academic_year_id' => $year->id,
            'visibility' => 'classroom',
        ]);
        $request->setUserResolver(fn () => $teacher);

        $response = app(CourseController::class)->update($request, $course->id);

        $this->assertSame(200, $response->getStatusCode());
        $this->assertSame('cancelled', $oldEnrollment->fresh()->status);
        $this->assertSame(100.0, $oldEnrollment->fresh()->progress);
        $this->assertNotNull($oldEnrollment->fresh()->completed_at);
        $this->assertSame('active', $returningEnrollment->fresh()->status);
        $this->assertSame(25.0, $returningEnrollment->fresh()->progress);
        $this->assertSame($newClassroom->id, $course->fresh()->classroom_id);
        $this->assertSame(
            [$newClassroom->id],
            $course->fresh()->classrooms()->pluck('classrooms.id')->all()
        );
    }

    public function test_course_student_listing_reports_full_operational_total_and_searches_every_page(): void
    {
        $teacher = $this->user('teacher');
        $course = Course::create([
            'teacher_id' => $teacher->id,
            'title' => 'Searchable Roster '.Str::random(6),
            'slug' => 'searchable-roster-'.Str::lower(Str::random(10)),
            'status' => 'published',
            'visibility' => 'public',
        ]);
        $department = Department::create([
            'code' => 'SRCH'.Str::upper(Str::random(4)),
            'name' => 'Search Test Department',
            'is_active' => true,
        ]);

        for ($index = 1; $index <= 17; $index++) {
            $student = $this->user('student');
            $student->update(['name' => sprintf('Roster Student %02d', $index)]);
            if ($index === 17) {
                StudentProfile::create([
                    'user_id' => $student->id,
                    'nis' => 'NIS.2026.017',
                    'department_id' => $department->id,
                    'entry_year' => 2026,
                    'status' => 'active',
                ]);
            }
            Enrollment::create([
                'user_id' => $student->id,
                'course_id' => $course->id,
                'status' => 'active',
                'progress' => 0,
                'enrolled_at' => now()->subMinutes($index),
            ]);
        }

        $removedStudent = $this->user('student');
        $removedStudent->update(['name' => 'Removed Roster Student']);
        Enrollment::create([
            'user_id' => $removedStudent->id,
            'course_id' => $course->id,
            'status' => 'cancelled',
            'progress' => 0,
            'enrolled_at' => now(),
        ]);

        auth()->setUser($teacher);
        $controller = app(CourseController::class);
        $firstPage = $controller->courseEnrollments(new Request([
            'per_page' => 15,
        ]), $course->id)->getData(true);

        $this->assertCount(15, $firstPage['data']);
        $this->assertSame(17, $firstPage['meta']['total']);
        $this->assertSame(17, $firstPage['meta']['summary']['total_students']);
        $this->assertSame(17, $firstPage['meta']['summary']['active_students']);

        $searchResult = $controller->courseEnrollments(new Request([
            'per_page' => 15,
            'search' => 'Roster Student 17',
        ]), $course->id)->getData(true);

        $this->assertSame(1, $searchResult['meta']['total']);
        $this->assertSame('Roster Student 17', $searchResult['data'][0]['user']['name']);
        $this->assertSame(17, $searchResult['meta']['summary']['total_students']);

        $nisSearchResult = $controller->courseEnrollments(new Request([
            'per_page' => 15,
            'search' => 'NIS.2026.017',
        ]), $course->id)->getData(true);

        $this->assertSame(1, $nisSearchResult['meta']['total']);
        $this->assertSame('Roster Student 17', $nisSearchResult['data'][0]['user']['name']);

        $removedResult = $controller->courseEnrollments(new Request([
            'search' => 'Removed Roster Student',
        ]), $course->id)->getData(true);
        $this->assertSame(0, $removedResult['meta']['total']);
    }

    public function test_teacher_course_cards_receive_compact_classroom_names(): void
    {
        [$department, $grade, $year] = $this->academicStructure('CARD'.Str::upper(Str::random(3)));
        $classroom = $this->classroom($department, $grade, $year, 1);
        $teacher = $this->user('teacher');
        $course = Course::create([
            'teacher_id' => $teacher->id,
            'title' => 'Class Card '.Str::random(6),
            'slug' => 'class-card-'.Str::lower(Str::random(10)),
            'status' => 'published',
            'visibility' => 'classroom',
            'classroom_id' => $classroom->id,
            'academic_year_id' => $year->id,
        ]);

        auth()->setUser($teacher);
        $request = new Request([
            'per_page' => 100,
        ]);
        $request->setUserResolver(fn () => $teacher);
        $response = app(CourseController::class)->myCourses($request)->getData(true);
        $result = collect($response['data'])->firstWhere('id', $course->id);

        $this->assertNotNull($result);
        $this->assertSame([$classroom->name], $result['classroom_names']);
    }

    public function test_assignment_file_remains_visible_to_student_and_teacher(): void
    {
        Storage::fake('public');
        $student = $this->user('student');
        $teacher = $this->user('teacher');
        $course = Course::create([
            'teacher_id' => $teacher->id,
            'title' => 'Assignment Course '.Str::random(6),
            'slug' => 'assignment-course-'.Str::lower(Str::random(10)),
            'status' => 'published',
            'visibility' => 'public',
        ]);
        $module = Module::create([
            'course_id' => $course->id,
            'title' => 'Assignment Module',
            'order' => 1,
            'is_published' => true,
        ]);
        $lesson = Lesson::create([
            'module_id' => $module->id,
            'title' => 'Upload Report',
            'type' => 'assignment',
            'content' => '',
            'order' => 1,
            'is_published' => true,
            'resources' => [
                'assignment_data' => [
                    'file_types' => ['.pdf'],
                    'max_file_size' => 2,
                ],
            ],
        ]);
        Enrollment::create([
            'user_id' => $student->id,
            'course_id' => $course->id,
            'status' => 'active',
            'progress' => 0,
            'enrolled_at' => now(),
        ]);

        auth()->setUser($student);
        $lessonController = app(LessonController::class);
        $lessonController->studentAssignment($lesson->id);
        $lessonController->studentAssignmentSubmission($lesson->id);
        Assignment::where('lesson_id', $lesson->id)->update([
            'due_date' => now()->subDays(2),
            'late_penalty_percent' => 5,
        ]);

        $request = Request::create('/api/v1/lessons/'.$lesson->id.'/assignment/submit', 'POST', [
            'text_content' => 'Laporan praktikum.',
        ], [], [
            'file' => UploadedFile::fake()->create('laporan.pdf', 120, 'application/pdf'),
        ]);
        $submitted = $lessonController->submitStudentAssignment($request, $lesson->id)->getData(true)['data'];

        $this->assertSame(1, Assignment::where('lesson_id', $lesson->id)->count());
        $this->assertCount(1, $submitted['files']);
        $this->assertTrue($submitted['is_late']);
        $this->assertGreaterThanOrEqual(2, $submitted['late_days']);
        $this->assertGreaterThanOrEqual(10, $submitted['penalty_applied']);
        Storage::disk('public')->assertExists($submitted['files'][0]['path']);
        $this->assertDatabaseHas('lesson_progress', [
            'user_id' => $student->id,
            'lesson_id' => $lesson->id,
            'is_completed' => true,
        ]);

        $studentView = $lessonController->studentAssignmentSubmission($lesson->id)->getData(true)['data'];
        $this->assertSame('laporan.pdf', $studentView['files'][0]['name']);

        auth()->setUser($teacher);
        $teacherRequest = Request::create('/api/v1/teacher/submissions/'.$submitted['id'], 'GET');
        $teacherRequest->setUserResolver(fn () => $teacher);
        $teacherView = app(TeacherController::class)
            ->showSubmission($teacherRequest, $submitted['id'])
            ->getData(true)['data'];
        $this->assertSame('laporan.pdf', $teacherView['files'][0]['name']);
        $this->assertNull($teacherView['score']);

        $gradeRequest = Request::create('/api/v1/teacher/submissions/'.$submitted['id'].'/grade', 'POST', [
            'score' => 88.5,
            'feedback' => 'Struktur laporan sudah baik. Perjelas bagian kesimpulan.',
        ]);
        $gradeRequest->setUserResolver(fn () => $teacher);
        $gradeResponse = app(TeacherController::class)
            ->gradeSubmission($gradeRequest, $submitted['id'])
            ->getData(true);
        $this->assertTrue($gradeResponse['success']);

        auth()->setUser($student);
        $studentGradedView = $lessonController
            ->studentAssignmentSubmission($lesson->id)
            ->getData(true)['data'];
        $this->assertSame('graded', $studentGradedView['status']);
        $this->assertSame(88.5, $studentGradedView['score']);
        $this->assertSame(
            'Struktur laporan sudah baik. Perjelas bagian kesimpulan.',
            $studentGradedView['feedback']
        );
    }

    public function test_teacher_can_finalize_mixed_quiz_score_with_fractional_result(): void
    {
        $student = $this->user('student');
        $teacher = $this->user('teacher');
        $course = Course::create([
            'teacher_id' => $teacher->id,
            'title' => 'Mixed Score '.Str::random(6),
            'slug' => 'mixed-score-'.Str::lower(Str::random(10)),
            'status' => 'published',
            'visibility' => 'public',
        ]);
        $module = Module::create([
            'course_id' => $course->id,
            'title' => 'Mixed Score Module',
            'order' => 1,
            'is_published' => true,
        ]);
        $lesson = Lesson::create([
            'module_id' => $module->id,
            'title' => 'Essay Review',
            'type' => 'quiz',
            'content' => '',
            'order' => 1,
            'is_published' => true,
        ]);
        $quiz = Quiz::create([
            'lesson_id' => $lesson->id,
            'title' => 'Essay Review Quiz',
            'passing_score' => 70,
            'is_published' => true,
        ]);
        $attempt = QuizAttempt::create([
            'quiz_id' => $quiz->id,
            'user_id' => $student->id,
            'attempt_number' => 1,
            'score' => 81,
            'percentage' => 81,
            'status' => 'submitted',
            'started_at' => now()->subMinutes(10),
            'submitted_at' => now(),
            'grading_source' => 'ai',
            'ai_score' => 81,
            'teacher_review_required' => true,
        ]);

        auth()->setUser($teacher);
        $statsRequest = Request::create('/api/v1/teacher/stats', 'GET');
        $statsRequest->setUserResolver(fn () => $teacher);
        $statsBeforeReview = app(TeacherController::class)
            ->stats($statsRequest)
            ->getData(true)['data'];
        $this->assertSame(1, $statsBeforeReview['pending_quiz_reviews']);

        $request = Request::create('/api/v1/quiz-attempts/'.$attempt->id.'/finalize', 'POST', [
            'manual_score' => 100,
            'teacher_feedback' => 'Jawaban lengkap dan argumentasinya jelas.',
            'keep_ai_recommendation' => true,
        ]);
        $request->setUserResolver(fn () => $teacher);

        $response = app(QuizController::class)
            ->finalizeAttempt($request, $attempt->id)
            ->getData(true);
        $attempt->refresh();

        $this->assertTrue($response['success']);
        $this->assertSame(90.5, $response['data']['final_score']);
        $this->assertSame(90.5, $attempt->score);
        $this->assertSame(90.5, $attempt->percentage);
        $this->assertSame('mixed', $attempt->grading_source);
        $this->assertSame('graded', $attempt->status);
        $this->assertFalse($attempt->teacher_review_required);
        $statsAfterReview = app(TeacherController::class)
            ->stats($statsRequest)
            ->getData(true)['data'];
        $this->assertSame(0, $statsAfterReview['pending_quiz_reviews']);
        $this->assertSame(
            'Jawaban lengkap dan argumentasinya jelas.',
            $attempt->ai_feedback['teacher_feedback']
        );
    }

    public function test_quiz_result_points_to_next_lesson_and_completes_progress(): void
    {
        $student = $this->user('student');
        $teacher = $this->user('teacher');
        $course = Course::create([
            'teacher_id' => $teacher->id,
            'title' => 'Quiz Navigation '.Str::random(6),
            'slug' => 'quiz-navigation-'.Str::lower(Str::random(10)),
            'status' => 'published',
            'visibility' => 'public',
        ]);
        $module = Module::create([
            'course_id' => $course->id,
            'title' => 'Quiz Module',
            'order' => 1,
            'is_published' => true,
        ]);
        $quizLesson = Lesson::create([
            'module_id' => $module->id,
            'title' => 'Quiz A',
            'type' => 'quiz',
            'content' => '',
            'order' => 1,
            'is_published' => true,
            'resources' => [
                'quiz_questions' => [[
                    'question' => 'Dua tambah dua?',
                    'type' => 'multiple_choice',
                    'options' => ['4', '5'],
                    'correct_answer' => 'A',
                    'points' => 10,
                ]],
            ],
        ]);
        $nextLesson = Lesson::create([
            'module_id' => $module->id,
            'title' => 'Materi Setelah Quiz',
            'type' => 'text',
            'content' => 'Lanjutan',
            'order' => 2,
            'is_published' => true,
        ]);
        $enrollment = Enrollment::create([
            'user_id' => $student->id,
            'course_id' => $course->id,
            'status' => 'active',
            'progress' => 0,
            'enrolled_at' => now(),
        ]);

        auth()->setUser($student);
        $controller = app(QuizController::class);
        $bootstrap = $controller->bootstrapByLesson($quizLesson->id)->getData(true)['data'];
        $quizId = $bootstrap['quiz_id'];
        $show = $controller->show($quizId)->getData(true)['data'];
        $this->assertSame($nextLesson->id, $show['next_lesson']['id']);

        $questionId = $show['questions'][0]['id'];
        $request = Request::create('/api/v1/quizzes/'.$quizId.'/submit', 'POST', [
            'answers' => [$questionId => 'A'],
        ]);
        $result = $controller->submit($request, $quizId)->getData(true)['data'];

        $this->assertSame($nextLesson->id, $result['next_lesson']['id']);
        $this->assertDatabaseHas('lesson_progress', [
            'enrollment_id' => $enrollment->id,
            'lesson_id' => $quizLesson->id,
            'is_completed' => true,
        ]);
    }

    public function test_promotion_changes_current_class_but_preserves_course_enrollment_history(): void
    {
        $code = 'PR'.Str::upper(Str::random(4));
        $department = Department::create(['code' => $code, 'name' => 'Promotion Test', 'is_active' => true]);
        $gradeX = GradeLevel::create(['name' => 'X', 'level' => 10, 'is_active' => true]);
        $gradeXi = GradeLevel::create(['name' => 'XI', 'level' => 11, 'is_active' => true]);
        $sourceYear = $this->year('2030/2031');
        $targetYear = $this->year('2031/2032');
        $sourceClass = $this->classroom($department, $gradeX, $sourceYear, 1);
        $targetClass = $this->classroom($department, $gradeXi, $targetYear, 1);
        $student = $this->user('student');
        $teacher = $this->user('teacher');
        StudentProfile::create([
            'user_id' => $student->id,
            'nis' => 'PROMO'.random_int(100000, 999999),
            'department_id' => $department->id,
            'classroom_id' => $sourceClass->id,
            'entry_year' => 2030,
            'status' => 'active',
        ]);
        ClassroomStudent::create([
            'classroom_id' => $sourceClass->id,
            'student_id' => $student->id,
            'academic_year_id' => $sourceYear->id,
            'student_number' => 9,
            'status' => 'active',
        ]);
        $course = Course::create([
            'teacher_id' => $teacher->id,
            'title' => 'Historical Course '.Str::random(6),
            'slug' => 'historical-course-'.Str::lower(Str::random(10)),
            'status' => 'published',
            'visibility' => 'classroom',
            'classroom_id' => $sourceClass->id,
            'academic_year_id' => $sourceYear->id,
        ]);
        $enrollment = Enrollment::create([
            'user_id' => $student->id,
            'course_id' => $course->id,
            'status' => 'active',
            'progress' => 73.25,
            'enrolled_at' => now(),
        ]);

        $response = app(ClassManagementController::class)->executePromotion(new Request([
            'source_academic_year_id' => $sourceYear->id,
            'target_academic_year_id' => $targetYear->id,
        ]))->getData(true);

        $this->assertSame(1, $response['data']['promoted_count']);
        $this->assertSame('moved', ClassroomStudent::where('classroom_id', $sourceClass->id)->firstOrFail()->status);
        $this->assertDatabaseHas('classroom_students', [
            'student_id' => $student->id,
            'classroom_id' => $targetClass->id,
            'academic_year_id' => $targetYear->id,
            'status' => 'active',
        ]);
        $this->assertSame($targetClass->id, StudentProfile::where('user_id', $student->id)->firstOrFail()->classroom_id);
        $this->assertSame(73.25, Enrollment::findOrFail($enrollment->id)->progress);
        $this->assertSame($sourceClass->id, Course::findOrFail($course->id)->classroom_id);
    }

    public function test_teacher_activities_preserve_archived_student_name_without_server_error(): void
    {
        $teacher = $this->user('teacher');
        $student = $this->user('student');
        $course = Course::create([
            'teacher_id' => $teacher->id,
            'title' => 'Activity History '.Str::random(6),
            'slug' => 'activity-history-'.Str::lower(Str::random(10)),
            'status' => 'published',
            'visibility' => 'public',
        ]);
        Enrollment::create([
            'user_id' => $student->id,
            'course_id' => $course->id,
            'status' => 'active',
            'progress' => 0,
            'enrolled_at' => now(),
        ]);
        $studentName = $student->name;
        $student->delete();

        $request = Request::create('/api/v1/teacher/activities', 'GET');
        $request->setUserResolver(fn () => $teacher);
        $response = app(TeacherController::class)->activities($request)->getData(true);

        $this->assertTrue($response['success']);
        $this->assertSame($studentName, $response['data'][0]['student_name']);
        $this->assertSame('terdaftar pada kursus', $response['data'][0]['message']);
    }

    public function test_review_overview_excludes_cancelled_course_enrollments(): void
    {
        $teacher = $this->user('teacher');
        $activeStudent = $this->user('student');
        $activeStudent->update(['name' => 'Active Review Student']);
        $cancelledStudent = $this->user('student');
        $cancelledStudent->update(['name' => 'Cancelled Review Student']);
        $course = Course::create([
            'teacher_id' => $teacher->id,
            'title' => 'Operational Review '.Str::random(6),
            'slug' => 'operational-review-'.Str::lower(Str::random(10)),
            'status' => 'published',
            'visibility' => 'public',
        ]);

        Enrollment::create([
            'user_id' => $activeStudent->id,
            'course_id' => $course->id,
            'status' => 'active',
            'progress' => 0,
            'enrolled_at' => now(),
        ]);
        Enrollment::create([
            'user_id' => $cancelledStudent->id,
            'course_id' => $course->id,
            'status' => 'cancelled',
            'progress' => 83,
            'enrolled_at' => now()->subDay(),
        ]);

        $request = Request::create('/api/v1/teacher/review-overview', 'GET', [
            'course_id' => $course->id,
        ]);
        $request->setUserResolver(fn () => $teacher);
        $response = app(TeacherController::class)->reviewOverview($request)->getData(true);
        $studentNames = collect($response['data']['overview']['students'])->pluck('name');

        $this->assertSame(1, $response['data']['overview']['summary']['students']);
        $this->assertSame(1, collect($response['data']['courses'])->firstWhere('id', $course->id)['enrolled_count']);
        $this->assertTrue($studentNames->contains('Active Review Student'));
        $this->assertFalse($studentNames->contains('Cancelled Review Student'));
    }

    public function test_two_factor_setup_returns_a_locally_rendered_svg_qr_code(): void
    {
        config()->set('security.two_factor.enabled', true);
        $user = $this->user('teacher');
        auth()->setUser($user);

        $response = app(ProfileController::class)->setupTwoFactor(new Request)->getData(true);

        $this->assertStringStartsWith('data:image/svg+xml;base64,', $response['data']['qr_code_data_uri']);
        $svg = base64_decode(substr($response['data']['qr_code_data_uri'], strlen('data:image/svg+xml;base64,')));
        $this->assertStringContainsString('<svg', $svg);
        $this->assertStringContainsString('otpauth://totp/', $response['data']['otpauth_url']);
    }

    private function academicStructure(string $code, bool $activeYear = false): array
    {
        $department = Department::create(['code' => $code, 'name' => 'Test Department', 'is_active' => true]);
        $grade = GradeLevel::where('name', 'X')->first()
            ?? GradeLevel::create(['name' => 'X', 'level' => 10, 'is_active' => true]);
        $grade->update(['is_active' => true]);
        $year = $this->year('20'.random_int(40, 89).'/20'.random_int(90, 99), $activeYear);

        return [$department, $grade, $year];
    }

    private function year(string $name, bool $active = false): AcademicYear
    {
        return AcademicYear::create([
            'name' => $name.'-'.Str::random(4),
            'start_date' => '2030-07-01',
            'end_date' => '2031-06-30',
            'is_active' => $active,
        ]);
    }

    private function classroom(Department $department, GradeLevel $grade, AcademicYear $year, int $rombel): Classroom
    {
        $name = $department->code.' '.$rombel;

        return Classroom::create([
            'department_id' => $department->id,
            'grade_level_id' => $grade->id,
            'academic_year_id' => $year->id,
            'name' => $name,
            'full_name' => Classroom::generateFullName($grade, $department, $name),
            'capacity' => 36,
            'is_active' => true,
        ]);
    }

    private function user(string $role): User
    {
        $user = User::create([
            'name' => ucfirst($role).' Test',
            'email' => $role.'-'.Str::lower(Str::random(10)).'@example.sch.id',
            'password' => 'StrongPassword123',
            'status' => 'active',
            'email_verified_at' => now(),
        ]);
        $user->assignRole($role);

        return $user;
    }
}
