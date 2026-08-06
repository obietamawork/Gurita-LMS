import { useState, useEffect } from "react";
import { useParams, useNavigate, Link, useLocation } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  BookOpen,
  Users,
  GraduationCap,
  FileText,
  Video,
  HelpCircle,
  ClipboardList,
  FileIcon,
  Play,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import api from "@/lib/api";
import { getMediaUrl } from "@/lib/media";

interface Lesson {
  id: string;
  title: string;
  type: string;
  duration_minutes?: number;
  order: number;
}

interface Module {
  id: string;
  title: string;
  description?: string;
  thumbnail?: string;
  is_published?: boolean;
  order: number;
  lessons: Lesson[];
}

interface CourseDetail {
  id: string;
  title: string;
  description: string;
  category?: { id: string; name: string };
  status: string;
  thumbnail?: string;
  students_count: number;
  modules_count: number;
  modules: Module[];
  teacher?: { id: string; name: string; avatar?: string; email?: string };
  is_enrolled?: boolean;
}

export default function CourseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, user } = useAuth();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [expandedModules, setExpandedModules] = useState<Set<string>>(
    new Set(),
  );
  const isAdmin = !!user?.roles?.includes("admin");
  const isTeacher = !!user?.roles?.includes("teacher");
  const isStudent = !!user?.roles?.includes("student");

  const toggleModule = (moduleId: string) => {
    setExpandedModules((prev) => {
      const next = new Set(prev);
      if (next.has(moduleId)) next.delete(moduleId);
      else next.add(moduleId);
      return next;
    });
  };

  useEffect(() => {
    loadCourse();
  }, [id]);

  const loadCourse = async () => {
    try {
      const response = await api.get(`/courses/${id}`);
      setCourse(response.data.data);
    } catch (e) {
      console.error("Failed to load course:", e);
    } finally {
      setLoading(false);
    }
  };

  const handleEnroll = async () => {
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    setEnrolling(true);
    try {
      await api.post(`/courses/${id}/enroll`);
      await loadCourse();
    } catch (e) {
      console.error("Failed to enroll:", e);
    } finally {
      setEnrolling(false);
    }
  };

  const getContentIcon = (type: string) => {
    switch (type) {
      case "video":
        return <Video className="h-4 w-4" />;
      case "quiz":
        return <HelpCircle className="h-4 w-4" />;
      case "assignment":
        return <ClipboardList className="h-4 w-4" />;
      case "pdf":
        return <FileIcon className="h-4 w-4" />;
      default:
        return <FileText className="h-4 w-4" />;
    }
  };

  const getContentLabel = (type: string) => {
    switch (type) {
      case "video":
        return "Video";
      case "quiz":
        return "Kuis";
      case "assignment":
        return "Tugas";
      case "pdf":
        return "Dokumen";
      default:
        return "Teks";
    }
  };

  const totalLessons = (course?.modules || []).reduce(
    (acc, m) => acc + (m.lessons?.length || 0),
    0,
  );

  const sortedModules = (course?.modules || [])
    .slice()
    .sort((a, b) => a.order - b.order);
  const firstLesson = sortedModules
    .flatMap((m) => (m.lessons || []).slice().sort((a, b) => a.order - b.order))
    .find((lesson) => !!lesson?.id);
  const isPublished = course?.status === "published";
  const canOpenLessons =
    isTeacher || isAdmin || (isStudent && isPublished && !!course?.is_enrolled);

  if (loading) {
    return (
      <div className="container py-8">
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="container py-8 text-center">
        <h1 className="text-2xl font-bold font-data mb-4">
          Mata Pelajaran Tidak Ditemukan
        </h1>
        <Button onClick={() => navigate("/courses")}>Kembali</Button>
      </div>
    );
  }

  const navigateBack = () => {
    // Prefer router history when there is at least one entry from this session.
    if (window.history.state && window.history.state.idx > 0) {
      navigate(-1);
      return;
    }
    // Otherwise send the user back to a role-appropriate course list.
    if (location.pathname.startsWith("/admin")) {
      navigate("/admin/courses");
      return;
    }
    navigate("/courses");
  };

  return (
    <div className="container py-8 space-y-6">
      {/* Back button */}
      <Button
        variant="ghost"
        size="sm"
        onClick={navigateBack}
        className="gap-2"
      >
        <ArrowLeft className="h-4 w-4" />
        Kembali ke Daftar Kursus
      </Button>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Course Header */}
          <div>
            {course.thumbnail ? (
              <div className="h-64 overflow-hidden rounded-lg mb-6">
                <img
                  src={getMediaUrl(course.thumbnail)}
                  alt={course.title}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div className="h-64 bg-gradient-to-br from-primary/20 to-primary/5 rounded-lg mb-6 flex items-center justify-center">
                <GraduationCap className="h-16 w-16 text-primary/40" />
              </div>
            )}

            <div className="flex items-center gap-2 mb-3">
              {course.category && (
                <Badge variant="secondary">{course.category.name}</Badge>
              )}
              {!isPublished && (
                <Badge variant="outline">Preview draft</Badge>
              )}
            </div>

            <h1 className="text-3xl font-bold mb-4">{course.title}</h1>

            {course.teacher && (
              <p className="text-muted-foreground mb-4">
                Pengajar:{" "}
                <span className="font-medium">{course.teacher.name}</span>
              </p>
            )}

            <p className="text-muted-foreground leading-relaxed">
              {course.description}
            </p>
          </div>

          {/* Modules & Lessons */}
          <Card>
            <CardHeader>
              <CardTitle>Konten Pembelajaran</CardTitle>
              <CardDescription>
                {(course.modules || []).length} modul &bull; {totalLessons}{" "}
                materi
              </CardDescription>
            </CardHeader>
            <CardContent>
              {(course.modules || []).length > 0 ? (
                <div className="space-y-2">
                  {sortedModules.map((mod, idx) => (
                    <div key={mod.id} className="border rounded-lg">
                      <button
                        type="button"
                        onClick={() => toggleModule(mod.id)}
                        className="flex items-center gap-3 w-full p-4 text-left hover:bg-muted/50 transition-colors"
                      >
                        {expandedModules.has(mod.id) ? (
                          <ChevronDown className="h-4 w-4 shrink-0" />
                        ) : (
                          <ChevronRight className="h-4 w-4 shrink-0" />
                        )}
                        <div className="h-14 w-20 shrink-0 overflow-hidden rounded-md border bg-muted">
                          {mod.thumbnail ? (
                            <img
                              src={getMediaUrl(mod.thumbnail)}
                              alt={mod.title}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center">
                              <BookOpen className="h-5 w-5 text-muted-foreground" />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline" className="shrink-0">
                              Modul {idx + 1}
                            </Badge>
                            {(isTeacher || isAdmin) && (
                              <Badge
                                variant={mod.is_published ? "default" : "outline"}
                              >
                                {mod.is_published ? "Published" : "Draft"}
                              </Badge>
                            )}
                          </div>
                          <p className="mt-1 font-medium">{mod.title}</p>
                          <p className="text-sm text-muted-foreground">
                            {(mod.lessons || []).length} materi
                          </p>
                        </div>
                      </button>
                      {expandedModules.has(mod.id) && (
                        <div className="px-4 pb-4">
                          {mod.description && (
                            <p className="text-sm text-muted-foreground mb-3 pl-8">
                              {mod.description}
                            </p>
                          )}
                          <div className="space-y-2 pl-8">
                            {(mod.lessons || [])
                              .sort((a, b) => a.order - b.order)
                              .map((lesson) => (
                                <button
                                  key={lesson.id}
                                  type="button"
                                  className={`flex items-center gap-3 p-2 rounded-md w-full text-left ${
                                    canOpenLessons
                                      ? "hover:bg-muted/50"
                                      : "opacity-90 cursor-default"
                                  }`}
                                  onClick={() => {
                                    if (!canOpenLessons) return;
                                    navigate(
                                      `/learn/${course.id}/lesson/${lesson.id}`,
                                    );
                                  }}
                                  disabled={!canOpenLessons}
                                >
                                  {getContentIcon(lesson.type)}
                                  <span className="flex-1 text-sm">
                                    {lesson.title}
                                  </span>
                                  <Badge
                                    variant="secondary"
                                    className="text-xs"
                                  >
                                    {getContentLabel(lesson.type)}
                                  </Badge>
                                </button>
                              ))}
                            {(mod.lessons || []).length === 0 && (
                              <p className="text-sm text-muted-foreground">
                                Belum ada materi
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-center text-muted-foreground py-4">
                  Belum ada modul dalam mata pelajaran ini
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          <Card className="sticky top-20">
            <CardContent className="pt-6 space-y-4">
              {/* Stats */}
              <div className="space-y-3">
                <div className="flex items-center gap-3 text-sm">
                  <BookOpen className="h-5 w-5 text-muted-foreground" />
                  <span>{(course.modules || []).length} modul</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <FileText className="h-5 w-5 text-muted-foreground" />
                  <span>{totalLessons} materi</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Users className="h-5 w-5 text-muted-foreground" />
                  <span>
                    {Number(course.students_count) || 0} siswa terdaftar
                  </span>
                </div>
              </div>

              <hr />

              {/* Enroll / Continue button */}
              {course.is_enrolled ? (
                <Button asChild className="w-full" size="lg">
                  {isPublished && firstLesson ? (
                    <Link to={`/learn/${course.id}/lesson/${firstLesson.id}`}>
                      <Play className="h-4 w-4 mr-2" />
                      Lanjutkan Belajar
                    </Link>
                  ) : (
                    <span>Belum Dipublikasikan</span>
                  )}
                </Button>
              ) : isTeacher ? (
                <Button
                  variant="outline"
                  className="w-full"
                  size="lg"
                  onClick={() => navigate(`/teacher/courses/${course.id}/edit`)}
                >
                  Kelola Mata Pelajaran
                </Button>
              ) : isAdmin ? (
                <Button variant="outline" className="w-full" size="lg" disabled>
                  Mode Preview Admin
                </Button>
              ) : (
                <Button
                  className="w-full"
                  size="lg"
                  onClick={handleEnroll}
                  disabled={enrolling || !isPublished}
                >
                  {!isPublished
                    ? "Belum Dipublikasikan"
                    : enrolling
                      ? "Mendaftar..."
                      : "Daftar Mata Pelajaran"}
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
