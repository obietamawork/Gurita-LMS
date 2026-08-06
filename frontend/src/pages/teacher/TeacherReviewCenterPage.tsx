import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Edit,
  FileQuestion,
  FileText,
  MoreHorizontal,
  Search,
  Users,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import api from "@/lib/api";
import { getMediaUrl } from "@/lib/media";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/useToast";

interface ReviewCourse {
  id: string;
  title: string;
  description?: string;
  status: string;
  thumbnail?: string;
  department_name?: string;
  department_code?: string;
  grade_level_name?: string;
  classroom_name?: string;
  classroom_names?: string[];
  enrolled_count: number;
  modules_count: number;
}

interface StudentReviewStatus {
  student_id: string;
  student_name: string;
  status: string;
  completed_lesson?: boolean;
  score?: number | null;
  ai_score?: number | null;
  feedback?: string | null;
  content?: string | null;
  files?: Array<{ path?: string; name?: string }>;
  attempt_id?: string | null;
  submission_id?: string | null;
  teacher_review_required?: boolean;
  is_late?: boolean;
  late_days?: number;
  started_at?: string | null;
  submitted_at?: string | null;
  graded_at?: string | null;
  time_spent_seconds?: number | null;
}

interface ReviewItem {
  id: string;
  kind: "assignment" | "quiz";
  title: string;
  is_published: boolean;
  due_at?: string | null;
  available_from?: string | null;
  time_limit_minutes?: number | null;
  max_attempts?: number | null;
  allow_late_submission?: boolean;
  student_statuses: StudentReviewStatus[];
}

interface ReviewLesson {
  id: string;
  title: string;
  type: string;
  is_published: boolean;
  student_statuses: StudentReviewStatus[];
  review_items: ReviewItem[];
}

interface ReviewModule {
  id: string;
  title: string;
  is_published: boolean;
  lessons: ReviewLesson[];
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
  modules: ReviewModule[];
}

export default function TeacherReviewCenterPage() {
  const { toast } = useToast();
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [courses, setCourses] = useState<ReviewCourse[]>([]);
  const [overview, setOverview] = useState<ReviewOverview | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [courseQuery, setCourseQuery] = useState("");
  const [reviewQuery, setReviewQuery] = useState("");
  const [reviewMode, setReviewMode] = useState<"review" | "gradebook">(
    "review",
  );

  const fetchOverview = async (courseId?: string) => {
    setOverviewLoading(true);
    try {
      const params = courseId ? { course_id: courseId } : {};
      const response = await api.get("/teacher/review-overview", { params });
      const data = response.data?.data || {};
      const nextCourses = Array.isArray(data.courses) ? data.courses : [];

      setCourses(nextCourses);
      setOverview(data.overview || null);
    } catch {
      setCourses([]);
      setOverview(null);
      toast({
        title: "Gagal memuat overview kursus",
        description: "Ringkasan modul dan progres siswa belum tersedia.",
        variant: "destructive",
      });
    } finally {
      setOverviewLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview(selectedCourseId || undefined);
  }, [selectedCourseId]);

  const selectedCourse = useMemo(
    () => courses.find((course) => course.id === selectedCourseId) || null,
    [courses, selectedCourseId],
  );

  const filteredCourses = useMemo(() => {
    const q = courseQuery.trim().toLowerCase();
    if (!q) return courses;

    return courses.filter((course) =>
      [
        course.title,
        course.description || "",
        course.status,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [courses, courseQuery]);

  const formatStatus = (status: string) => {
    const labels: Record<string, string> = {
      not_submitted: "Belum mengumpulkan",
      submitted: "Menunggu nilai",
      graded: "Sudah dinilai",
      returned: "Dikembalikan",
      not_started: "Belum mulai",
      in_progress: "Sedang mengerjakan",
      completed: "Selesai",
      not_completed: "Belum selesai",
    };

    return labels[status] || status;
  };

  const statusVariant = (status: string) => {
    if (["graded", "completed"].includes(status)) return "default";
    if (["submitted", "in_progress"].includes(status)) return "secondary";
    return "outline";
  };

  const lessonTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      text: "Artikel",
      video: "Video",
      pdf: "PDF",
      quiz: "Quiz",
      assignment: "Tugas",
    };

    return labels[type] || type;
  };

  const getCourseClassLabel = (course: ReviewCourse) => {
    const classroomNames = Array.isArray(course.classroom_names)
      ? course.classroom_names.filter(Boolean)
      : [];

    if (classroomNames.length > 0) return classroomNames.join(", ");
    if (course.classroom_name) return course.classroom_name;

    return "Semua kelas";
  };

  const summaryTone = (label: string) => {
    if (label === "Tugas masuk") return "border-amber-200 bg-amber-50";
    if (label === "Quiz review") return "border-teal/30 bg-teal/10";
    return "bg-background";
  };

  const formatDateTime = (value?: string | null) => {
    if (!value) return "-";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "-";

    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  };

  const formatDuration = (seconds?: number | null) => {
    if (!seconds || seconds <= 0) return "-";
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    if (minutes <= 0) return `${remainingSeconds} detik`;
    if (remainingSeconds === 0) return `${minutes} menit`;
    return `${minutes} menit ${remainingSeconds} detik`;
  };

  const isRowLate = (item: ReviewItem, row: StudentReviewStatus) => {
    if (typeof row.is_late === "boolean" && row.is_late) return true;
    if (!item.due_at || !row.submitted_at) return false;

    const dueAt = new Date(item.due_at).getTime();
    const submittedAt = new Date(row.submitted_at).getTime();
    if (Number.isNaN(dueAt) || Number.isNaN(submittedAt)) return false;

    return submittedAt > dueAt;
  };

  const itemProgress = (item: ReviewItem) => {
    const completedStatuses = new Set([
      "submitted",
      "graded",
      "returned",
      "completed",
    ]);
    const done = item.student_statuses.filter((row) =>
      completedStatuses.has(row.status),
    ).length;

    return {
      done,
      total: item.student_statuses.length,
      graded: item.student_statuses.filter((row) => row.status === "graded")
        .length,
      late: item.student_statuses.filter((row) => isRowLate(item, row)).length,
    };
  };

  const visibleStudentRows = (item: ReviewItem) => {
    const q = reviewQuery.trim().toLowerCase();
    if (!q) return item.student_statuses;

    return item.student_statuses.filter((row) =>
      [
        row.student_name,
        formatStatus(row.status),
        row.score != null ? String(row.score) : "",
        row.ai_score != null ? String(row.ai_score) : "",
        row.submitted_at ? formatDateTime(row.submitted_at) : "",
        isRowLate(item, row) ? "terlambat" : "tepat waktu",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  };

  const reviewLessonsForModule = (module: ReviewModule) =>
    module.lessons
      .map((lesson) => ({
        ...lesson,
        review_items: lesson.review_items.filter((item) =>
          ["quiz", "assignment"].includes(item.kind),
        ),
      }))
      .filter((lesson) => lesson.review_items.length > 0);

  const gradebook = useMemo(() => {
    const assessments: Array<{
      id: string;
      title: string;
      moduleTitle: string;
      kind: "quiz" | "assignment";
    }> = [];
    const students = new Map<
      string,
      { id: string; name: string; scores: Map<string, number | null> }
    >();

    for (const module of overview?.modules || []) {
      for (const lesson of module.lessons) {
        for (const item of lesson.review_items) {
          assessments.push({
            id: item.id,
            title: item.title,
            moduleTitle: module.title,
            kind: item.kind,
          });

          for (const row of item.student_statuses) {
            if (!students.has(row.student_id)) {
              students.set(row.student_id, {
                id: row.student_id,
                name: row.student_name,
                scores: new Map(),
              });
            }
            students
              .get(row.student_id)
              ?.scores.set(item.id, row.score ?? row.ai_score ?? null);
          }
        }
      }
    }

    return {
      assessments,
      students: Array.from(students.values()).sort((a, b) =>
        a.name.localeCompare(b.name, "id"),
      ),
    };
  }, [overview]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold font-data tracking-tight sm:text-3xl">
            Pusat Review
          </h1>
          <p className="text-sm text-muted-foreground">
            Pilih kursus, buka modul, lalu review tugas atau quiz sesuai alur
            pembelajaran.
          </p>
        </div>
        <Link to="/teacher">
          <Button variant="outline">Kembali ke Dashboard</Button>
        </Link>
      </div>

      {!selectedCourseId && (
        <div className="space-y-3">
          <div className="relative max-w-xl">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Cari kursus untuk direview..."
              className="pl-9"
              value={courseQuery}
              onChange={(e) => setCourseQuery(e.target.value)}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredCourses.map((course) => (
              <Card
                key={course.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedCourseId(course.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setSelectedCourseId(course.id);
                  }
                }}
                className="overflow-hidden transition-colors hover:border-primary hover:bg-muted/20 focus-within:border-primary"
              >
                {course.thumbnail ? (
                  <div className="aspect-video overflow-hidden bg-muted">
                    <img
                      src={getMediaUrl(course.thumbnail)}
                      alt={course.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex aspect-video items-center justify-center bg-muted">
                    <BookOpen className="h-9 w-9 text-muted-foreground" />
                  </div>
                )}
                <div className="space-y-4 p-5">
                  <div className="flex items-center justify-between gap-3">
                    <Badge
                      className={
                        course.status === "published"
                          ? "bg-green-100 text-green-800"
                          : ""
                      }
                      variant={
                        course.status === "published" ? "default" : "outline"
                      }
                    >
                      {course.status === "published"
                        ? "Dipublikasikan"
                        : "Draf"}
                    </Badge>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={(event) => event.stopPropagation()}
                          aria-label={`Aksi ${course.title}`}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <DropdownMenuItem
                          onSelect={() => setSelectedCourseId(course.id)}
                        >
                          <ClipboardList className="mr-2 h-4 w-4" />
                          Buka Review
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem asChild>
                          <Link to={`/teacher/courses/${course.id}/edit`}>
                            <Edit className="mr-2 h-4 w-4" />
                            Kelola Kursus
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link to={`/teacher/courses/${course.id}/students`}>
                            <Users className="mr-2 h-4 w-4" />
                            Daftar Siswa
                          </Link>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <div>
                    <h2 className="line-clamp-1 text-lg font-semibold">
                      {course.title}
                    </h2>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                      {course.description || "Belum ada deskripsi kursus."}
                    </p>
                  </div>
                  <div className="text-sm">
                    <div className="min-w-0 rounded-md border bg-muted/20 px-3 py-2">
                      <p className="text-xs text-muted-foreground">Kelas</p>
                      <p className="break-words font-medium text-foreground">
                        {getCourseClassLabel(course)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-5 text-sm text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-4 w-4" />
                      {course.enrolled_count} siswa
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="h-4 w-4" />
                      {course.modules_count} modul
                    </span>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {filteredCourses.length === 0 && (
            <Card>
              <CardContent className="py-8 text-sm text-muted-foreground">
                Tidak ada kursus sesuai pencarian.
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {selectedCourseId && (
        <>
          <div className="flex flex-col gap-3 rounded-lg border bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Button
                type="button"
                variant="ghost"
                className="mb-2 h-auto px-0 text-muted-foreground hover:bg-transparent"
                onClick={() => {
                  setSelectedCourseId("");
                  setOverview(null);
                  setReviewQuery("");
                }}
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Kembali ke daftar kursus
              </Button>
              <h2 className="text-xl font-semibold">
                {selectedCourse?.title || "Review Kursus"}
              </h2>
              <p className="text-sm text-muted-foreground">
                {selectedCourse?.description ||
                  "Buka modul dan review progres siswa."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to={`/teacher/courses/${selectedCourseId}/edit`}>
                <Button variant="outline">
                  <Edit className="mr-2 h-4 w-4" />
                  Kelola Kursus
                </Button>
              </Link>
              <Link to={`/teacher/courses/${selectedCourseId}/students`}>
                <Button variant="outline">
                  <Users className="mr-2 h-4 w-4" />
                  Daftar Siswa
                </Button>
              </Link>
            </div>
          </div>

          <div className="flex w-fit rounded-lg border bg-muted/20 p-1">
            <Button
              type="button"
              size="sm"
              variant={reviewMode === "review" ? "default" : "ghost"}
              onClick={() => setReviewMode("review")}
            >
              <ClipboardList className="mr-2 h-4 w-4" />
              Review
            </Button>
            <Button
              type="button"
              size="sm"
              variant={reviewMode === "gradebook" ? "default" : "ghost"}
              onClick={() => setReviewMode("gradebook")}
            >
              <BookOpen className="mr-2 h-4 w-4" />
              Daftar Nilai
            </Button>
          </div>

          {reviewMode === "review" && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ClipboardList className="h-4 w-4" />
                  Daftar Penilaian
                </CardTitle>
                <CardDescription>
                  Buka modul, pilih kuis atau tugas, lalu cek daftar siswa dan
                  detail pengerjaan.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {overviewLoading && (
                  <p className="text-sm text-muted-foreground">
                    Memuat penilaian...
                  </p>
                )}

                {!overviewLoading && !overview && (
                  <p className="text-sm text-muted-foreground">
                    Belum ada kursus yang bisa direview.
                  </p>
                )}

                {overview && (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                      {[
                        ["Siswa", overview.summary.students],
                        ["Modul", overview.summary.modules],
                        ["Materi", overview.summary.lessons],
                        ["Tugas masuk", overview.summary.assignment_submitted],
                        ["Quiz review", overview.summary.quiz_needs_review],
                      ].map(([label, value]) => (
                        <div
                          key={label}
                          className={cn(
                            "rounded-md border p-4",
                            summaryTone(String(label)),
                          )}
                        >
                          <p className="text-xs font-medium text-muted-foreground">
                            {label}
                          </p>
                          <p className="mt-1 text-2xl font-semibold leading-none">
                            {value}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="sticky top-0 z-20 -mx-6 border-y bg-background/95 px-6 py-3 shadow-sm backdrop-blur">
                      <div className="relative max-w-xl">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          placeholder="Cari siswa, status, nilai, tanggal submit, atau terlambat..."
                          className="h-11 pl-9"
                          value={reviewQuery}
                          onChange={(event) =>
                            setReviewQuery(event.target.value)
                          }
                        />
                      </div>
                    </div>

                    <div className="space-y-4">
                      {overview.modules.map((module, moduleIndex) => {
                        const reviewLessons = reviewLessonsForModule(module);
                        const reviewItems = reviewLessons.flatMap(
                          (lesson) => lesson.review_items,
                        );
                        const completedCount = module.lessons.reduce(
                          (count, lesson) =>
                            count +
                            lesson.student_statuses.filter(
                              (row) => row.completed_lesson,
                            ).length,
                          0,
                        );
                        const totalRows = module.lessons.reduce(
                          (count, lesson) =>
                            count + lesson.student_statuses.length,
                          0,
                        );

                        return (
                          <details
                            key={module.id}
                            className="group overflow-hidden rounded-lg border bg-background shadow-sm"
                            open={moduleIndex === 0}
                          >
                            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 bg-muted/30 px-5 py-4 transition-colors hover:bg-muted/50">
                              <div className="flex items-start gap-3">
                                <ChevronDown className="mt-1 h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
                                <div>
                                  <p className="text-base font-semibold">
                                    {module.title}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {reviewLessons.length} materi penilaian -{" "}
                                    {reviewItems.length} item - {completedCount}
                                    /{totalRows} selesai
                                  </p>
                                </div>
                              </div>
                              {!module.is_published && (
                                <Badge variant="outline">Draft</Badge>
                              )}
                            </summary>

                            <div className="space-y-3 border-t p-4">
                              {reviewLessons.length === 0 && (
                                <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                                  Modul ini belum memiliki kuis atau tugas untuk
                                  dinilai.
                                </div>
                              )}

                              {reviewLessons.map((lesson) =>
                                lesson.review_items.map((item) => {
                                  const progress = itemProgress(item);
                                  const rows = visibleStudentRows(item);

                                  return (
                                    <details
                                      key={item.id}
                                      className="overflow-hidden rounded-lg border bg-background"
                                    >
                                      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 bg-muted/20 px-4 py-3 transition-colors hover:bg-muted/40">
                                        <div className="flex flex-wrap items-center gap-2">
                                          {item.kind === "quiz" ? (
                                            <FileQuestion className="h-4 w-4 text-teal" />
                                          ) : (
                                            <FileText className="h-4 w-4 text-amber-600" />
                                          )}
                                          <p className="text-sm font-semibold">
                                            {item.kind === "quiz"
                                              ? "Quiz"
                                              : "Tugas"}
                                            : {item.title}
                                          </p>
                                          <Badge variant="outline">
                                            {lesson.title}
                                          </Badge>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                          {!item.is_published && (
                                            <Badge variant="outline">
                                              Draft
                                            </Badge>
                                          )}
                                          <span>
                                            {progress.done}/{progress.total}{" "}
                                            mengerjakan
                                          </span>
                                          <span>{progress.graded} dinilai</span>
                                          {progress.late > 0 && (
                                            <Badge variant="destructive">
                                              {progress.late} terlambat
                                            </Badge>
                                          )}
                                        </div>
                                      </summary>

                                      <div className="border-t">
                                        <div className="grid gap-3 border-b bg-muted/10 px-4 py-3 text-xs text-muted-foreground md:grid-cols-4">
                                          <div>
                                            <span className="font-medium text-foreground">
                                              {lessonTypeLabel(item.kind)}
                                            </span>
                                          </div>
                                          <div>
                                            Deadline:{" "}
                                            {formatDateTime(item.due_at)}
                                          </div>
                                          <div>
                                            {item.kind === "quiz"
                                              ? `Batas waktu: ${
                                                  item.time_limit_minutes || "-"
                                                } menit`
                                              : item.allow_late_submission
                                                ? "Terlambat diizinkan"
                                                : "Terlambat tidak diizinkan"}
                                          </div>
                                          <div>
                                            Maks attempt:{" "}
                                            {item.max_attempts ?? "-"}
                                          </div>
                                        </div>

                                        <div className="divide-y">
                                          {rows.length === 0 && (
                                            <div className="px-4 py-6 text-sm text-muted-foreground">
                                              Tidak ada siswa sesuai pencarian.
                                            </div>
                                          )}
                                          {rows.map((row) => {
                                            const rowLate = isRowLate(
                                              item,
                                              row,
                                            );
                                            const detailPath =
                                              item.kind === "quiz" &&
                                              row.attempt_id
                                                ? `/teacher/quiz-attempts/${row.attempt_id}/review`
                                                : item.kind === "assignment" &&
                                                    row.submission_id
                                                  ? `/teacher/submissions/${row.submission_id}/review`
                                                  : "";

                                            return (
                                              <div
                                                key={`${item.id}-${row.student_id}`}
                                                className="grid gap-3 px-4 py-3 text-sm transition-colors hover:bg-muted/30 lg:grid-cols-[minmax(160px,1fr)_130px_110px_160px_minmax(220px,auto)] lg:items-center"
                                              >
                                                <div>
                                                  <p className="font-medium">
                                                    {row.student_name}
                                                  </p>
                                                  <p className="text-xs text-muted-foreground">
                                                    {row.completed_lesson
                                                      ? "Materi selesai"
                                                      : "Materi belum selesai"}
                                                  </p>
                                                </div>
                                                <Badge
                                                  className="w-fit"
                                                  variant={statusVariant(
                                                    row.status,
                                                  )}
                                                >
                                                  {formatStatus(row.status)}
                                                </Badge>
                                                <div className="text-muted-foreground">
                                                  <p>
                                                    Nilai {row.score ?? "Belum dinilai"}
                                                  </p>
                                                  <p className="text-xs">
                                                    AI {row.ai_score ?? "-"}
                                                  </p>
                                                </div>
                                                <div className="text-muted-foreground">
                                                  <p>
                                                    {row.submitted_at
                                                      ? formatDateTime(
                                                          row.submitted_at,
                                                        )
                                                      : "Belum submit"}
                                                  </p>
                                                  <p className="text-xs">
                                                    Durasi{" "}
                                                    {formatDuration(
                                                      row.time_spent_seconds,
                                                    )}
                                                  </p>
                                                </div>
                                                <div className="flex min-w-0 flex-wrap items-center gap-2 lg:justify-end">
                                                  {rowLate ? (
                                                    <Badge variant="destructive">
                                                      Terlambat
                                                    </Badge>
                                                  ) : (
                                                    <Badge variant="outline">
                                                      Tepat waktu
                                                    </Badge>
                                                  )}
                                                  {detailPath ? (
                                                    <Link
                                                      to={detailPath}
                                                      className="shrink-0"
                                                    >
                                                      <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                      >
                                                        Review
                                                      </Button>
                                                    </Link>
                                                  ) : (
                                                    <Button
                                                      type="button"
                                                      size="sm"
                                                      variant="outline"
                                                      disabled
                                                    >
                                                      Belum ada
                                                    </Button>
                                                  )}
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    </details>
                                  );
                                }),
                              )}
                            </div>
                          </details>
                        );
                      })}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}

          {reviewMode === "gradebook" && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BookOpen className="h-4 w-4" />
                  Daftar Nilai {selectedCourse?.title}
                </CardTitle>
                <CardDescription>
                  Kolom mengikuti urutan modul, kuis, dan tugas pada kursus.
                  Tanda “-” berarti siswa belum memiliki nilai.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {overviewLoading ? (
                  <p className="text-sm text-muted-foreground">
                    Memuat daftar nilai...
                  </p>
                ) : gradebook.assessments.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
                    Kursus ini belum memiliki kuis atau tugas.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border">
                    <Table className="min-w-max">
                      <TableHeader>
                        <TableRow>
                          <TableHead className="sticky left-0 z-20 min-w-56 bg-background">
                            Nama Siswa
                          </TableHead>
                          {gradebook.assessments.map((assessment) => (
                            <TableHead
                              key={assessment.id}
                              className="min-w-40 text-center"
                            >
                              <span className="block text-xs font-normal text-muted-foreground">
                                {assessment.moduleTitle}
                              </span>
                              <span className="block">
                                {assessment.kind === "quiz" ? "Quiz" : "Tugas"}{" "}
                                · {assessment.title}
                              </span>
                            </TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {gradebook.students.map((student) => (
                          <TableRow key={student.id}>
                            <TableCell className="sticky left-0 z-10 bg-background font-medium">
                              {student.name}
                            </TableCell>
                            {gradebook.assessments.map((assessment) => {
                              const score = student.scores.get(assessment.id);
                              return (
                                <TableCell
                                  key={assessment.id}
                                  className="text-center tabular-nums"
                                >
                                  {score == null ? "-" : score}
                                </TableCell>
                              );
                            })}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="h-4 w-4" />
                Catatan
              </CardTitle>
              <CardDescription>
                Review tugas tetap dilakukan guru. AI hanya memberi rekomendasi
                awal dan guru memegang keputusan akhir.
              </CardDescription>
            </CardHeader>
          </Card>
        </>
      )}
    </div>
  );
}
