import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import CourseSummaryCard from "@/components/courses/CourseSummaryCard";
import {
  Search,
  BookOpen,
  Trophy,
  PlayCircle,
  Target,
  ClipboardCheck,
} from "lucide-react";
import api from "@/lib/api";

interface Enrollment {
  id: string;
  course: {
    id: string;
    title: string;
    short_description?: string | null;
    description: string;
    category: string;
    thumbnail?: string;
    teacher_name: string;
    classroom_names: string[];
    department_name?: string | null;
    department_code?: string | null;
    grade_level_name?: string | null;
  };
  progress: number;
  completed_lessons: number;
  total_lessons: number;
  next_lesson?: {
    id: string;
    title: string;
    module_title?: string;
    type?: string;
  } | null;
  first_lesson?: {
    id: string;
    title: string;
    module_title?: string;
    type?: string;
  } | null;
  quiz_attempts_count: number;
  total_quizzes: number;
  assignment_submissions_count: number;
  total_assignments: number;
  last_accessed: string;
  status: "active" | "completed";
  enrolled_at: string;
}

export default function MyEnrollmentsPage() {
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("all");

  useEffect(() => {
    loadEnrollments();
  }, []);

  const safeNum = (value: unknown): number => {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  };

  const loadEnrollments = async () => {
    try {
      const response = await api.get("/my-enrollments");
      const raw = response.data?.data;
      const items = Array.isArray(raw) ? raw : raw?.data || [];

      const mapped: Enrollment[] = items.map((item: any) => {
        const course = item?.course || {};
        const categoryName =
          typeof course.category === "string"
            ? course.category
            : course.category?.name || "-";
        const teacherName = course.teacher_name || course.teacher?.name || "-";

        return {
          id: item.id,
          course: {
            id: course.id,
            title: course.title || "Kursus",
            short_description: course.short_description || null,
            description: course.description || "",
            category: categoryName,
            thumbnail: course.thumbnail || undefined,
            teacher_name: teacherName,
            classroom_names: Array.isArray(course.classroom_names)
              ? course.classroom_names.filter(Boolean)
              : course.classroom_name
                ? [course.classroom_name]
                : [],
            department_name:
              course.department_name || course.department?.name || null,
            department_code:
              course.department_code || course.department?.code || null,
            grade_level_name:
              course.grade_level_name || course.grade_level?.name || null,
          },
          progress: safeNum(item.progress),
          completed_lessons: safeNum(item.completed_lessons),
          total_lessons:
            safeNum(item.total_lessons) || safeNum(course.total_lessons),
          next_lesson: item.next_lesson || null,
          first_lesson: item.first_lesson || null,
          quiz_attempts_count: safeNum(item.quiz_attempts_count),
          total_quizzes: safeNum(item.total_quizzes),
          assignment_submissions_count: safeNum(item.assignment_submissions_count),
          total_assignments: safeNum(item.total_assignments),
          last_accessed: item.last_accessed || item.last_accessed_at || "",
          // Only status='completed' counts — a course archived as 'expired'
          // (academic year rollover while still incomplete) must not show as
          // done just because progress happened to be high at the time.
          status: item.status === "completed" ? "completed" : "active",
          enrolled_at: item.enrolled_at || "",
        };
      });

      setEnrollments(mapped);
    } catch {
      setEnrollments([]);
    } finally {
      setLoading(false);
    }
  };

  const filteredEnrollments = enrollments.filter((enrollment) => {
    const matchesSearch =
      enrollment.course.title
        .toLowerCase()
        .includes(searchQuery.toLowerCase()) ||
      enrollment.course.description
        .toLowerCase()
        .includes(searchQuery.toLowerCase());
    const matchesTab =
      activeTab === "all" ||
      (activeTab === "active" && enrollment.status === "active") ||
      (activeTab === "completed" && enrollment.status === "completed");
    return matchesSearch && matchesTab;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  const activeCount = enrollments.filter((e) => e.status === "active").length;
  const completedCount = enrollments.filter(
    (e) => e.status === "completed",
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Pembelajaran Saya</h1>
          <p className="text-muted-foreground">
            Kelola dan lanjutkan kursus yang Anda ikuti
          </p>
        </div>
        <Button asChild>
          <Link to="/courses">
            <BookOpen className="h-4 w-4 mr-2" />
            Jelajahi Kursus
          </Link>
        </Button>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold font-data">{enrollments.length}</div>
            <p className="text-sm text-muted-foreground">Total Kursus</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold font-data text-teal">
              {activeCount}
            </div>
            <p className="text-sm text-muted-foreground">Sedang Dipelajari</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold font-data text-green-600">
              {completedCount}
            </div>
            <p className="text-sm text-muted-foreground">Selesai</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Cari kursus..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="all">Semua ({enrollments.length})</TabsTrigger>
          <TabsTrigger value="active">
            Sedang Dipelajari ({activeCount})
          </TabsTrigger>
          <TabsTrigger value="completed">
            Selesai ({completedCount})
          </TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="mt-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredEnrollments.map((enrollment) => (
              <CourseSummaryCard
                key={enrollment.id}
                title={enrollment.course.title}
                teacherName={enrollment.course.teacher_name}
                description={
                  enrollment.course.short_description ||
                  enrollment.course.description
                }
                thumbnail={enrollment.course.thumbnail}
                classroomNames={enrollment.course.classroom_names}
                badge={
                  enrollment.status === "completed" ? (
                    <Badge className="bg-green-100 text-green-800">
                      <Trophy className="mr-1 h-3 w-3" />
                      Selesai
                    </Badge>
                  ) : (
                    <Badge className="bg-teal/10 text-teal">
                      <PlayCircle className="mr-1 h-3 w-3" />
                      Sedang Belajar
                    </Badge>
                  )
                }
                metrics={[
                  {
                    icon: <BookOpen className="h-4 w-4" />,
                    label: `${safeNum(enrollment.completed_lessons)}/${safeNum(enrollment.total_lessons)} materi`,
                  },
                  {
                    icon: <Target className="h-4 w-4" />,
                    label: `${safeNum(enrollment.quiz_attempts_count)}/${safeNum(enrollment.total_quizzes)} quiz dikerjakan`,
                  },
                  {
                    icon: <ClipboardCheck className="h-4 w-4" />,
                    label: `${safeNum(enrollment.assignment_submissions_count)}/${safeNum(enrollment.total_assignments)} tugas dikerjakan`,
                  },
                ]}
                progress={enrollment.progress}
                actions={
                  <Button asChild className="w-full">
                    <Link
                      to={
                        (enrollment.next_lesson || enrollment.first_lesson)?.id
                          ? `/learn/${enrollment.course.id}/lesson/${(enrollment.next_lesson || enrollment.first_lesson)?.id}`
                          : `/courses/${enrollment.course.id}`
                      }
                    >
                      {enrollment.status === "completed" ? (
                        <>
                          <BookOpen className="h-4 w-4 mr-2" />
                          {enrollment.first_lesson
                            ? "Pelajari Kembali"
                            : "Lihat Kursus"}
                        </>
                      ) : (
                        <>
                          <PlayCircle className="h-4 w-4 mr-2" />
                          {enrollment.next_lesson || enrollment.first_lesson
                            ? "Lanjutkan Belajar"
                            : "Lihat Kursus"}
                        </>
                      )}
                    </Link>
                  </Button>
                }
              />
            ))}
          </div>

          {filteredEnrollments.length === 0 && (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">
                {searchQuery ? (
                  <p>Tidak ada kursus yang sesuai dengan pencarian</p>
                ) : (
                  <div>
                    <p className="mb-4">
                      {activeTab === "completed"
                        ? "Belum ada kursus yang selesai"
                        : activeTab === "active"
                          ? "Tidak ada kursus yang sedang dipelajari"
                          : "Anda belum mengikuti kursus apapun"}
                    </p>
                    <Button asChild>
                      <Link to="/courses">
                        <BookOpen className="h-4 w-4 mr-2" />
                        Jelajahi Kursus
                      </Link>
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
