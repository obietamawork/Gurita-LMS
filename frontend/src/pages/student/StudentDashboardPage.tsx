import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  BookOpen,
  Target,
  Play,
  CheckCircle2,
  Calendar,
  Award,
  Brain,
} from "lucide-react";
import { DashboardSkeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import api from "@/lib/api";
import CourseSummaryCard from "@/components/courses/CourseSummaryCard";

interface StudentStats {
  enrolled_courses: number;
  completed_courses: number;
  in_progress_courses: number;
  total_lessons_completed: number;
  total_quizzes_taken: number;
  average_quiz_score: number;
  total_study_hours: number;
  current_streak: number;
  longest_streak: number;
}

interface CourseProgress {
  id: string;
  title: string;
  description?: string;
  thumbnail?: string;
  teacher_name: string;
  progress_percentage: number;
  completed_lessons: number;
  total_lessons: number;
  classroom_names: string[];
  lesson_to_open?: {
    id: string;
    title: string;
    module_title: string;
  };
  last_accessed_at: string;
}

interface UpcomingDeadline {
  id: string;
  type: "assignment" | "quiz";
  title: string;
  course_title: string;
  due_date: string;
  is_overdue: boolean;
}

const EMPTY_STATS: StudentStats = {
  enrolled_courses: 0,
  completed_courses: 0,
  in_progress_courses: 0,
  total_lessons_completed: 0,
  total_quizzes_taken: 0,
  average_quiz_score: 0,
  total_study_hours: 0,
  current_streak: 0,
  longest_streak: 0,
};

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<StudentStats>(EMPTY_STATS);
  const [courses, setCourses] = useState<CourseProgress[]>([]);
  const [deadlines, setDeadlines] = useState<UpcomingDeadline[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    setIsLoading(true);
    try {
      const enrollmentsRes = await api.get("/my-enrollments", {
        params: { per_page: 100 },
      });

      const enrollmentsRaw = enrollmentsRes.data?.data;
      const enrollments = Array.isArray(enrollmentsRaw?.data)
        ? enrollmentsRaw.data
        : Array.isArray(enrollmentsRaw)
          ? enrollmentsRaw
          : [];

      const mappedCourses: CourseProgress[] = enrollments
        .map((enrollment: any) => {
          const course = enrollment?.course;
          if (!course?.id) return null;

          const progress = Number(enrollment?.progress || 0);
          const totalLessons = Number(enrollment?.total_lessons || 0);
          const completedLessons = Number(
            enrollment?.completed_lessons ||
              Math.round((progress / 100) * totalLessons),
          );
          const nextLesson = enrollment?.next_lesson;
          const firstLesson = enrollment?.first_lesson;
          const lessonToOpen = nextLesson || firstLesson;

          return {
            id: String(course.id),
            title: course.title || "Untitled Course",
            description: course.short_description || course.description || "",
            thumbnail: course.thumbnail,
            teacher_name: course.teacher?.name || "-",
            progress_percentage: Number.isFinite(progress) ? progress : 0,
            completed_lessons: Number.isFinite(completedLessons)
              ? completedLessons
              : 0,
            total_lessons: Number.isFinite(totalLessons) ? totalLessons : 0,
            classroom_names: Array.isArray(course.classroom_names)
              ? course.classroom_names
              : [],
            lesson_to_open: lessonToOpen
              ? {
                  id: String(lessonToOpen.id),
                  title: lessonToOpen.title || "Buka materi",
                  module_title: lessonToOpen.module_title || "",
                }
              : undefined,
            last_accessed_at:
              enrollment?.updated_at ||
              enrollment?.enrolled_at ||
              new Date().toISOString(),
          } as CourseProgress;
        })
        .filter((course: CourseProgress | null): course is CourseProgress =>
          Boolean(course),
        );

      const enrolledCourses = mappedCourses.length;
      const completedCourses = enrollments.filter(
        (enrollment: any) =>
          enrollment?.status === "completed" ||
          Number(enrollment?.progress || 0) >= 100,
      ).length;
      const inProgressCourses = Math.max(0, enrolledCourses - completedCourses);
      const totalLessonsCompleted = mappedCourses.reduce(
        (acc, course) => acc + course.completed_lessons,
        0,
      );
      setCourses(mappedCourses);
      setDeadlines([]);
      setStats({
        ...EMPTY_STATS,
        enrolled_courses: enrolledCourses,
        completed_courses: completedCourses,
        in_progress_courses: inProgressCourses,
        total_lessons_completed: totalLessonsCompleted,
      });
    } catch {
      setStats(EMPTY_STATS);
      setCourses([]);
      setDeadlines([]);
    } finally {
      setIsLoading(false);
    }
  };

  const getDaysUntilDue = (dueDate: string) => {
    const diff = new Date(dueDate).getTime() - Date.now();
    const days = Math.ceil(diff / (1000 * 60 * 60 * 24));
    if (days < 0) return `${Math.abs(days)} hari terlambat`;
    if (days === 0) return "Hari ini";
    if (days === 1) return "Besok";
    return `${days} hari lagi`;
  };

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Selamat Datang, {user?.name?.split(" ")[0]}
          </h1>
          <p className="text-muted-foreground">
            Lanjutkan pembelajaran Anda hari ini.
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/courses">
            <Button>
              <BookOpen className="h-4 w-4 mr-2" />
              Jelajahi Kursus
            </Button>
          </Link>
          <Link to="/ai-assistant">
            <Button variant="outline">
              <Brain className="h-4 w-4 mr-2" />
              AI Assistant
            </Button>
          </Link>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Kursus Aktif</CardTitle>
            <BookOpen className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data">
              {stats?.in_progress_courses}
            </div>
            <p className="text-xs text-muted-foreground">
              dari {stats?.enrolled_courses} terdaftar
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Pelajaran Selesai
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data">
              {stats?.total_lessons_completed}
            </div>
            <p className="text-xs text-muted-foreground">+5 minggu ini</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Quiz Diambil</CardTitle>
            <Target className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data">
              {stats?.total_quizzes_taken}
            </div>
            <p className="text-xs text-muted-foreground">
              Avg. score: {stats?.average_quiz_score.toFixed(1)}%
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Kursus Selesai
            </CardTitle>
            <Award className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data text-green-500">
              {stats?.completed_courses}
            </div>
            <p className="text-xs text-muted-foreground">
              {stats?.completed_courses
                ? "Kursus telah diselesaikan"
                : "Belum ada kursus selesai"}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Continue Learning */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <Play className="h-5 w-5" />
              Lanjutkan Belajar
            </h2>
            <Link
              to="/my-enrollments"
              className="text-sm text-primary hover:underline"
            >
              Lihat Semua
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {courses.map((course) => {
              const isComplete = course.progress_percentage >= 100;
              return (
                <CourseSummaryCard
                  key={course.id}
                  title={course.title}
                  description={course.description}
                  teacherName={course.teacher_name}
                  thumbnail={course.thumbnail}
                  classroomNames={course.classroom_names}
                  badge={
                    isComplete ? (
                      <Badge className="bg-emerald-100 text-emerald-800">
                        <CheckCircle2 className="mr-1 h-3 w-3" /> Selesai
                      </Badge>
                    ) : (
                      <Badge variant="secondary">Sedang dipelajari</Badge>
                    )
                  }
                  metrics={[
                    {
                      icon: <BookOpen className="h-4 w-4" />,
                      label: `${course.completed_lessons}/${course.total_lessons} materi`,
                    },
                  ]}
                  progress={course.progress_percentage}
                  actions={
                    <Button asChild className="w-full">
                      <Link
                        to={
                          course.lesson_to_open
                            ? `/learn/${course.id}/lesson/${course.lesson_to_open.id}`
                            : `/courses/${course.id}`
                        }
                      >
                        <Play className="mr-2 h-4 w-4" />
                        {isComplete ? "Pelajari Kembali" : "Lanjutkan Belajar"}
                      </Link>
                    </Button>
                  }
                />
              );
            })}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Deadlines */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Calendar className="h-5 w-5" />
                Deadline Mendatang
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {deadlines.map((deadline) => (
                <div
                  key={deadline.id}
                  className={`p-3 rounded-lg border ${
                    deadline.is_overdue
                      ? "bg-red-50 dark:bg-red-950/20 border-red-200"
                      : "bg-muted/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Badge
                        variant={
                          deadline.type === "quiz" ? "default" : "secondary"
                        }
                      >
                        {deadline.type === "quiz" ? "Quiz" : "Tugas"}
                      </Badge>
                      <p className="font-medium text-sm mt-1">
                        {deadline.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {deadline.course_title}
                      </p>
                    </div>
                    <span
                      className={`text-xs whitespace-nowrap ${
                        deadline.is_overdue
                          ? "text-red-500 font-medium"
                          : "text-muted-foreground"
                      }`}
                    >
                      {getDaysUntilDue(deadline.due_date)}
                    </span>
                  </div>
                </div>
              ))}
              {deadlines.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">
                  Tidak ada deadline mendatang
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
