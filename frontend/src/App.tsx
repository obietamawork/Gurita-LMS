import { lazy, Suspense, useEffect } from "react";
import { Navigate, Routes, Route } from "react-router-dom";
import { Toaster } from "@/components/ui/toaster";
import { AuthProvider } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import RoleDashboardRedirect from "@/components/auth/RoleDashboardRedirect";
import { PageLoading } from "@/components/ui/loading";
import { initializeTheme } from "@/lib/theme";

// Layouts
const MainLayout = lazy(() => import("@/layouts/MainLayout"));
const DashboardLayout = lazy(() => import("@/layouts/DashboardLayout"));

// Public Pages
const HomePage = lazy(() => import("@/pages/HomePage"));
const LoginPage = lazy(() => import("@/pages/auth/LoginPage"));
const CoursesPage = lazy(() => import("@/pages/courses/CoursesPage"));
const CourseDetailPage = lazy(() => import("@/pages/courses/CourseDetailPage"));

// Dashboard Pages
const MyCoursesPage = lazy(() => import("@/pages/dashboard/MyCoursesPage"));
const MyEnrollmentsPage = lazy(
  () => import("@/pages/dashboard/MyEnrollmentsPage"),
);

// Course Management (Teacher)
const CreateCoursePage = lazy(() => import("@/pages/teacher/CreateCoursePage"));
const EditCoursePage = lazy(() => import("@/pages/teacher/EditCoursePage"));
const CourseStudentsPage = lazy(
  () => import("@/pages/teacher/CourseStudentsPage"),
);
const QuizAttemptReviewPage = lazy(
  () => import("@/pages/teacher/QuizAttemptReviewPage"),
);
const AssignmentSubmissionReviewPage = lazy(
  () => import("@/pages/teacher/AssignmentSubmissionReviewPage"),
);
const CourseAnalyticsPage = lazy(
  () => import("@/pages/teacher/CourseAnalyticsPage"),
);
const TeacherReviewCenterPage = lazy(
  () => import("@/pages/teacher/TeacherReviewCenterPage"),
);

// Learning Pages (Student)
const LessonPage = lazy(() => import("@/pages/learning/LessonPage"));
const QuizPage = lazy(() => import("@/pages/learning/QuizPage"));
const AssignmentPage = lazy(() => import("@/pages/learning/AssignmentPage"));

// AI Pages
const AIAssistantPage = lazy(() => import("@/pages/ai/AIAssistantPage"));

// Admin Pages
const AdminDashboardPage = lazy(
  () => import("@/pages/admin/AdminDashboardPage"),
);
const UsersManagementPage = lazy(
  () => import("@/pages/admin/UsersManagementPage"),
);
const AccountManagementPage = lazy(
  () => import("@/pages/admin/AccountManagementPage"),
);
const TeachersManagementPage = lazy(
  () => import("@/pages/admin/TeachersManagementPage"),
);
const AuditLogsPage = lazy(() => import("@/pages/admin/AuditLogsPage"));
const AILogsPage = lazy(() => import("@/pages/admin/AILogsPage"));
const ClassManagementPage = lazy(
  () => import("@/pages/admin/ClassManagementPage"),
);
const AdminCoursesPage = lazy(() => import("@/pages/admin/AdminCoursesPage"));

// Auditor Pages
const SecurityLogsPage = lazy(() => import("@/pages/auditor/SecurityLogsPage"));
const ActiveSessionsPage = lazy(
  () => import("@/pages/auditor/ActiveSessionsPage"),
);
const IDSCenterPage = lazy(() => import("@/pages/auditor/IDSCenterPage"));

// Student Pages
const StudentDashboardPage = lazy(
  () => import("@/pages/student/StudentDashboardPage"),
);

// Teacher Dashboard
const TeacherDashboardPage = lazy(
  () => import("@/pages/teacher/TeacherDashboardPage"),
);

// Profile & Settings
const ProfilePage = lazy(() => import("@/pages/profile/ProfilePage"));
const SettingsPage = lazy(() => import("@/pages/settings/SettingsPage"));

// Error Pages
const NotFoundPage = lazy(() => import("@/pages/errors/NotFoundPage"));

function App() {
  useEffect(() => initializeTheme(), []);

  return (
    <AuthProvider>
      <Suspense fallback={<PageLoading message="Memuat halaman..." />}>
        <Routes>
          {/* Public Routes */}
          <Route element={<MainLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
          </Route>

          {/* Protected Dashboard Routes */}
          <Route
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            {/* /dashboard redirects to role-specific dashboard */}
            <Route path="/dashboard" element={<RoleDashboardRedirect />} />

            {/* AI Assistant */}
            <Route path="/ai-assistant" element={<AIAssistantPage />} />

            {/* Profile & Settings (All authenticated users) */}
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>

          {/* Authenticated LMS Learning Routes */}
          <Route
            element={
              <ProtectedRoute roles={["teacher", "student", "admin"]}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/courses" element={<CoursesPage />} />
            <Route path="/courses/:id" element={<CourseDetailPage />} />
            <Route
              path="/learn/:courseId/lesson/:lessonId"
              element={<LessonPage />}
            />
            <Route
              path="/learn/:courseId/quiz/:quizId"
              element={<QuizPage />}
            />
            <Route
              path="/learn/:courseId/assignment/:assignmentId"
              element={<AssignmentPage />}
            />
          </Route>

          {/* Teacher Routes - includes My Courses for teachers */}
          <Route
            element={
              <ProtectedRoute roles={["teacher", "admin"]}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/teacher" element={<TeacherDashboardPage />} />
            <Route path="/my-courses" element={<MyCoursesPage />} />
            <Route
              path="/teacher/courses/create"
              element={<CreateCoursePage />}
            />
            <Route
              path="/teacher/courses/:id/edit"
              element={<EditCoursePage />}
            />
            <Route
              path="/teacher/courses/:id/students"
              element={<CourseStudentsPage />}
            />
            <Route
              path="/teacher/courses/:id/analytics"
              element={<CourseAnalyticsPage />}
            />
            <Route
              path="/teacher/quiz-attempts/:attemptId/review"
              element={<QuizAttemptReviewPage />}
            />
            <Route
              path="/teacher/submissions/:submissionId/review"
              element={<AssignmentSubmissionReviewPage />}
            />
            <Route
              path="/teacher/review"
              element={<TeacherReviewCenterPage />}
            />
          </Route>

          {/* Student Routes - includes My Enrollments for students */}
          <Route
            element={
              <ProtectedRoute roles={["student"]}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/student" element={<StudentDashboardPage />} />
            <Route path="/my-enrollments" element={<MyEnrollmentsPage />} />
          </Route>

          {/* Auditor Routes - Security Monitoring */}
          <Route
            element={
              <ProtectedRoute roles={["auditor", "admin"]}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/ids" element={<IDSCenterPage />} />
            <Route path="/security/ids" element={<IDSCenterPage />} />
            <Route
              path="/auditor"
              element={<Navigate to="/auditor/ids" replace />}
            />
            <Route path="/auditor/ids" element={<IDSCenterPage />} />
            <Route path="/auditor/logs" element={<SecurityLogsPage />} />
            <Route path="/auditor/sessions" element={<ActiveSessionsPage />} />
            <Route path="/admin/audit-logs" element={<AuditLogsPage />} />
          </Route>

          {/* Admin Routes — general LMS management, Superadmin + Administrator */}
          <Route
            element={
              <ProtectedRoute roles={["admin", "administrator"]}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/admin" element={<AdminDashboardPage />} />
            <Route path="/admin/courses" element={<AdminCoursesPage />} />
            <Route path="/admin/users" element={<AccountManagementPage />} />
            <Route path="/admin/students" element={<UsersManagementPage />} />
            <Route
              path="/admin/teachers"
              element={<TeachersManagementPage />}
            />
            <Route path="/admin/classes" element={<ClassManagementPage />} />
          </Route>

          {/* AI Logs — Superadmin only, deliberately excluded from Administrator */}
          <Route
            element={
              <ProtectedRoute roles={["admin"]}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/admin/ai-logs" element={<AILogsPage />} />
          </Route>

          {/* 404 */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>

      <Toaster />
    </AuthProvider>
  );
}

export default App;
