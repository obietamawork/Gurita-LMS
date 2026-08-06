import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Edit,
  FileQuestion,
  FileText,
  TrendingUp,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import api from "@/lib/api";
import { getMediaUrl } from "@/lib/media";

interface CourseDetail {
  id: string;
  title: string;
  description?: string;
  thumbnail?: string;
  status: string;
  department?: { id: string; name: string; code?: string };
  grade_level?: { id: string; name: string };
  classroom?: { id: string; name: string };
  classrooms?: Array<{ id: string; name: string }>;
}

interface ReviewOverview {
  summary: {
    students: number;
    modules: number;
    lessons: number;
    assignment_submitted: number;
    assignment_graded: number;
    quiz_attempted: number;
    quiz_needs_review: number;
    quiz_graded: number;
  };
  modules: Array<{
    id: string;
    title: string;
    lessons: Array<{
      id: string;
      title: string;
      student_statuses: Array<{ completed_lesson?: boolean }>;
      review_items: Array<{
        id: string;
        kind: "quiz" | "assignment";
        title: string;
        student_statuses: Array<{ status: string; is_late?: boolean }>;
      }>;
    }>;
  }>;
}

export default function CourseAnalyticsPage() {
  const { id: courseId } = useParams<{ id: string }>();
  const [loading, setLoading] = useState(true);
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [overview, setOverview] = useState<ReviewOverview | null>(null);

  useEffect(() => {
    const fetchAnalytics = async () => {
      if (!courseId) return;

      setLoading(true);
      try {
        const [courseRes, overviewRes] = await Promise.all([
          api.get(`/courses/${courseId}`),
          api.get("/teacher/review-overview", {
            params: { course_id: courseId },
          }),
        ]);

        setCourse(courseRes.data?.data || null);
        setOverview(overviewRes.data?.data?.overview || null);
      } catch {
        setCourse(null);
        setOverview(null);
      } finally {
        setLoading(false);
      }
    };

    fetchAnalytics();
  }, [courseId]);

  const analytics = useMemo(() => {
    if (!overview) {
      return {
        completedRows: 0,
        totalRows: 0,
        progress: 0,
        reviewItems: 0,
        pendingRows: 0,
        lateRows: 0,
      };
    }

    const lessonRows = overview.modules.flatMap((module) =>
      module.lessons.flatMap((lesson) => lesson.student_statuses),
    );
    const reviewItems = overview.modules.flatMap((module) =>
      module.lessons.flatMap((lesson) => lesson.review_items),
    );
    const reviewRows = reviewItems.flatMap((item) => item.student_statuses);
    const completedRows = lessonRows.filter((row) => row.completed_lesson).length;

    return {
      completedRows,
      totalRows: lessonRows.length,
      progress:
        lessonRows.length > 0
          ? Math.round((completedRows / lessonRows.length) * 100)
          : 0,
      reviewItems: reviewItems.length,
      pendingRows: reviewRows.filter((row) =>
        ["submitted", "completed", "in_progress"].includes(row.status),
      ).length,
      lateRows: reviewRows.filter((row) => row.is_late).length,
    };
  }, [overview]);

  const classroomLabel = (() => {
    const names = Array.isArray(course?.classrooms)
      ? course.classrooms.map((classroom) => classroom.name).filter(Boolean)
      : [];
    if (names.length > 0) return names.join(", ");
    if (course?.classroom?.name) return course.classroom.name;
    return [course?.grade_level?.name, course?.department?.code || course?.department?.name]
      .filter(Boolean)
      .join(" ") || "Semua kelas";
  })();

  const scopeLabel = course?.department?.name || "Semua konsentrasi";
  const metricCards: Array<{
    label: string;
    value: string | number;
    icon: LucideIcon;
  }> = [
    { label: "Siswa", value: overview?.summary.students ?? 0, icon: Users },
    { label: "Progress", value: `${analytics.progress}%`, icon: TrendingUp },
    { label: "Item Review", value: analytics.reviewItems, icon: BarChart3 },
    { label: "Terlambat", value: analytics.lateRows, icon: FileText },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold font-data">Analitik Kursus</h1>
          <p className="text-muted-foreground text-sm">
            Ringkasan performa, target peserta, dan antrean review kursus.
          </p>
        </div>
        <Link to="/teacher">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Kembali ke Dashboard
          </Button>
        </Link>
      </div>

      {loading && (
        <Card>
          <CardContent className="py-8 text-sm text-muted-foreground">
            Memuat analitik kursus...
          </CardContent>
        </Card>
      )}

      {!loading && !course && (
        <Card>
          <CardContent className="py-8 text-sm text-muted-foreground">
            Analitik kursus belum dapat dimuat.
          </CardContent>
        </Card>
      )}

      {!loading && course && (
        <>
          <Card className="overflow-hidden">
            <div className="grid gap-0 lg:grid-cols-[360px_1fr]">
              <div className="aspect-video bg-muted lg:aspect-auto">
                {course.thumbnail ? (
                  <img
                    src={getMediaUrl(course.thumbnail)}
                    alt={course.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full min-h-56 items-center justify-center text-muted-foreground">
                    <BookOpen className="h-12 w-12" />
                  </div>
                )}
              </div>
              <CardContent className="space-y-5 p-6">
                <div className="space-y-2">
                  <Badge
                    className={
                      course.status === "published"
                        ? "bg-green-100 text-green-800"
                        : ""
                    }
                    variant={course.status === "published" ? "default" : "outline"}
                  >
                    {course.status === "published" ? "Dipublikasikan" : "Draf"}
                  </Badge>
                  <h2 className="text-2xl font-bold font-data">{course.title}</h2>
                  <p className="text-sm text-muted-foreground">
                    {course.description || "Belum ada deskripsi kursus."}
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-md border p-3">
                    <p className="text-xs text-muted-foreground">Kelas</p>
                    <p className="font-semibold">{classroomLabel}</p>
                  </div>
                  <div className="rounded-md border p-3">
                    <p className="text-xs text-muted-foreground">
                      Konsentrasi Keahlian
                    </p>
                    <p className="font-semibold">{scopeLabel}</p>
                  </div>
                  <div className="rounded-md border p-3">
                    <p className="text-xs text-muted-foreground">Tingkat</p>
                    <p className="font-semibold">
                      {course.grade_level?.name || "Semua tingkat"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link to={`/teacher/courses/${course.id}/students`}>
                    <Button variant="outline" size="sm">
                      <Users className="mr-2 h-4 w-4" />
                      Siswa
                    </Button>
                  </Link>
                  <Link to={`/teacher/courses/${course.id}/edit`}>
                    <Button size="sm">
                      <Edit className="mr-2 h-4 w-4" />
                      Edit Kursus
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </div>
          </Card>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {metricCards.map(({ label, value, icon: Icon }) => (
              <Card key={label}>
                <CardContent className="flex items-center justify-between p-5">
                  <div>
                    <p className="text-sm text-muted-foreground">{label}</p>
                    <p className="mt-1 text-2xl font-bold font-data">{value}</p>
                  </div>
                  <Icon className="h-5 w-5 text-muted-foreground" />
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5" />
                Progress Pembelajaran
              </CardTitle>
              <CardDescription>
                {analytics.completedRows}/{analytics.totalRows} progres materi
                siswa sudah selesai.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-3 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${analytics.progress}%` }}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Struktur Review</CardTitle>
              <CardDescription>
                Modul dan item penilaian yang menjadi sumber antrean guru.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(overview?.modules || []).map((module) => (
                <div key={module.id} className="rounded-lg border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold">{module.title}</p>
                      <p className="text-sm text-muted-foreground">
                        {module.lessons.length} materi
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {module.lessons
                        .flatMap((lesson) => lesson.review_items)
                        .map((item) => (
                          <Badge key={item.id} variant="outline">
                            {item.kind === "quiz" ? (
                              <FileQuestion className="mr-1 h-3 w-3" />
                            ) : (
                              <FileText className="mr-1 h-3 w-3" />
                            )}
                            {item.title}
                          </Badge>
                        ))}
                    </div>
                  </div>
                </div>
              ))}
              {(overview?.modules || []).length === 0 && (
                <p className="py-4 text-sm text-muted-foreground">
                  Belum ada modul analitik untuk kursus ini.
                </p>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
