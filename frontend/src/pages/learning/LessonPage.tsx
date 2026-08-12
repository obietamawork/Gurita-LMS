import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Clock,
  BookOpen,
  Video,
  FileText,
  Bot,
  ChevronRight,
  MessageSquareText,
} from "lucide-react";
import { useToast } from "@/hooks/useToast";
import { useAuth } from "@/contexts/AuthContext";
import api from "@/lib/api";
import { getMediaUrl } from "@/lib/media";

interface Lesson {
  id: string;
  title: string;
  content_type: "text" | "video" | "pdf" | "quiz" | "assignment" | "live";
  module_id: string;
  content: string;
  attachment?: string;
  resources?: {
    quiz_id?: string;
    quiz_settings?: {
      max_attempts?: number;
    };
    assignment_id?: string;
    quiz_questions?: Array<{
      question?: string;
      type?: "multiple_choice" | "true_false" | "essay";
      options?: string[];
      correct_answer?: string | number;
      points?: number;
    }>;
    assignment_data?: {
      instructions?: string;
      due_date?: string;
      max_score?: number;
    };
    article_image?: string;
    article_image_name?: string;
  };
  video_url?: string;
  duration_minutes: number;
  completed: boolean;
  order: number;
}

interface AssignmentInfo {
  id: string;
  lesson_id: string;
  title: string;
  description?: string;
  instructions?: string;
  due_date?: string;
  max_score?: number;
  allow_late_submission?: boolean;
  max_file_size_mb?: number;
  allowed_extensions?: string[];
}

interface AssignmentSubmission {
  id: string;
  text_content?: string;
  files?: Array<{ path?: string; name?: string }>;
  submitted_at?: string;
  score?: number;
  feedback?: string;
  status?: string;
  is_late?: boolean;
  late_days?: number;
  penalty_applied?: number;
}

interface Module {
  id: string;
  title: string;
  lessons: Array<{
    id: string;
    title: string;
    completed: boolean;
    order: number;
  }>;
}

interface Course {
  id: string;
  title: string;
  modules: Module[];
}

export default function LessonPage() {
  const { courseId, lessonId } = useParams<{
    courseId: string;
    lessonId: string;
  }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { hasRole } = useAuth();
  const [loading, setLoading] = useState(true);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [marking, setMarking] = useState(false);
  const [assignmentInfo, setAssignmentInfo] = useState<AssignmentInfo | null>(
    null,
  );
  const [assignmentSubmission, setAssignmentSubmission] =
    useState<AssignmentSubmission | null>(null);
  const [assignmentText, setAssignmentText] = useState("");
  const [assignmentFile, setAssignmentFile] = useState<File | null>(null);
  const [submittingAssignment, setSubmittingAssignment] = useState(false);
  const [documentPreviewFailed, setDocumentPreviewFailed] = useState(false);
  const [documentObjectUrl, setDocumentObjectUrl] = useState("");
  const [loadingDocument, setLoadingDocument] = useState(false);
  const [bootstrappingQuiz, setBootstrappingQuiz] = useState(false);

  const getLessonTypeLabel = (type: Lesson["content_type"]) => {
    switch (type) {
      case "video":
        return "Video";
      case "pdf":
        return "Dokumen";
      case "quiz":
        return "Kuis";
      case "assignment":
        return "Tugas";
      case "live":
        return "Live";
      default:
        return "Teks";
    }
  };

  useEffect(() => {
    loadData();
  }, [courseId, lessonId]);

  useEffect(() => {
    return () => {
      if (documentObjectUrl) {
        URL.revokeObjectURL(documentObjectUrl);
      }
    };
  }, [documentObjectUrl]);

  const toYouTubeEmbedUrl = (input?: string): string => {
    if (!input) return "";

    try {
      const url = new URL(input);
      const host = url.hostname.replace(/^www\./, "").toLowerCase();

      if (host === "youtu.be") {
        const videoId = url.pathname.replace("/", "");
        return videoId
          ? `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&iv_load_policy=3`
          : input;
      }

      if (host === "youtube.com" || host === "m.youtube.com") {
        if (url.pathname === "/watch") {
          const videoId = url.searchParams.get("v");
          return videoId
            ? `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&iv_load_policy=3`
            : input;
        }

        if (url.pathname.startsWith("/shorts/")) {
          const videoId = url.pathname.split("/")[2];
          return videoId
            ? `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&iv_load_policy=3`
            : input;
        }

        if (url.pathname.startsWith("/embed/")) {
          return input;
        }
      }
    } catch {
      return input;
    }

    return input;
  };

  const openProtectedFile = async (path?: string, fallbackName?: string) => {
    if (!path) return;

    try {
      const res = await api.get("/materials/view", {
        params: { path },
        responseType: "blob",
      });

      const contentType = String(
        res.headers["content-type"] || "application/octet-stream",
      );
      const objectUrl = URL.createObjectURL(
        new Blob([res.data], { type: contentType }),
      );

      const win = window.open(objectUrl, "_blank", "noopener,noreferrer");
      if (!win) {
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = fallbackName || "lampiran";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }

      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch {
      toast({
        title: "File tidak dapat dibuka",
        description: "Coba lagi beberapa saat lagi.",
        variant: "destructive",
      });
    }
  };

  const loadDocumentBlob = async (path?: string) => {
    if (!path) {
      setDocumentObjectUrl("");
      return;
    }

    setLoadingDocument(true);
    try {
      const res = await api.get("/materials/view", {
        params: { path },
        responseType: "blob",
      });
      const mimeType = String(res.headers["content-type"] || "application/pdf");
      const objectUrl = URL.createObjectURL(
        new Blob([res.data], { type: mimeType }),
      );
      setDocumentObjectUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return objectUrl;
      });
      setDocumentPreviewFailed(false);
    } catch {
      setDocumentObjectUrl("");
      setDocumentPreviewFailed(true);
    } finally {
      setLoadingDocument(false);
    }
  };

  const loadStudentAssignmentData = async (currentLessonId: string) => {
    if (!hasRole("student")) {
      setAssignmentInfo(null);
      setAssignmentSubmission(null);
      return;
    }

    try {
      const [infoRes, submissionRes] = await Promise.all([
        api.get(`/lessons/${currentLessonId}/assignment`),
        api.get(`/lessons/${currentLessonId}/assignment/my-submission`),
      ]);

      setAssignmentInfo(infoRes.data?.data || null);
      const submission = submissionRes.data?.data || null;
      setAssignmentSubmission(submission);
      setAssignmentText(submission?.text_content || "");
    } catch {
      setAssignmentInfo(null);
      setAssignmentSubmission(null);
      setAssignmentText("");
    }
  };

  const loadData = async () => {
    if (hasRole("admin") && !hasRole("teacher") && !hasRole("student")) {
      toast({
        title: "Mode preview admin",
        description:
          "Admin hanya dapat melihat ringkasan materi dari halaman kursus.",
      });
      navigate(`/courses/${courseId}`, { replace: true });
      setLoading(false);
      return;
    }

    try {
      const courseRes = await api.get(`/courses/${courseId}`);
      const courseData = courseRes.data.data;
      const modules = (courseData.modules || []).map((m: any) => ({
        ...m,
        lessons: (m.lessons || []).map((l: any) => ({
          id: l.id,
          title: l.title,
          completed: Boolean(l.completed),
          order: l.order,
        })),
      }));

      const allLessons = (courseData.modules || [])
        .slice()
        .sort((a: any, b: any) => (a.order || 0) - (b.order || 0))
        .flatMap((m: any) =>
          (m.lessons || [])
            .slice()
            .sort((a: any, b: any) => (a.order || 0) - (b.order || 0))
            .map((l: any) => ({ ...l, module_id: m.id })),
        );

      const isPlaceholderLessonId =
        lessonId === "continue" || lessonId === "review";
      let resolvedLessonId = lessonId;

      if (isPlaceholderLessonId) {
        resolvedLessonId = allLessons[0]?.id;
        if (resolvedLessonId) {
          navigate(`/learn/${courseId}/lesson/${resolvedLessonId}`, {
            replace: true,
          });
        }
      }

      const selectedLesson = allLessons.find(
        (l: any) => l.id === resolvedLessonId,
      );

      setCourse({
        id: courseData.id,
        title: courseData.title,
        modules,
      });

      if (selectedLesson) {
        setAssignmentFile(null);
        setDocumentPreviewFailed(false);

        setLesson({
          id: selectedLesson.id,
          module_id: selectedLesson.module_id,
          title: selectedLesson.title,
          content_type: selectedLesson.type || "text",
          content: selectedLesson.content || "",
          attachment: selectedLesson.attachment || undefined,
          resources: selectedLesson.resources || undefined,
          video_url: selectedLesson.video_url || undefined,
          duration_minutes: selectedLesson.duration_minutes || 0,
          completed: Boolean(selectedLesson.completed),
          order: selectedLesson.order || 1,
        });

        if (selectedLesson.type === "pdf" && selectedLesson.attachment) {
          await loadDocumentBlob(selectedLesson.attachment);
        } else {
          setDocumentObjectUrl("");
        }

        if (selectedLesson.type === "assignment") {
          await loadStudentAssignmentData(selectedLesson.id);
        } else {
          setAssignmentInfo(null);
          setAssignmentSubmission(null);
          setAssignmentText("");
        }
      } else {
        setLesson(null);
      }
    } catch {
      setLesson(null);
      setCourse(null);
    } finally {
      setLoading(false);
    }
  };

  const markAsComplete = async () => {
    if (!lesson) return;
    setMarking(true);

    try {
      await api.post(
        `/modules/${lesson.module_id}/lessons/${lesson.id}/complete`,
      );
      setLesson({ ...lesson, completed: true });
      setCourse((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          modules: prev.modules.map((m) => ({
            ...m,
            lessons: m.lessons.map((l) =>
              l.id === lesson.id ? { ...l, completed: true } : l,
            ),
          })),
        };
      });
      toast({
        title: "Berhasil",
        description: "Materi ditandai sebagai selesai",
      });
    } catch {
      toast({
        title: "Gagal",
        description: "Tidak dapat menandai materi sebagai selesai",
        variant: "destructive",
      });
    } finally {
      setMarking(false);
    }
  };

  const getAllLessons = () => {
    if (!course) return [];
    return course.modules.flatMap((m) => m.lessons);
  };

  const getCurrentLessonIndex = () => {
    const allLessons = getAllLessons();
    return allLessons.findIndex((l) => l.id === lessonId);
  };

  const getPrevLesson = () => {
    const allLessons = getAllLessons();
    const currentIndex = getCurrentLessonIndex();
    return currentIndex > 0 ? allLessons[currentIndex - 1] : null;
  };

  const getNextLesson = () => {
    const allLessons = getAllLessons();
    const currentIndex = getCurrentLessonIndex();
    return currentIndex < allLessons.length - 1
      ? allLessons[currentIndex + 1]
      : null;
  };

  const getProgress = () => {
    const allLessons = getAllLessons();
    if (allLessons.length === 0) return 0;
    const completed = allLessons.filter((l) => l.completed).length;
    return Math.round((completed / allLessons.length) * 100);
  };

  const canMarkComplete = hasRole("student");
  const embeddedVideoUrl = toYouTubeEmbedUrl(lesson?.video_url);
  const documentUrl = documentObjectUrl;
  const assignmentDueDate = assignmentInfo?.due_date
    ? new Date(assignmentInfo.due_date)
    : null;
  const isAssignmentOverdue =
    !!assignmentDueDate && assignmentDueDate.getTime() < Date.now();

  const bootstrapAndOpenQuiz = async () => {
    if (!lesson || !courseId) return;

    setBootstrappingQuiz(true);
    try {
      const res = await api.get(`/lessons/${lesson.id}/quiz/bootstrap`);
      const quizId = res.data?.data?.quiz_id;
      if (!quizId) {
        toast({
          title: "Kuis belum siap",
          description:
            "Soal kuis belum dapat dibuka. Coba simpan ulang materi kuis.",
          variant: "destructive",
        });
        return;
      }

      navigate(`/learn/${courseId}/quiz/${quizId}`);
    } catch (error: any) {
      toast({
        title: "Gagal membuka kuis",
        description:
          error?.response?.data?.message ||
          "Kuis tidak dapat dibuka saat ini. Coba beberapa saat lagi.",
        variant: "destructive",
      });
    } finally {
      setBootstrappingQuiz(false);
    }
  };

  const submitAssignment = async () => {
    if (!lesson || !hasRole("student")) return;

    if (assignmentFile && assignmentInfo) {
      const maxSizeBytes =
        (assignmentInfo.max_file_size_mb || 10) * 1024 * 1024;
      if (assignmentFile.size > maxSizeBytes) {
        toast({
          title: "File terlalu besar",
          description: `Maksimal ukuran file ${assignmentInfo.max_file_size_mb || 10}MB.`,
          variant: "destructive",
        });
        return;
      }

      const allowed = (assignmentInfo.allowed_extensions || []).map((ext) =>
        ext.toLowerCase().replace(/^\./, ""),
      );
      const currentExt =
        assignmentFile.name.split(".").pop()?.toLowerCase() || "";
      if (allowed.length > 0 && !allowed.includes(currentExt)) {
        toast({
          title: "Format file tidak didukung",
          description: `Gunakan file: ${(assignmentInfo.allowed_extensions || []).join(", ")}`,
          variant: "destructive",
        });
        return;
      }
    }

    if (!assignmentText.trim() && !assignmentFile) {
      toast({
        title: "Input belum lengkap",
        description: "Isi jawaban teks atau unggah file terlebih dahulu.",
        variant: "destructive",
      });
      return;
    }

    setSubmittingAssignment(true);
    try {
      const form = new FormData();
      if (assignmentText.trim())
        form.append("text_content", assignmentText.trim());
      if (assignmentFile) form.append("file", assignmentFile);

      const res = await api.post(
        `/lessons/${lesson.id}/assignment/submit`,
        form,
        {
          headers: { "Content-Type": "multipart/form-data" },
        },
      );

      setAssignmentSubmission(res.data?.data || null);
      setAssignmentFile(null);
      toast({
        title: "Berhasil",
        description: "Tugas berhasil dikumpulkan.",
      });
    } catch (error: any) {
      toast({
        title: "Gagal",
        description:
          error?.response?.data?.message || "Tidak dapat mengumpulkan tugas.",
        variant: "destructive",
      });
    } finally {
      setSubmittingAssignment(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!lesson || !course) {
    return <div>Materi tidak ditemukan</div>;
  }

  const prevLesson = getPrevLesson();
  const nextLesson = getNextLesson();

  return (
    <div className="flex gap-6">
      {/* Main Content */}
      <div className="flex-1 space-y-6">
        {/* Navigation */}
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Link
            to="/my-enrollments"
            className="hover:text-foreground transition-colors"
          >
            Kursus Saya
          </Link>
          <ChevronRight className="h-4 w-4" />
          <Link
            to={`/courses/${courseId}`}
            className="hover:text-foreground transition-colors"
          >
            {course?.title}
          </Link>
          <ChevronRight className="h-4 w-4" />
          <span className="text-foreground">{lesson?.title}</span>
        </div>

        {/* Lesson Content */}
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  {lesson?.content_type === "video" ? (
                    <Badge variant="secondary">
                      <Video className="h-3 w-3 mr-1" />
                      {getLessonTypeLabel(lesson.content_type)}
                    </Badge>
                  ) : (
                    <Badge variant="secondary">
                      <FileText className="h-3 w-3 mr-1" />
                      {getLessonTypeLabel(lesson.content_type)}
                    </Badge>
                  )}
                  <Badge variant="outline">
                    <Clock className="h-3 w-3 mr-1" />
                    {lesson?.duration_minutes} menit
                  </Badge>
                  {lesson?.completed && (
                    <Badge className="bg-green-100 text-green-800">
                      <CheckCircle className="h-3 w-3 mr-1" />
                      Selesai
                    </Badge>
                  )}
                </div>
                <CardTitle className="text-2xl">{lesson?.title}</CardTitle>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {lesson?.content_type === "video" && embeddedVideoUrl ? (
              <div className="aspect-video bg-black rounded-lg mb-6">
                <iframe
                  src={embeddedVideoUrl}
                  className="w-full h-full rounded-lg"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              </div>
            ) : null}

            {(lesson?.content_type === "text" ||
              lesson?.content_type === "video" ||
              lesson?.content_type === "live") && (
              <div className="space-y-5">
                {lesson.resources?.article_image && (
                  <img
                    src={getMediaUrl(lesson.resources.article_image)}
                    alt={lesson.resources.article_image_name || lesson.title}
                    className="aspect-video w-full rounded-lg border object-cover"
                  />
                )}
                <div className="prose prose-slate max-w-none dark:prose-invert">
                  <ReactMarkdown skipHtml>{lesson?.content || ""}</ReactMarkdown>
                </div>
              </div>
            )}

            {lesson?.content_type === "pdf" && (
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Dokumen tersedia untuk dipelajari.
                </p>
                {loadingDocument && (
                  <p className="text-sm text-muted-foreground">
                    Memuat dokumen...
                  </p>
                )}
                {documentUrl && !documentPreviewFailed ? (
                  <div className="border rounded-lg overflow-hidden bg-muted/20">
                    <iframe
                      src={`${documentUrl}#toolbar=1&navpanes=0&scrollbar=1`}
                      title={`Preview ${lesson.title}`}
                      className="w-full h-[480px]"
                      onError={() => setDocumentPreviewFailed(true)}
                    />
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {documentUrl
                      ? "Preview dokumen tidak tersedia di browser ini. Gunakan tombol Buka Dokumen."
                      : "Dokumen belum diunggah."}
                  </p>
                )}
                {documentUrl ? (
                  <Button asChild variant="outline">
                    <a href={documentUrl} target="_blank" rel="noreferrer">
                      Buka Dokumen
                    </a>
                  </Button>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Dokumen belum tersedia atau akses dokumen gagal.
                  </p>
                )}
              </div>
            )}

            {lesson?.content_type === "quiz" && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Kuis dibuka melalui halaman pengerjaan resmi agar kesempatan,
                  status, dan penilaian tersimpan di server.
                </p>
                {lesson.resources?.quiz_id ? (
                  <Button asChild>
                    <Link
                      to={`/learn/${courseId}/quiz/${lesson.resources.quiz_id}`}
                    >
                      Mulai Kuis
                    </Link>
                  </Button>
                ) : (
                  <div className="space-y-2">
                    <Button
                      type="button"
                      onClick={bootstrapAndOpenQuiz}
                      disabled={bootstrappingQuiz}
                    >
                      {bootstrappingQuiz
                        ? "Menyiapkan Kuis..."
                        : "Mulai Kuis (Tersimpan)"}
                    </Button>
                  </div>
                )}
              </div>
            )}

            {lesson?.content_type === "assignment" && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Tugas tersedia untuk dikumpulkan.
                </p>
                <div className="border rounded-lg p-4 space-y-3 bg-muted/20">
                  <div className="flex flex-wrap gap-2">
                    {assignmentDueDate && (
                      <Badge
                        variant={
                          isAssignmentOverdue ? "destructive" : "outline"
                        }
                      >
                        Deadline: {assignmentDueDate.toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}
                      </Badge>
                    )}
                    {assignmentInfo?.max_file_size_mb && (
                      <Badge variant="outline">
                        Maks file: {assignmentInfo.max_file_size_mb}MB
                      </Badge>
                    )}
                    {(assignmentInfo?.allowed_extensions || []).length > 0 && (
                      <Badge variant="outline">
                        Format:{" "}
                        {(assignmentInfo?.allowed_extensions || []).join(", ")}
                      </Badge>
                    )}
                  </div>

                  <p className="text-sm font-medium">Instruksi</p>
                  <div className="prose prose-slate prose-sm max-w-none dark:prose-invert text-muted-foreground">
                    <ReactMarkdown skipHtml>
                      {assignmentInfo?.instructions ||
                        lesson.resources?.assignment_data?.instructions ||
                        "Kumpulkan tugas sesuai arahan guru."}
                    </ReactMarkdown>
                  </div>

                  <Textarea
                    placeholder="Tulis jawaban tugas Anda di sini..."
                    value={assignmentText}
                    onChange={(e) => setAssignmentText(e.target.value)}
                  />

                  <Input
                    type="file"
                    onChange={(e) =>
                      setAssignmentFile(e.target.files?.[0] || null)
                    }
                  />

                  {assignmentFile && (
                    <p className="text-xs text-muted-foreground">
                      File dipilih: {assignmentFile.name}
                    </p>
                  )}

                  {assignmentSubmission?.submitted_at && (
                    <div className="space-y-2">
                      <p className="text-xs text-green-700">
                        Sudah dikumpulkan:{" "}
                        {new Date(
                          assignmentSubmission.submitted_at,
                        ).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}
                      </p>
                      {assignmentSubmission.is_late && (
                        <p className="text-xs text-amber-700">
                          Terlambat {assignmentSubmission.late_days || 0} hari.
                        </p>
                      )}
                      {(assignmentSubmission.files || []).length > 0 && (
                        <div className="space-y-1">
                          <p className="text-xs font-medium text-muted-foreground">
                            File terkumpul:
                          </p>
                          {(assignmentSubmission.files || []).map((f, idx) => (
                            <button
                              key={`${assignmentSubmission.id}-file-${idx}`}
                              type="button"
                              onClick={() =>
                                openProtectedFile(
                                  f.path,
                                  f.name || `Lampiran ${idx + 1}`,
                                )
                              }
                              className="block text-xs text-primary hover:underline text-left"
                            >
                              {f.name || `Lampiran ${idx + 1}`}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {assignmentSubmission &&
                    (assignmentSubmission.feedback ||
                      assignmentSubmission.score != null) && (
                      <div
                        className={`rounded-lg border p-4 ${
                          assignmentSubmission.status === "returned"
                            ? "border-amber-200 bg-amber-50 text-amber-950"
                            : "border-green-200 bg-green-50 text-green-950"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="flex items-center gap-2 font-semibold">
                              <MessageSquareText className="h-4 w-4" />
                              Feedback Guru
                            </p>
                            <p className="mt-1 text-xs opacity-80">
                              {assignmentSubmission.status === "returned"
                                ? "Tugas dikembalikan untuk diperbaiki dan dikumpulkan ulang."
                                : "Guru telah menyelesaikan penilaian tugas ini."}
                            </p>
                          </div>
                          {assignmentSubmission.score != null && (
                            <Badge variant="outline" className="bg-white">
                              Nilai: {assignmentSubmission.score}
                              {assignmentInfo?.max_score != null
                                ? ` / ${assignmentInfo.max_score}`
                                : ""}
                            </Badge>
                          )}
                        </div>
                        {assignmentSubmission.feedback && (
                          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">
                            {assignmentSubmission.feedback}
                          </p>
                        )}
                      </div>
                    )}

                  <Button
                    type="button"
                    onClick={submitAssignment}
                    disabled={submittingAssignment}
                  >
                    {submittingAssignment ? "Mengirim..." : "Kumpulkan Tugas"}
                  </Button>
                </div>
              </div>
            )}

            <Separator className="my-6" />

            {/* Actions */}
            <div className="flex items-center justify-between">
              <div className="flex gap-2">
                {prevLesson && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      navigate(`/learn/${courseId}/lesson/${prevLesson.id}`)
                    }
                  >
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Sebelumnya
                  </Button>
                )}
              </div>

              <div className="flex gap-2">
                {canMarkComplete && !lesson?.completed && (
                  <Button onClick={markAsComplete} disabled={marking}>
                    <CheckCircle className="h-4 w-4 mr-2" />
                    {marking ? "Menyimpan..." : "Tandai Selesai"}
                  </Button>
                )}
                {nextLesson && (
                  <Button
                    onClick={() =>
                      navigate(`/learn/${courseId}/lesson/${nextLesson.id}`)
                    }
                  >
                    Selanjutnya
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* AI Help */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Bot className="h-5 w-5" />
              Butuh Bantuan?
            </CardTitle>
            <CardDescription>
              Gunakan AI Assistant untuk membantu memahami materi ini
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" asChild>
              <Link to="/ai-assistant">
                Tanya AI tentang materi ini
                <ArrowRight className="h-4 w-4 ml-2" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Sidebar - Course Navigation */}
      <div className="hidden lg:block w-80">
        <Card className="sticky top-4">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <BookOpen className="h-5 w-5" />
              Daftar Materi
            </CardTitle>
            <CardDescription>Ikuti urutan materi pembelajaran.</CardDescription>
            <div className="flex items-center justify-between mt-2 text-sm text-muted-foreground">
              <span>Progress: {getProgress()}%</span>
            </div>
            <Progress value={getProgress()} className="mt-2" />
          </CardHeader>
          <CardContent className="space-y-4">
            {course?.modules.map((module) => (
              <div key={module.id}>
                <h4 className="font-medium text-sm mb-2">{module.title}</h4>
                <div className="space-y-1">
                  {module.lessons.map((l) => (
                    <Button
                      key={l.id}
                      variant={l.id === lessonId ? "secondary" : "ghost"}
                      className="w-full justify-start h-auto py-2 px-3"
                      onClick={() =>
                        navigate(`/learn/${courseId}/lesson/${l.id}`)
                      }
                    >
                      <div className="flex items-center gap-2 w-full">
                        {l.completed ? (
                          <CheckCircle className="h-4 w-4 text-green-600 shrink-0" />
                        ) : (
                          <div className="h-4 w-4 rounded-full border-2 shrink-0" />
                        )}
                        <span className="text-sm text-left truncate">
                          {l.title}
                        </span>
                      </div>
                    </Button>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
