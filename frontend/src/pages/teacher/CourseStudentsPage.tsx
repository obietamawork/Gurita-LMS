import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import {
  ArrowLeft,
  Search,
  MoreHorizontal,
  UserX,
  Download,
  Trophy,
  Clock,
  CheckCircle2,
  Plus,
  Loader2,
} from "lucide-react";
import { useToast } from "@/hooks/useToast";
import api from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { UserAvatar } from "@/components/ui/avatar";
import { getMediaUrl } from "@/lib/media";

interface QuizDetail {
  quiz_id: string;
  quiz_title: string;
  lesson_title?: string;
  module_title?: string;
  latest_attempt_id?: string;
  latest_score: number;
  best_score: number;
  status: string;
  attempts_count: number;
  submitted_at?: string;
  teacher_review_required?: boolean;
}

interface Student {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  enrolledAt: string;
  progress: number;
  completedLessons: number;
  totalLessons: number;
  quizAverage: number;
  quizDetails: QuizDetail[];
  lastActivity: string;
  status: "active" | "inactive" | "completed";
}

interface CourseInfo {
  id: string;
  title: string;
  totalStudents: number;
  totalLessons: number;
  teacherName?: string;
}

interface EnrollmentSummary {
  totalStudents: number;
  completedStudents: number;
  activeStudents: number;
  averageScore: number;
}

const safeNum = (val: unknown): number => {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
};

export default function CourseStudentsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [studentPickerQuery, setStudentPickerQuery] = useState("");
  const [course, setCourse] = useState<CourseInfo | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [availableStudents, setAvailableStudents] = useState<
    { id: string; name: string; email: string }[]
  >([]);
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [addingStudent, setAddingStudent] = useState(false);
  const [resultCount, setResultCount] = useState(0);
  const [summary, setSummary] = useState<EnrollmentSummary>({
    totalStudents: 0,
    completedStudents: 0,
    activeStudents: 0,
    averageScore: 0,
  });
  const { hasRole } = useAuth();
  const isAdmin = hasRole("admin");
  const canManageStudents = isAdmin || hasRole("teacher");

  useEffect(() => {
    loadCourseContext();
  }, [id]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      loadStudents(searchQuery, controller.signal);
    }, searchQuery ? 250 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [id, searchQuery]);

  const loadCourseContext = async () => {
    try {
      const [courseRes, availableStudentsRes] = await Promise.all([
        api.get(`/courses/${id}`),
        api.get(`/courses/${id}/available-students`),
      ]);

      const courseData = courseRes.data.data;
      setCourse({
        id: courseData.id,
        title: courseData.title,
        totalStudents: safeNum(courseData.students_count),
        totalLessons: safeNum(
          courseData.modules?.reduce(
            (acc: number, m: { lessons?: unknown[] }) =>
              acc + safeNum(m.lessons?.length),
            0,
          ),
        ),
        teacherName: courseData.teacher?.name || "-",
      });

      const allStudents = availableStudentsRes?.data?.data || [];
      setAvailableStudents(
        (Array.isArray(allStudents) ? allStudents : allStudents.data || []).map(
          (s: any) => ({ id: s.id, name: s.name, email: s.email }),
        ),
      );
    } catch {
      setCourse(null);
      setAvailableStudents([]);
      toast({
        title: "Gagal Memuat Data",
        description: "Data siswa kursus tidak dapat diambil dari server.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const loadStudents = async (query: string, signal?: AbortSignal) => {
    setStudentsLoading(true);
    try {
      const studentsRes = await api.get(`/courses/${id}/enrollments`, {
        params: {
          per_page: 100,
          search: query.trim() || undefined,
        },
        signal,
      });
      const enrollments = studentsRes.data.data || [];
      const mappedStudents: Student[] = (
        Array.isArray(enrollments) ? enrollments : enrollments.data || []
      ).map(
        (enrollment: {
          id: string;
          user?: { id: string; name: string; email: string; avatar?: string };
          enrolled_at?: string;
          progress?: number;
          completed_lessons?: number;
          total_lessons?: number;
          quiz_average?: number;
          quiz_details?: unknown[];
          status?: string;
          last_accessed_at?: string;
        }) => ({
          id: enrollment.id,
          name: enrollment.user?.name || "Siswa",
          email: enrollment.user?.email || "",
          avatar: enrollment.user?.avatar,
          enrolledAt: enrollment.enrolled_at || "",
          progress: safeNum(enrollment.progress),
          completedLessons: safeNum(enrollment.completed_lessons),
          totalLessons: safeNum(enrollment.total_lessons),
          quizAverage: safeNum(enrollment.quiz_average),
          quizDetails: Array.isArray(enrollment.quiz_details)
            ? enrollment.quiz_details.map((quiz: any) => ({
                quiz_id: quiz.quiz_id,
                quiz_title: quiz.quiz_title || "Quiz",
                lesson_title: quiz.lesson_title,
                module_title: quiz.module_title,
                latest_attempt_id: quiz.latest_attempt_id,
                latest_score: safeNum(quiz.latest_score),
                best_score: safeNum(quiz.best_score),
                status: quiz.status || "-",
                attempts_count: safeNum(quiz.attempts_count),
                submitted_at: quiz.submitted_at,
                teacher_review_required: Boolean(quiz.teacher_review_required),
              }))
            : [],
          lastActivity:
            enrollment.last_accessed_at || enrollment.enrolled_at || "",
          status: (enrollment.status === "completed"
            ? "completed"
            : enrollment.status === "suspended"
              ? "inactive"
              : "active") as Student["status"],
        }),
      );

      const responseSummary = studentsRes.data.meta?.summary;
      setStudents(mappedStudents);
      setResultCount(safeNum(studentsRes.data.meta?.total));
      setSummary({
        totalStudents: safeNum(responseSummary?.total_students),
        completedStudents: safeNum(responseSummary?.completed_students),
        activeStudents: safeNum(responseSummary?.active_students),
        averageScore: safeNum(responseSummary?.average_score),
      });
    } catch (error: any) {
      if (
        signal?.aborted ||
        error?.code === "ERR_CANCELED" ||
        error?.errorCode === "REQUEST_CANCELED"
      ) {
        return;
      }
      setStudents([]);
      setResultCount(0);
      toast({
        title: "Gagal Memuat Siswa",
        description: "Daftar siswa kursus tidak dapat diambil dari server.",
        variant: "destructive",
      });
    } finally {
      if (!signal?.aborted) setStudentsLoading(false);
    }
  };

  const filteredAvailableStudents = availableStudents.filter((student) => {
    const q = studentPickerQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      student.name.toLowerCase().includes(q) ||
      student.email.toLowerCase().includes(q)
    );
  });

  const selectedStudent = availableStudents.find(
    (student) => student.id === selectedStudentId,
  );

  const handleRemoveStudent = (studentId: string) => {
    if (!canManageStudents || !id) {
      toast({
        title: "Akses terbatas",
        description: "Anda tidak memiliki akses untuk menghapus siswa.",
      });
      return;
    }

    const doRemove = async () => {
      try {
        await api.delete(`/courses/${id}/enrollments/${studentId}`);
        setStudents((prev) => prev.filter((s) => s.id !== studentId));
        await Promise.all([loadCourseContext(), loadStudents(searchQuery)]);
        toast({
          title: "Berhasil",
          description: "Siswa berhasil dihapus dari kursus.",
        });
      } catch (error: any) {
        toast({
          title: "Gagal",
          description:
            error.response?.data?.message ||
            "Tidak dapat menghapus siswa dari kursus.",
          variant: "destructive",
        });
      }
    };

    doRemove();
  };

  const handleAddStudent = async () => {
    if (!canManageStudents || !id || !selectedStudentId) return;

    setAddingStudent(true);
    try {
      await api.post(`/courses/${id}/enrollments`, {
        student_id: selectedStudentId,
      });

      setSelectedStudentId("");
      setStudentPickerQuery("");
      await Promise.all([loadCourseContext(), loadStudents(searchQuery)]);
      toast({
        title: "Berhasil",
        description: "Siswa berhasil ditambahkan ke kursus.",
      });
    } catch (error: any) {
      toast({
        title: "Gagal",
        description:
          error.response?.data?.message ||
          "Tidak dapat menambahkan siswa ke kursus.",
        variant: "destructive",
      });
    } finally {
      setAddingStudent(false);
    }
  };

  const handleExportData = () => {
    const csvContent = [
      ["Nama", "Email", "Progress", "Nilai Rata-rata", "Status"],
      ...students.map((s) => [
        s.name,
        s.email,
        `${s.progress}%`,
        s.quizAverage,
        s.status,
      ]),
    ]
      .map((row) => row.join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `students-${course?.title || "course"}.csv`;
    a.click();

    toast({
      title: "Berhasil",
      description: "Data siswa berhasil diexport",
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "completed":
        return (
          <Badge className="bg-green-100 text-green-800">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Selesai
          </Badge>
        );
      case "inactive":
        return (
          <Badge variant="secondary">
            <Clock className="h-3 w-3 mr-1" />
            Tidak Aktif
          </Badge>
        );
      default:
        return (
          <Badge className="bg-teal/10 text-teal">
            <Trophy className="h-3 w-3 mr-1" />
            Aktif
          </Badge>
        );
    }
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return "-";
    return new Date(dateString).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const getQuizScoreColor = (score: number) => {
    if (score >= 80) return "text-green-600";
    if (score >= 60) return "text-yellow-600";
    return "text-red-600";
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold">Siswa Kursus</h1>
            <p className="text-muted-foreground">
              {course?.title}
              {course?.teacherName ? ` · Guru: ${course.teacherName}` : ""}
            </p>
          </div>
        </div>
        <Button variant="outline" onClick={handleExportData}>
          <Download className="h-4 w-4 mr-2" />
          Export CSV
        </Button>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold font-data">{summary.totalStudents}</div>
            <p className="text-sm text-muted-foreground">Total Siswa</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold font-data text-green-600">
              {summary.completedStudents}
            </div>
            <p className="text-sm text-muted-foreground">Selesai</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold font-data text-teal">
              {summary.activeStudents}
            </div>
            <p className="text-sm text-muted-foreground">Sedang Belajar</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold font-data">
              {summary.averageScore}
            </div>
            <p className="text-sm text-muted-foreground">Rata-rata Nilai</p>
          </CardContent>
        </Card>
      </div>

      {/* Students Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <CardTitle>Daftar Siswa</CardTitle>
              <CardDescription>
                {searchQuery.trim()
                  ? `${resultCount} hasil dari ${summary.totalStudents} siswa`
                  : `${summary.totalStudents} siswa terdaftar dalam kursus ini`}
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Cari siswa..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>
          {canManageStudents && (
            <div className="mt-4 grid gap-2 lg:grid-cols-[1fr_auto]">
              <div className="rounded-md border bg-background p-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Cari nama atau email siswa untuk ditambahkan"
                    value={studentPickerQuery}
                    onChange={(e) => {
                      setStudentPickerQuery(e.target.value);
                      setSelectedStudentId("");
                    }}
                    className="pl-9"
                  />
                </div>
                <div className="mt-2 max-h-56 overflow-auto rounded-md border">
                  {filteredAvailableStudents.length === 0 ? (
                    <p className="px-3 py-3 text-sm text-muted-foreground">
                      {studentPickerQuery.trim()
                        ? "Tidak ada siswa tersedia sesuai pencarian."
                        : "Semua siswa yang tersedia sudah terdaftar di kursus ini."}
                    </p>
                  ) : (
                    filteredAvailableStudents.slice(0, 50).map((student) => (
                      <button
                        key={student.id}
                        type="button"
                        onClick={() => {
                          setSelectedStudentId(student.id);
                          setStudentPickerQuery(
                            `${student.name} - ${student.email}`,
                          );
                        }}
                        className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted ${
                          selectedStudentId === student.id ? "bg-primary/10" : ""
                        }`}
                      >
                        <span>
                          <span className="font-medium">{student.name}</span>
                          <span className="block text-xs text-muted-foreground">
                            {student.email}
                          </span>
                        </span>
                        {selectedStudentId === student.id && (
                          <CheckCircle2 className="h-4 w-4 text-primary" />
                        )}
                      </button>
                    ))
                  )}
                </div>
                {selectedStudent && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Dipilih: {selectedStudent.name} ({selectedStudent.email})
                  </p>
                )}
              </div>
              <Button
                type="button"
                onClick={handleAddStudent}
                disabled={!selectedStudentId || addingStudent}
                className="h-11 self-start"
              >
                {addingStudent ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Siswa</TableHead>
                <TableHead>Progress</TableHead>
                <TableHead className="text-center">Nilai Kuis</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Terakhir Aktif</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {studentsLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-28 text-center">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-primary" />
                    <span className="mt-2 block text-sm text-muted-foreground">
                      Memuat siswa...
                    </span>
                  </TableCell>
                </TableRow>
              ) : students.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-28 text-center text-muted-foreground">
                    {searchQuery.trim()
                      ? "Tidak ada siswa yang cocok dengan pencarian."
                      : "Belum ada siswa di kursus ini."}
                  </TableCell>
                </TableRow>
              ) : students.map((student) => (
                <TableRow key={student.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <UserAvatar
                        name={student.name}
                        src={getMediaUrl(student.avatar)}
                        size="md"
                      />
                      <div>
                        <p className="font-medium">{student.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {student.email}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span>
                          {safeNum(student.completedLessons)}/
                          {safeNum(student.totalLessons)} materi
                        </span>
                        <span className="font-medium">
                          {safeNum(student.progress)}%
                        </span>
                      </div>
                      <Progress
                        value={safeNum(student.progress)}
                        className="h-2"
                      />
                    </div>
                  </TableCell>
                  <TableCell className="text-center">
                    <div className="space-y-1">
                      <span
                        className={`font-medium ${getQuizScoreColor(
                          safeNum(student.quizAverage),
                        )}`}
                      >
                        {safeNum(student.quizAverage)}
                      </span>
                      {student.quizDetails.length > 0 ? (
                        <details className="text-left">
                          <summary className="cursor-pointer text-xs text-primary hover:underline">
                            {student.quizDetails.length} quiz
                          </summary>
                          <div className="mt-2 min-w-64 space-y-2 rounded-md border bg-background p-2 text-xs shadow-sm">
                            {student.quizDetails.map((quiz) => (
                              <div
                                key={`${student.id}-${quiz.quiz_id}`}
                                className="rounded border p-2"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <p className="font-medium">
                                      {quiz.quiz_title}
                                    </p>
                                    <p className="text-muted-foreground">
                                      {quiz.module_title || "-"}
                                    </p>
                                  </div>
                                  <Badge variant="outline">
                                    {quiz.teacher_review_required
                                      ? "Review"
                                      : quiz.status}
                                  </Badge>
                                </div>
                                <div className="mt-2 grid grid-cols-3 gap-2 text-muted-foreground">
                                  <span>
                                    Terakhir:{" "}
                                    <b className={getQuizScoreColor(quiz.latest_score)}>
                                      {quiz.latest_score}
                                    </b>
                                  </span>
                                  <span>Terbaik: {quiz.best_score}</span>
                                  <span>{quiz.attempts_count} attempt</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </details>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          Belum ada attempt
                        </p>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>{getStatusBadge(student.status)}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDate(student.lastActivity)}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() => handleRemoveStudent(student.id)}
                        >
                          <UserX className="h-4 w-4 mr-2" />
                          Hapus dari Kursus
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

        </CardContent>
      </Card>
    </div>
  );
}
