import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Skeleton,
  StatsCardSkeleton,
  ListSkeleton,
} from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  BookOpen,
  Users,
  Clock,
  TrendingUp,
  Plus,
  Eye,
  Edit,
  BarChart3,
  FileText,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Award,
  ClipboardList,
  MessageSquare,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import api from "@/lib/api";
import { getMediaUrl } from "@/lib/media";
import { useToast } from "@/hooks/useToast";

interface TeacherStats {
  total_courses: number;
  published_courses: number;
  draft_courses: number;
  total_students: number;
  total_lessons: number;
  total_quizzes: number;
  total_assignments: number;
  pending_submissions: number;
  pending_quiz_reviews: number;
}

interface CourseOverview {
  id: string;
  title: string;
  description?: string;
  status: "draft" | "published" | "archived";
  thumbnail?: string;
  category_name?: string;
  department_name?: string;
  department_code?: string;
  grade_level_name?: string;
  classroom_name?: string;
  classroom_names?: string[];
  enrolled_count: number;
  average_progress: number;
  pending_submissions: number;
  created_at: string;
  updated_at: string;
}

interface RecentActivity {
  id: string;
  type: "enrollment" | "submission" | "quiz_attempt" | "review" | "question";
  message: string;
  course_title: string;
  student_name: string;
  created_at: string;
}

const EMPTY_STATS: TeacherStats = {
  total_courses: 0,
  published_courses: 0,
  draft_courses: 0,
  total_students: 0,
  total_lessons: 0,
  total_quizzes: 0,
  total_assignments: 0,
  pending_submissions: 0,
  pending_quiz_reviews: 0,
};

export default function TeacherDashboardPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [stats, setStats] = useState<TeacherStats>(EMPTY_STATS);
  const [courses, setCourses] = useState<CourseOverview[]>([]);
  const [activities, setActivities] = useState<RecentActivity[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  useEffect(() => {
    const syncLegacyQuizOnce = async () => {
      const syncKey = `legacy-quiz-sync:v2:${user?.id || "unknown"}`;
      if (localStorage.getItem(syncKey) === "done") {
        return;
      }

      try {
        const res = await api.post("/teacher/quiz-lessons/sync");
        const payload = res.data?.data || {};
        const synced = Number(payload.synced || 0);

        localStorage.setItem(syncKey, "done");

        if (synced > 0) {
          toast({
            title: "Kuis Lama Tersinkron",
            description: `${synced} lesson kuis lama berhasil dimigrasikan ke mode tersimpan.`,
          });
        }
      } catch {
        // Silent fail: this sync is best-effort and can be retried later.
      }
    };

    syncLegacyQuizOnce();
  }, [user?.id]);

  const fetchDashboardData = async () => {
    setIsLoading(true);
    try {
      const [statsRes, coursesRes, activitiesRes] = await Promise.all([
        api.get("/teacher/stats"),
        api.get("/teacher/courses"),
        api.get("/teacher/activities"),
      ]);

      const statsData = statsRes.data?.data || {};
      setStats({
        ...EMPTY_STATS,
        ...statsData,
      });

      const coursesData = coursesRes.data?.data || [];
      setCourses(Array.isArray(coursesData) ? coursesData : []);

      const activitiesData = activitiesRes.data?.data || [];
      setActivities(Array.isArray(activitiesData) ? activitiesData : []);
    } catch {
      setStats(EMPTY_STATS);
      setCourses([]);
      setActivities([]);
    } finally {
      setIsLoading(false);
    }
  };

  const getActivityIcon = (type: string) => {
    switch (type) {
      case "enrollment":
        return <Users className="h-4 w-4 text-green-500" />;
      case "submission":
        return <FileText className="h-4 w-4 text-teal" />;
      case "quiz_attempt":
        return <CheckCircle2 className="h-4 w-4 text-purple-500" />;
      case "review":
        return <CheckCircle2 className="h-4 w-4 text-yellow-500" />;
      case "question":
        return <MessageSquare className="h-4 w-4 text-orange-500" />;
      default:
        return <AlertCircle className="h-4 w-4" />;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "published":
        return <Badge className="bg-green-500">Dipublikasikan</Badge>;
      case "draft":
        return <Badge variant="secondary">Draf</Badge>;
      case "archived":
        return <Badge variant="outline">Diarsipkan</Badge>;
      default:
        return <Badge>{status}</Badge>;
    }
  };

  const getCourseClassLabel = (course: CourseOverview) => {
    const classroomNames = Array.isArray(course.classroom_names)
      ? course.classroom_names.filter(Boolean)
      : [];

    if (classroomNames.length > 0) {
      return classroomNames.join(", ");
    }

    if (course.classroom_name) return course.classroom_name;

    return "Semua kelas";
  };

  const getCourseImage = (course: CourseOverview) =>
    getMediaUrl(course.thumbnail);

  const getTimeAgo = (date: string) => {
    const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (seconds < 60) return "Baru saja";
    if (seconds < 3600) return `${Math.floor(seconds / 60)} menit lalu`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)} jam lalu`;
    return `${Math.floor(seconds / 86400)} hari lalu`;
  };

  const publishedCourses = courses.filter((c) => c.status === "published");
  const draftCourses = courses.filter((c) => c.status === "draft");
  const archivedCourses = courses.filter((c) => c.status === "archived");
  const pendingAssignments = stats.pending_submissions ?? 0;
  const pendingQuizReviews = stats.pending_quiz_reviews ?? 0;
  const pendingReviewTotal = pendingAssignments + pendingQuizReviews;
  const hasPendingReviews = pendingReviewTotal > 0;
  const recentActivities = activities.slice(0, 5);
  const interactiveCardClass =
    "transition-all duration-200 hover:shadow-md hover:-translate-y-[1px]";
  const subtleActionClass =
    "transition-all duration-200 hover:-translate-y-[1px] hover:shadow-sm";

  const averageCourseProgress =
    courses.length > 0
      ? Math.round(
          courses.reduce((acc, item) => acc + item.average_progress, 0) /
            courses.length,
        )
      : 0;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard Guru</h1>
          <p className="text-muted-foreground">
            Selamat datang kembali, {user?.name}
          </p>
        </div>
        <div className="flex w-full md:w-auto flex-col sm:flex-row gap-2">
          <Button
            asChild
            variant={hasPendingReviews ? "default" : "outline"}
            className={`w-full sm:w-auto ${subtleActionClass}`}
          >
            <Link to="/teacher/review">
              <ClipboardList className="mr-2 h-4 w-4" />
              Pusat Review
              {hasPendingReviews && (
                <span className="ml-1 rounded-full bg-primary-foreground/15 px-2 py-0.5 text-xs">
                  {pendingReviewTotal}
                </span>
              )}
            </Link>
          </Button>
          <Button asChild className={`w-full sm:w-auto ${subtleActionClass}`}>
            <Link to="/teacher/courses/create">
              <Plus className="h-4 w-4 mr-2" />
              Buat Kursus Baru
            </Link>
          </Button>
        </div>
      </div>

      {/* Stats Grid */}
      {isLoading ? (
        <div className="grid gap-3 sm:gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <StatsCardSkeleton key={`stats-loading-${idx}`} />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card
            className={
              hasPendingReviews
                ? `border-orange-300 bg-orange-50/80 shadow-sm dark:bg-orange-950/20 ${interactiveCardClass}`
                : interactiveCardClass
            }
          >
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Perlu Direview
              </CardTitle>
              <ClipboardList
                className={`h-4 w-4 ${hasPendingReviews ? "text-orange-500" : "text-muted-foreground"}`}
              />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold font-data text-orange-500">
                {pendingReviewTotal}
              </div>
              <p className="text-xs text-muted-foreground">
                {hasPendingReviews
                  ? `${pendingAssignments} tugas, ${pendingQuizReviews} kuis`
                  : "Tidak ada antrean penilaian"}
              </p>
            </CardContent>
          </Card>

          <Card className={interactiveCardClass}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Total Kursus
              </CardTitle>
              <BookOpen className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold font-data">{stats?.total_courses}</div>
              <p className="text-xs text-muted-foreground">
                {stats?.published_courses} dipublikasikan,{" "}
                {stats?.draft_courses} draf
              </p>
            </CardContent>
          </Card>

          <Card className={interactiveCardClass}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Siswa</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold font-data">{stats?.total_students}</div>
              <p className="text-xs text-muted-foreground">
                Terdaftar di semua kursus
              </p>
            </CardContent>
          </Card>

          <Card className={interactiveCardClass}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Kemajuan Rata-rata
              </CardTitle>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold font-data">{averageCourseProgress}%</div>
              <p className="text-xs text-muted-foreground">
                Progres seluruh kursus
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Quick Stats */}
      {isLoading ? (
        <div className="grid gap-3 sm:gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <Card key={`quick-loading-${idx}`} className="bg-muted/50">
              <CardContent className="pt-4 space-y-3">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-8 w-12" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          <Card className={`bg-muted/50 ${interactiveCardClass}`}>
            <CardContent className="pt-3 sm:pt-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <FileText className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold font-data">{stats?.total_lessons}</p>
                  <p className="text-sm text-muted-foreground">Total Materi</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className={`bg-muted/50 ${interactiveCardClass}`}>
            <CardContent className="pt-3 sm:pt-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-100 dark:bg-purple-900/20 rounded-lg">
                  <CheckCircle2 className="h-5 w-5 text-purple-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold font-data">{stats?.total_quizzes}</p>
                  <p className="text-sm text-muted-foreground">Total Kuis</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className={`bg-muted/50 ${interactiveCardClass}`}>
            <CardContent className="pt-3 sm:pt-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-teal/10 rounded-lg">
                  <Award className="h-5 w-5 text-teal" />
                </div>
                <div>
                  <p className="text-2xl font-bold font-data">
                    {stats?.total_assignments}
                  </p>
                  <p className="text-sm text-muted-foreground">Total Tugas</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid gap-5 sm:gap-6 lg:grid-cols-3">
        {/* Course Overview */}
        <div className="order-2 lg:order-1 lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <BookOpen className="h-5 w-5" />
              Kursus Saya
            </h2>
            <Link
              to="/my-courses"
              className="text-sm text-primary hover:underline"
            >
              Lihat Semua
            </Link>
          </div>

          <Tabs defaultValue="published" className="w-full">
            <TabsList>
              <TabsTrigger value="published">
                Dipublikasikan ({stats?.published_courses})
              </TabsTrigger>
              <TabsTrigger value="draft">
                Draf ({stats?.draft_courses})
              </TabsTrigger>
              <TabsTrigger value="archived">
                Diarsipkan ({archivedCourses.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="published" className="mt-4">
              {isLoading && <ListSkeleton items={3} />}
              <div className="grid gap-4 md:grid-cols-2">
                {publishedCourses.map((course) => (
                  <Card
                    key={course.id}
                    className={`overflow-hidden ${interactiveCardClass}`}
                  >
                    <div className="aspect-video bg-muted">
                      {getCourseImage(course) ? (
                        <img
                          src={getCourseImage(course)}
                          alt={course.title}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center bg-muted text-muted-foreground">
                          <BookOpen className="h-10 w-10" />
                        </div>
                      )}
                    </div>
                    <CardContent className="space-y-4 p-4 sm:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {getStatusBadge(course.status)}
                            {course.pending_submissions > 0 && (
                              <Badge
                                variant="outline"
                                className="border-orange-500 text-orange-500"
                              >
                                {course.pending_submissions} tugas
                              </Badge>
                            )}
                          </div>
                          <div>
                            <h3 className="line-clamp-1 text-lg font-semibold">
                              {course.title}
                            </h3>
                            <p className="line-clamp-2 text-sm text-muted-foreground">
                              {course.description ||
                                "Belum ada deskripsi kursus."}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="text-sm">
                        <div className="min-w-0 rounded-md border bg-muted/20 px-3 py-2">
                          <p className="text-xs font-medium text-muted-foreground">
                            Kelas
                          </p>
                          <p className="break-words font-medium text-foreground">
                            {getCourseClassLabel(course)}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-sm">
                          <span className="inline-flex items-center gap-1 text-muted-foreground">
                            <Users className="h-4 w-4" />
                            {course.enrolled_count} siswa
                          </span>
                          <span className="font-medium">
                            {course.average_progress}% progres
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{
                              width: `${Math.min(100, Math.max(0, course.average_progress))}%`,
                            }}
                          />
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-3">
                        <Button asChild variant="outline" size="sm">
                          <Link to={`/teacher/courses/${course.id}/students`}>
                            <Eye className="mr-2 h-4 w-4" />
                            Siswa
                          </Link>
                        </Button>
                        <Button asChild variant="outline" size="sm">
                          <Link to={`/teacher/courses/${course.id}/edit`}>
                            <Edit className="mr-2 h-4 w-4" />
                            Edit
                          </Link>
                        </Button>
                        <Button asChild variant="outline" size="sm">
                          <Link to={`/teacher/courses/${course.id}/analytics`}>
                            <BarChart3 className="mr-2 h-4 w-4" />
                            Analitik
                          </Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              {!isLoading && publishedCourses.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  <BookOpen className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p className="font-medium text-foreground">
                    Belum ada kursus dipublikasikan
                  </p>
                  <p className="text-sm">
                    Publikasikan kursus draf agar siswa bisa mulai belajar.
                  </p>
                </div>
              )}
            </TabsContent>

            <TabsContent value="draft" className="mt-4">
              {isLoading && <ListSkeleton items={2} />}
              <div className="grid gap-4 md:grid-cols-2">
                {draftCourses.map((course) => (
                  <Card
                    key={course.id}
                    className={`overflow-hidden border-dashed ${interactiveCardClass}`}
                  >
                    <div className="aspect-video bg-muted/50">
                      {getCourseImage(course) ? (
                        <img
                          src={getCourseImage(course)}
                          alt={course.title}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center bg-muted/50 text-muted-foreground">
                          <BookOpen className="h-10 w-10" />
                        </div>
                      )}
                    </div>
                    <CardContent className="space-y-4 p-4 sm:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {getStatusBadge(course.status)}
                          </div>
                          <div>
                            <h3 className="line-clamp-1 text-lg font-semibold">
                              {course.title}
                            </h3>
                            <p className="line-clamp-2 text-sm text-muted-foreground">
                              {course.description ||
                                "Belum ada deskripsi kursus."}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="text-sm">
                        <div className="min-w-0 rounded-md border bg-muted/20 px-3 py-2">
                          <p className="text-xs font-medium text-muted-foreground">
                            Kelas
                          </p>
                          <p className="break-words font-medium text-foreground">
                            {getCourseClassLabel(course)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t pt-2">
                        <p className="text-xs text-muted-foreground">
                          Terakhir diubah {getTimeAgo(course.updated_at)}
                        </p>
                        <Button asChild size="sm">
                          <Link to={`/teacher/courses/${course.id}/edit`}>
                            <Edit className="mr-2 h-4 w-4" />
                            Lanjutkan
                          </Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              {!isLoading && draftCourses.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p className="font-medium text-foreground">
                    Tidak ada kursus draf
                  </p>
                  <p className="text-sm">
                    Mulai buat kursus baru untuk menyiapkan materi berikutnya.
                  </p>
                </div>
              )}
            </TabsContent>

            <TabsContent value="archived" className="mt-4">
              {isLoading && <ListSkeleton items={2} />}
              <div className="grid gap-4 md:grid-cols-2">
                {archivedCourses.map((course) => (
                  <Card
                    key={course.id}
                    className={`overflow-hidden opacity-75 ${interactiveCardClass}`}
                  >
                    <div className="aspect-video bg-muted/50">
                      {getCourseImage(course) ? (
                        <img
                          src={getCourseImage(course)}
                          alt={course.title}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center bg-muted/50 text-muted-foreground">
                          <BookOpen className="h-10 w-10" />
                        </div>
                      )}
                    </div>
                    <CardContent className="space-y-4 p-4 sm:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {getStatusBadge(course.status)}
                          </div>
                          <div>
                            <h3 className="line-clamp-1 text-lg font-semibold">
                              {course.title}
                            </h3>
                            <p className="line-clamp-2 text-sm text-muted-foreground">
                              {course.description ||
                                "Belum ada deskripsi kursus."}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="text-sm">
                        <div className="min-w-0 rounded-md border bg-muted/20 px-3 py-2">
                          <p className="text-xs font-medium text-muted-foreground">
                            Kelas
                          </p>
                          <p className="break-words font-medium text-foreground">
                            {getCourseClassLabel(course)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t pt-2">
                        <p className="text-xs text-muted-foreground">
                          Diarsipkan · {getTimeAgo(course.updated_at)}
                        </p>
                        <Button asChild size="sm" variant="outline">
                          <Link to={`/teacher/courses/${course.id}/edit`}>
                            <Edit className="mr-2 h-4 w-4" />
                            Lihat
                          </Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              {!isLoading && archivedCourses.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p className="font-medium text-foreground">
                    Tidak ada kursus diarsipkan
                  </p>
                  <p className="text-sm">
                    Kursus yang diarsipkan akan tampil di sini. Riwayat siswa dan nilai tetap terjaga.
                  </p>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>

        {/* Sidebar */}
        <div className="order-1 grid gap-6 lg:order-2">
          <Card className={`order-2 ${interactiveCardClass}`}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <BarChart3 className="h-5 w-5" />
                Analitik Pembelajaran
              </CardTitle>
              <CardDescription>
                Ringkasan performa seluruh kursus aktif.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">
                    Progress rata-rata
                  </span>
                  <span className="font-semibold">
                    {averageCourseProgress}%
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${averageCourseProgress}%` }}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Siswa/kursus</p>
                  <p className="mt-1 text-lg font-semibold">
                    {stats.total_courses > 0
                      ? (stats.total_students / stats.total_courses).toFixed(1)
                      : "0"}
                  </p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Konten</p>
                  <p className="mt-1 text-lg font-semibold">
                    {stats.total_lessons +
                      stats.total_quizzes +
                      stats.total_assignments}
                  </p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Kuis</p>
                  <p className="mt-1 text-lg font-semibold">
                    {stats.total_quizzes}
                  </p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Perlu review</p>
                  <p className="mt-1 text-lg font-semibold">
                    {pendingReviewTotal}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Review work belongs in the dedicated review center. */}
          <Card
            className={
              hasPendingReviews
                ? `order-1 border-orange-300 bg-orange-50/70 dark:bg-orange-950/20 ${interactiveCardClass}`
                : `order-1 ${interactiveCardClass}`
            }
          >
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <ClipboardList
                  className={`h-5 w-5 ${hasPendingReviews ? "text-orange-500" : ""}`}
                />
                Pusat Review
              </CardTitle>
              <CardDescription>
                Semua tugas dan kuis yang perlu tindakan guru tersedia di satu
                tempat.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {isLoading ? (
                <ListSkeleton items={2} />
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border bg-background/80 p-3">
                    <p className="text-xs text-muted-foreground">Tugas masuk</p>
                    <p className="mt-1 text-2xl font-semibold">
                      {pendingAssignments}
                    </p>
                  </div>
                  <div className="rounded-lg border bg-background/80 p-3">
                    <p className="text-xs text-muted-foreground">Kuis review</p>
                    <p className="mt-1 text-2xl font-semibold">
                      {pendingQuizReviews}
                    </p>
                  </div>
                </div>
              )}
              <Button
                asChild
                className={`w-full ${subtleActionClass}`}
                variant={hasPendingReviews ? "default" : "outline"}
              >
                <Link to="/teacher/review">
                  {hasPendingReviews
                    ? "Mulai Review"
                    : "Buka Pusat Review"}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>

          {/* Recent Activity */}
          <Card className={`order-3 ${interactiveCardClass}`}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Clock className="h-5 w-5" />
                Aktivitas Terbaru
              </CardTitle>
              <CardDescription>
                Ringkasan interaksi siswa terbaru di kelas Anda.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {isLoading && <ListSkeleton items={3} />}
              {recentActivities.map((activity) => (
                <div
                  key={activity.id}
                  className="flex items-start gap-3 border-b pb-3 last:border-0 last:pb-0"
                >
                  <div className="mt-0.5">{getActivityIcon(activity.type)}</div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm">
                      <span className="font-medium">
                        {activity.student_name}
                      </span>{" "}
                      {activity.message}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {activity.course_title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {getTimeAgo(activity.created_at)}
                    </p>
                  </div>
                </div>
              ))}
              {!isLoading && activities.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">
                  Belum ada aktivitas baru. Interaksi siswa akan muncul di sini.
                </p>
              )}
              {!isLoading && activities.length > recentActivities.length && (
                <p className="pt-1 text-xs text-muted-foreground">
                  Menampilkan {recentActivities.length} aktivitas terbaru.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
