<?php

use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AIAssistantController;
use App\Http\Controllers\Api\AuditorController;
use App\Http\Controllers\Api\Auth\AuthController;
use App\Http\Controllers\Api\CategoryController;
use App\Http\Controllers\Api\CourseController;
use App\Http\Controllers\Api\LessonController;
use App\Http\Controllers\Api\ModuleController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\QuizController;
use App\Http\Controllers\Api\TeacherController;
use App\Http\Controllers\Api\V1\Admin\ClassManagementController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
*/

// Health check
Route::get('/health', function () {
    return response()->json([
        'status' => 'ok',
        'timestamp' => now()->toIso8601String(),
        'service' => 'gurita-backend',
        'school' => 'SMK Negeri 1 Sragen',
    ]);
});

// Public routes
Route::prefix('v1')->group(function () {

    // Authentication (No public registration - admin only)
    Route::prefix('auth')->group(function () {
        // Route::post('/register', [AuthController::class, 'register']); // Disabled - Admin only registration
        Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');
        Route::post('/2fa/verify', [AuthController::class, 'verifyTwoFactor'])->middleware('throttle:login');
        Route::post('/logout', [AuthController::class, 'logout'])->middleware('auth:api');
        Route::post('/refresh', [AuthController::class, 'refresh'])->middleware('auth:api');
        Route::get('/me', [AuthController::class, 'me'])->middleware('auth:api');
        Route::get('/login-history', [AuthController::class, 'loginHistory'])->middleware('auth:api');
    });

    Route::get('/categories', [CategoryController::class, 'index']);

    // Protected routes
    Route::middleware(['auth:api', '2fa.setup.required', 'audit', 'session.anomaly'])->group(function () {
        // Authenticated LMS course browsing. Auditors are intentionally excluded from learning content.
        Route::middleware(['role:teacher,student,admin'])->group(function () {
            Route::get('/courses', [CourseController::class, 'index']);
            Route::get('/courses/{id}', [CourseController::class, 'show']);
        });

        // Course authoring (Teacher/Admin)
        Route::middleware(['role:teacher,admin'])->group(function () {
            Route::post('/courses', [CourseController::class, 'store']);
            Route::put('/courses/{id}', [CourseController::class, 'update']);
            Route::post('/courses/{id}/thumbnail', [CourseController::class, 'updateThumbnail']);
            Route::delete('/courses/{id}', [CourseController::class, 'destroy']);
        });

        // Compatibility endpoint: teachers receive authored courses, students receive enrolled courses.
        Route::get('/my-courses', [CourseController::class, 'myCourses'])->middleware('role:teacher,student,admin');

        // Course enrollments visibility (Teacher/Admin)
        Route::middleware(['role:teacher,admin'])->group(function () {
            Route::get('/courses/{id}/enrollments', [CourseController::class, 'courseEnrollments']);
            Route::get('/courses/{id}/available-students', [CourseController::class, 'courseAvailableStudents']);
            Route::post('/courses/{id}/enrollments', [CourseController::class, 'addCourseStudent']);
            Route::delete('/courses/{id}/enrollments/{enrollmentId}', [CourseController::class, 'removeCourseStudent']);
        });

        // Student routes
        Route::middleware(['role:student'])->group(function () {
            Route::post('/courses/{id}/enroll', [CourseController::class, 'enroll']);
            Route::get('/my-enrollments', [CourseController::class, 'myEnrollments']);
            Route::get('/my-deadlines', [CourseController::class, 'myUpcomingDeadlines']);
            Route::get('/lessons/{id}/assignment', [LessonController::class, 'studentAssignment']);
            Route::get('/lessons/{id}/assignment/my-submission', [LessonController::class, 'studentAssignmentSubmission']);
            Route::post('/lessons/{id}/assignment/submit', [LessonController::class, 'submitStudentAssignment']);
        });

        // Material view for learning roles only; file ownership is also checked in controller.
        Route::get('/materials/view', [TeacherController::class, 'viewMaterial'])->middleware('role:teacher,student,admin');

        // Module routes
        Route::prefix('courses/{courseId}/modules')->middleware(['role:teacher,student,admin'])->group(function () {
            Route::get('/', [ModuleController::class, 'index']);
            Route::post('/', [ModuleController::class, 'store'])->middleware('role:teacher,admin');
            Route::get('/{id}', [ModuleController::class, 'show']);
            Route::put('/{id}', [ModuleController::class, 'update'])->middleware('role:teacher,admin');
            Route::post('/{id}/thumbnail', [ModuleController::class, 'updateThumbnail'])->middleware('role:teacher,admin');
            Route::delete('/{id}', [ModuleController::class, 'destroy'])->middleware('role:teacher,admin');
        });

        // Lesson routes
        Route::prefix('modules/{moduleId}/lessons')->middleware(['role:teacher,student,admin'])->group(function () {
            Route::get('/', [LessonController::class, 'index']);
            Route::post('/', [LessonController::class, 'store'])->middleware('role:teacher,admin');
            Route::get('/{id}', [LessonController::class, 'show']);
            Route::put('/{id}', [LessonController::class, 'update'])->middleware('role:teacher,admin');
            Route::delete('/{id}', [LessonController::class, 'destroy'])->middleware('role:teacher,admin');
            Route::post('/{id}/complete', [LessonController::class, 'markComplete'])->middleware('role:student');
        });

        // Quiz routes
        Route::get('/quizzes/{id}', [QuizController::class, 'show'])->middleware('role:teacher,student,admin');
        Route::get('/lessons/{id}/quiz/bootstrap', [QuizController::class, 'bootstrapByLesson'])->middleware('role:student,teacher,admin');
        Route::post('/quizzes/{id}/submit', [QuizController::class, 'submit'])->middleware('role:student');
        Route::post('/quiz-attempts/{id}/finalize', [QuizController::class, 'finalizeAttempt'])->middleware('role:teacher,admin');

        // Admin routes — general LMS management, open to both Superadmin
        // ("admin") and the functional "administrator" role.
        Route::prefix('admin')->middleware(['role:admin,administrator'])->group(function () {
            Route::get('/dashboard-stats', [AdminController::class, 'dashboardStats']);
            Route::get('/courses', [CourseController::class, 'adminCourses']);
            Route::patch('/courses/{id}/teacher', [CourseController::class, 'transferTeacher']);
            Route::post('/courses/{id}/enrollments', [CourseController::class, 'adminAddCourseStudent']);
            Route::delete('/courses/{id}/enrollments/{enrollmentId}', [CourseController::class, 'adminRemoveCourseStudent']);
            Route::get('/users', [AdminController::class, 'users']);
            Route::get('/users/import-students/template', [AdminController::class, 'downloadStudentImportTemplate']);
            Route::post('/users/import-students/preview', [AdminController::class, 'previewStudentImport']);
            Route::post('/users/import-students', [AdminController::class, 'importStudents']);
            Route::post('/students', [AdminController::class, 'storeStudent']);
            Route::put('/students/{id}', [AdminController::class, 'updateStudent']);
            Route::post('/students/{id}/graduate', [AdminController::class, 'graduateStudent']);
            Route::delete('/students/{id}', [AdminController::class, 'deleteStudent']);
            Route::get('/teachers', [AdminController::class, 'teachers']);
            Route::get('/teachers/import-teachers/template', [AdminController::class, 'downloadTeacherImportTemplate']);
            Route::post('/teachers/import-teachers/preview', [AdminController::class, 'previewTeacherImport']);
            Route::post('/teachers/import-teachers', [AdminController::class, 'importTeachers']);
            Route::post('/teachers', [AdminController::class, 'storeTeacher']);
            Route::put('/teachers/{id}', [AdminController::class, 'updateTeacher']);
            Route::delete('/teachers/{id}', [AdminController::class, 'deleteTeacher']);
            Route::post('/users/bulk-status', [AdminController::class, 'bulkUpdateUserStatus']);
            Route::post('/users/bulk-delete', [AdminController::class, 'bulkDeleteUsers']);
            Route::get('/users/{id}', [AdminController::class, 'showUser']);
            Route::post('/users', [AdminController::class, 'storeUser']);
            Route::put('/users/{id}', [AdminController::class, 'updateUser']);
            Route::patch('/users/{id}/status', [AdminController::class, 'updateUserStatus']);
            Route::post('/users/{id}/reset-password', [AdminController::class, 'resetUserPassword']);
            Route::delete('/users/{id}', [AdminController::class, 'deleteUser']);
            Route::get('/analytics', [AdminController::class, 'analytics']);

            // Class Management (Kelas, Jurusan, Tahun Ajaran)
            Route::get('/classes/stats', [ClassManagementController::class, 'getDashboardStats']);
            Route::get('/departments', [ClassManagementController::class, 'getDepartments']);
            Route::post('/departments', [ClassManagementController::class, 'createDepartment']);
            Route::put('/departments/{id}', [ClassManagementController::class, 'updateDepartment']);
            Route::delete('/departments/{id}', [ClassManagementController::class, 'deleteDepartment']);
            Route::get('/grade-levels', [ClassManagementController::class, 'getGradeLevels']);
            Route::post('/grade-levels', [ClassManagementController::class, 'createGradeLevel']);
            Route::put('/grade-levels/{id}', [ClassManagementController::class, 'updateGradeLevel']);
            Route::delete('/grade-levels/{id}', [ClassManagementController::class, 'deleteGradeLevel']);
            Route::get('/academic-years', [ClassManagementController::class, 'getAcademicYears']);
            Route::post('/academic-years', [ClassManagementController::class, 'createAcademicYear']);
            Route::put('/academic-years/{id}', [ClassManagementController::class, 'updateAcademicYear']);
            Route::post('/academic-years/{id}/activate', [ClassManagementController::class, 'activateAcademicYear']);
            Route::delete('/academic-years/{id}', [ClassManagementController::class, 'deleteAcademicYear']);
            Route::get('/classrooms', [ClassManagementController::class, 'getClassrooms']);
            Route::post('/classrooms', [ClassManagementController::class, 'createClassroom']);
            Route::put('/classrooms/{id}', [ClassManagementController::class, 'updateClassroom']);
            Route::delete('/classrooms/{id}', [ClassManagementController::class, 'deleteClassroom']);
            Route::get('/classrooms/{id}/students', [ClassManagementController::class, 'getClassroomStudents']);
            Route::post('/classrooms/{id}/students', [ClassManagementController::class, 'addStudentToClassroom']);
            Route::post('/classrooms/{id}/students/bulk-csv', [ClassManagementController::class, 'bulkAddStudentsFromCsv']);
            Route::post('/classrooms/{id}/students/bulk-emails', [ClassManagementController::class, 'bulkAddStudentsByEmail']);
            Route::delete('/classrooms/{classroomId}/students/{studentId}', [ClassManagementController::class, 'removeStudentFromClassroom']);
            Route::post('/classrooms/{id}/graduate', [ClassManagementController::class, 'graduateClassroom']);
            Route::post('/classes/promotion/preview', [ClassManagementController::class, 'previewPromotion']);
            Route::post('/classes/promotion/execute', [ClassManagementController::class, 'executePromotion']);
        });

        // AI Logs — Superadmin only (deliberately excluded from the
        // "administrator" role, which has no security/monitoring visibility).
        Route::prefix('admin')->middleware(['role:admin'])->group(function () {
            Route::get('/ai-logs', [AdminController::class, 'aiLogs']);
        });

        // Teacher routes
        Route::prefix('teacher')->middleware(['role:teacher,admin'])->group(function () {
            Route::get('/stats', [TeacherController::class, 'stats']);
            Route::get('/courses', [TeacherController::class, 'courses']);
            Route::get('/activities', [TeacherController::class, 'activities']);
            Route::get('/submissions', [TeacherController::class, 'pendingSubmissions']);
            Route::get('/review-overview', [TeacherController::class, 'reviewOverview']);
            Route::get('/submissions/{id}', [TeacherController::class, 'showSubmission']);
            Route::post('/submissions/{id}/grade', [TeacherController::class, 'gradeSubmission']);
            Route::post('/submissions/{id}/return', [TeacherController::class, 'returnSubmission']);
            Route::post('/quiz-lessons/sync', [QuizController::class, 'syncLegacyLessonQuizzes']);
            Route::get('/quiz-attempts/pending', [QuizController::class, 'pendingAttempts']);
            Route::get('/quiz-attempts/{id}', [QuizController::class, 'showAttempt']);
            Route::post('/quiz-attempts/reset', [QuizController::class, 'resetAttempts']);

            // SMK Structure data for course creation
            Route::get('/departments', [ClassManagementController::class, 'getDepartments']);
            Route::get('/grade-levels', [ClassManagementController::class, 'getGradeLevels']);
            Route::get('/classrooms', [ClassManagementController::class, 'getClassrooms']);
            Route::get('/academic-years', [ClassManagementController::class, 'getAcademicYears']);

            // Material upload
            Route::post('/upload-material', [TeacherController::class, 'uploadMaterial']);
            Route::get('/materials/view', [TeacherController::class, 'viewMaterial']);
        });

        // AI Assistant routes
        Route::prefix('ai')->group(function () {
            Route::post('/chat', [AIAssistantController::class, 'chat']);
            Route::get('/chat/history', [AIAssistantController::class, 'chatHistory']);
            Route::delete('/chat/history', [AIAssistantController::class, 'clearHistory']);
            Route::get('/requests/{id}', [AIAssistantController::class, 'requestStatus']);
            Route::get('/requests/{id}/result', [AIAssistantController::class, 'requestResult']);

            // Teacher AI features
            Route::middleware(['role:teacher,admin'])->group(function () {
                Route::post('/generate-quiz', [AIAssistantController::class, 'generateQuiz']);
                Route::post('/generate-content', [AIAssistantController::class, 'generateContent']);
                Route::post('/analyze-submissions', [AIAssistantController::class, 'analyzeSubmissions']);
            });

            // Student AI features
            Route::middleware(['role:student'])->group(function () {
                Route::post('/explain-concept', [AIAssistantController::class, 'explainConcept']);
                Route::post('/practice-problem', [AIAssistantController::class, 'practiceProblem']);
                Route::post('/study-tips', [AIAssistantController::class, 'studyTips']);
                Route::post('/study-help', [AIAssistantController::class, 'studyHelp']);
            });
        });

        // Profile routes (All authenticated users)
        Route::prefix('profile')->group(function () {
            Route::get('/', [ProfileController::class, 'show']);
            Route::put('/', [ProfileController::class, 'update']);
            Route::post('/avatar', [ProfileController::class, 'uploadAvatar']);
            Route::delete('/avatar', [ProfileController::class, 'removeAvatar']);
            Route::put('/password', [ProfileController::class, 'changePassword']);
            Route::post('/2fa/setup', [ProfileController::class, 'setupTwoFactor']);
            Route::post('/2fa/confirm', [ProfileController::class, 'confirmTwoFactor'])->middleware('throttle:login');
            Route::post('/2fa/recovery-codes/regenerate', [ProfileController::class, 'regenerateRecoveryCodes'])->middleware('throttle:login');
            Route::post('/2fa/disable', [ProfileController::class, 'disableTwoFactor'])->middleware('throttle:login');
            Route::get('/activity', [ProfileController::class, 'activitySummary']);
        });

        // Auditor routes - Security Monitoring (Zero Trust)
        Route::prefix('auditor')->middleware(['role:auditor,admin', 'throttle.auditor:auditor'])->group(function () {
            Route::get('/dashboard-stats', [AuditorController::class, 'dashboardStats']);
            Route::get('/ids/summary', [AuditorController::class, 'idsSummary']);
            Route::get('/ids/metrics', [AuditorController::class, 'idsMetrics']);
            Route::get('/ids/alerts', [AuditorController::class, 'idsAlerts']);
            Route::get('/ids/ai-insights', [AuditorController::class, 'idsAiInsights']);
            Route::get('/ids/action-logs', [AuditorController::class, 'idsActionLogs']);
            Route::get('/ids/action-logs/export', [AuditorController::class, 'exportIdsActionLogs']);
            Route::post('/ids/alerts/{id}/resolve', [AuditorController::class, 'resolveIdsAlert']);
            Route::post('/ids/alerts/{id}/mitigate', [AuditorController::class, 'mitigateIdsAlert']);
            Route::post('/ids/alerts/{id}/annotate', [AuditorController::class, 'annotateIdsAlert']);
            Route::post('/ids/alerts/{id}/false-positive', [AuditorController::class, 'markFalsePositiveIdsAlert']);
            Route::get('/security-logs', [AuditorController::class, 'securityLogs']);
            Route::get('/active-sessions', [AuditorController::class, 'activeSessions']);
            Route::post('/sessions/{id}/terminate', [AuditorController::class, 'terminateSession']);
            Route::get('/blocked-ips', [AuditorController::class, 'blockedIPs']);
            Route::post('/block-ip', [AuditorController::class, 'blockIP']);
            Route::delete('/unblock-ip/{ip}', [AuditorController::class, 'unblockIP']);
            Route::get('/export-logs', [AuditorController::class, 'exportLogs']);
        });

        // Audit routes (for frontend compatibility)
        Route::prefix('audit')->middleware(['role:auditor,admin'])->group(function () {
            Route::get('/ids/summary', [AuditorController::class, 'idsSummary']);
            Route::get('/ids/metrics', [AuditorController::class, 'idsMetrics']);
            Route::get('/ids/alerts', [AuditorController::class, 'idsAlerts']);
            Route::get('/ids/ai-insights', [AuditorController::class, 'idsAiInsights']);
            Route::get('/ids/action-logs', [AuditorController::class, 'idsActionLogs']);
            Route::get('/ids/action-logs/export', [AuditorController::class, 'exportIdsActionLogs']);
            Route::post('/ids/alerts/{id}/resolve', [AuditorController::class, 'resolveIdsAlert']);
            Route::post('/ids/alerts/{id}/mitigate', [AuditorController::class, 'mitigateIdsAlert']);
            Route::post('/ids/alerts/{id}/annotate', [AuditorController::class, 'annotateIdsAlert']);
            Route::post('/ids/alerts/{id}/false-positive', [AuditorController::class, 'markFalsePositiveIdsAlert']);
            Route::get('/logs', [AuditorController::class, 'securityLogs']);
            Route::get('/security-stats', [AuditorController::class, 'dashboardStats']);
            Route::get('/security-events', [AuditorController::class, 'securityLogs']);
            Route::get('/active-sessions', [AuditorController::class, 'activeSessions']);
        });

        // Activity log audit trail: accessible to admin and auditor alike.
        Route::middleware(['role:auditor,admin'])->group(function () {
            Route::get('/admin/audit-logs', [AdminController::class, 'auditLogs']);
        });
    });
});
