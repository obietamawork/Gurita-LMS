import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import {
  BookOpen,
  Users,
  Award,
  TrendingUp,
  Plus,
  ArrowRight,
  Clock,
} from "lucide-react";
import api from "@/lib/api";

interface StudentCourse {
  title: string;
  progress: number;
}

interface TeacherStats {
  totalCourses: number;
  totalStudents: number;
  pendingTasks: number;
  certificates: number;
}

export default function DashboardPage() {
  const { user, hasRole } = useAuth();
  const [studentCourses, setStudentCourses] = useState<StudentCourse[]>([]);
  const [teacherStats, setTeacherStats] = useState<TeacherStats>({
    totalCourses: 0,
    totalStudents: 0,
    pendingTasks: 0,
    certificates: 0,
  });
  const [studentStats, setStudentStats] = useState({
    activeCourses: 0,
    avgProgress: 0,
    pendingTasks: 0,
    certificates: 0,
  });

  const isTeacher = hasRole("teacher") || hasRole("admin");
  const isStudent = hasRole("student");

  useEffect(() => {
    const loadDashboardData = async () => {
      if (isTeacher) {
        try {
          const response = await api.get("/teacher/stats");
          const stats = response.data?.data || {};
          setTeacherStats({
            totalCourses: Number(
              stats.total_courses || stats.courses_count || 0,
            ),
            totalStudents: Number(
              stats.total_students || stats.students_count || 0,
            ),
            pendingTasks: Number(
              stats.pending_tasks || stats.pending_submissions || 0,
            ),
            certificates: Number(
              stats.certificates_issued || stats.total_certificates || 0,
            ),
          });
        } catch {
          setTeacherStats({
            totalCourses: 0,
            totalStudents: 0,
            pendingTasks: 0,
            certificates: 0,
          });
        }
      }

      if (isStudent) {
        try {
          const response = await api.get("/my-enrollments");
          const enrollments = Array.isArray(response.data?.data)
            ? response.data.data
            : [];

          const activeCourses = enrollments.filter(
            (item: any) => item.status === "active",
          ).length;
          const avgProgress = enrollments.length
            ? Math.round(
                enrollments.reduce(
                  (acc: number, item: any) => acc + Number(item.progress || 0),
                  0,
                ) / enrollments.length,
              )
            : 0;

          setStudentStats({
            activeCourses,
            avgProgress,
            pendingTasks: 0,
            certificates: enrollments.filter(
              (item: any) => item.status === "completed",
            ).length,
          });

          setStudentCourses(
            enrollments
              .filter((item: any) => item.status === "active")
              .slice(0, 3)
              .map((item: any) => ({
                title: item.course?.title || "Kursus",
                progress: Number(item.progress || 0),
              })),
          );
        } catch {
          setStudentStats({
            activeCourses: 0,
            avgProgress: 0,
            pendingTasks: 0,
            certificates: 0,
          });
          setStudentCourses([]);
        }
      }
    };

    loadDashboardData();
  }, [isTeacher, isStudent]);

  return (
    <div className="space-y-6">
      {/* Welcome Section */}
      <div>
        <h1 className="text-3xl font-bold">Selamat Datang, {user?.name}!</h1>
        <p className="text-muted-foreground mt-1">
          {isTeacher && "Kelola kursus dan pantau perkembangan siswa Anda."}
          {isStudent && "Lanjutkan perjalanan belajar Anda."}
        </p>
      </div>

      {/* Quick Stats */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {isTeacher ? "Total Kursus" : "Kursus Aktif"}
            </CardTitle>
            <BookOpen className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data">
              {isTeacher
                ? teacherStats.totalCourses
                : studentStats.activeCourses}
            </div>
            <p className="text-xs text-muted-foreground">
              Data aktual dari sistem
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {isTeacher ? "Total Siswa" : "Progress Rata-rata"}
            </CardTitle>
            {isTeacher ? (
              <Users className="h-4 w-4 text-muted-foreground" />
            ) : (
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            )}
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data">
              {isTeacher
                ? teacherStats.totalStudents
                : `${studentStats.avgProgress}%`}
            </div>
            <p className="text-xs text-muted-foreground">
              Data aktual dari sistem
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {isTeacher ? "Tugas Menunggu" : "Tugas Pending"}
            </CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data">
              {isTeacher
                ? teacherStats.pendingTasks
                : studentStats.pendingTasks}
            </div>
            <p className="text-xs text-muted-foreground">
              Data aktual dari sistem
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              {isTeacher ? "Sertifikat Diterbitkan" : "Sertifikat"}
            </CardTitle>
            <Award className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data">
              {isTeacher
                ? teacherStats.certificates
                : studentStats.certificates}
            </div>
            <p className="text-xs text-muted-foreground">
              Data aktual dari sistem
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions */}
      <div className="grid gap-4 md:grid-cols-2">
        {isTeacher && (
          <Card>
            <CardHeader>
              <CardTitle>Quick Actions</CardTitle>
              <CardDescription>Akses cepat ke fitur utama</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <Link to="/teacher/courses/create">
                <Button className="w-full justify-start" variant="outline">
                  <Plus className="mr-2 h-4 w-4" />
                  Buat Kursus Baru
                </Button>
              </Link>
              <Link to="/my-courses">
                <Button className="w-full justify-start" variant="outline">
                  <BookOpen className="mr-2 h-4 w-4" />
                  Kelola Kursus
                </Button>
              </Link>
              <Link to="/ai-assistant">
                <Button className="w-full justify-start" variant="outline">
                  <TrendingUp className="mr-2 h-4 w-4" />
                  AI Content Generator
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}

        {isStudent && (
          <Card>
            <CardHeader>
              <CardTitle>Lanjutkan Belajar</CardTitle>
              <CardDescription>Kursus yang sedang Anda ikuti</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {studentCourses.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Belum ada kursus aktif untuk ditampilkan.
                </p>
              )}
              {studentCourses.map((course) => (
                <div key={course.title} className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium">{course.title}</span>
                    <span className="text-muted-foreground">
                      {course.progress}%
                    </span>
                  </div>
                  <div className="w-full bg-muted rounded-full h-2">
                    <div
                      className="bg-primary h-2 rounded-full transition-all"
                      style={{ width: `${course.progress}%` }}
                    />
                  </div>
                </div>
              ))}
              <Link to="/my-enrollments">
                <Button variant="link" className="p-0">
                  Lihat Semua <ArrowRight className="ml-1 h-4 w-4" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}

        {/* Recent Activity */}
        <Card>
          <CardHeader>
            <CardTitle>Aktivitas Terbaru</CardTitle>
            <CardDescription>Aktivitas di platform</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Belum ada aktivitas terbaru.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
