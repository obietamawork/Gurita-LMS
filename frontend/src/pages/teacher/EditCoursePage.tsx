import { useState, useEffect, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ArrowLeft,
  Save,
  Plus,
  Trash2,
  GripVertical,
  FileText,
  Video,
  HelpCircle,
  ClipboardList,
  Eye,
  Bot,
  FileIcon,
  Edit,
  Image,
} from "lucide-react";
import { useToast } from "@/hooks/useToast";
import api from "@/lib/api";
import { getMediaUrl } from "@/lib/media";
import { LessonEditor, Lesson } from "@/components/teacher/LessonEditor";

interface Module {
  id: string;
  title: string;
  description: string;
  thumbnail?: string;
  thumbnailFile?: File | null;
  is_published?: boolean;
  order: number;
  lessons?: Lesson[];
}

interface Course {
  id: string;
  title: string;
  description: string;
  category_id: string;
  department_id: string;
  grade_level_id: string;
  classroom_id: string;
  classroom_ids: string[];
  visibility: string;
  thumbnail: string;
  status: string;
  modules: Module[];
}

interface CategoryOption {
  id: string;
  name: string;
}

interface DepartmentOption {
  id: string;
  name: string;
  code: string;
}

interface GradeLevelOption {
  id: string;
  name: string;
}

interface ClassroomOption {
  id: string;
  name: string;
  department_id: string;
  grade_level_id: string;
}

export default function EditCoursePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [course, setCourse] = useState<Course | null>(null);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [gradeLevels, setGradeLevels] = useState<GradeLevelOption[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomOption[]>([]);
  const [hasModuleChanges, setHasModuleChanges] = useState(false);
  const [activeTab, setActiveTab] = useState("info");
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);

  // Lesson Editor State
  const [lessonEditorOpen, setLessonEditorOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [editingModuleId, setEditingModuleId] = useState<string>("");

  // Drag-to-reorder state
  const [draggedModuleIndex, setDraggedModuleIndex] = useState<number | null>(
    null,
  );
  const [draggedLesson, setDraggedLesson] = useState<{
    moduleIndex: number;
    lessonIndex: number;
  } | null>(null);
  const pendingSaveRef = useRef(false);
  const isSavingRef = useRef(false);
  const thumbnailInputRef = useRef<HTMLInputElement>(null);

  // Auto-save after lesson add/edit/delete (state update triggers re-render, then this effect fires)
  useEffect(() => {
    if (pendingSaveRef.current && course && !saving) {
      pendingSaveRef.current = false;
      handleSave({ syncModules: true });
    }
  }, [course]);

  useEffect(() => {
    loadReferenceData();
    loadCourse();
  }, [id]);

  const loadReferenceData = async () => {
    try {
      const [categoryRes, departmentRes, gradeRes, classroomRes] =
        await Promise.all([
          api.get("/categories"),
          api.get("/teacher/departments"),
          api.get("/teacher/grade-levels"),
          api.get("/teacher/classrooms"),
        ]);

      setCategories(categoryRes.data?.data || []);
      setDepartments(departmentRes.data?.data || []);
      setGradeLevels(gradeRes.data?.data || []);
      setClassrooms(classroomRes.data?.data || []);
    } catch (error) {
      console.warn("Failed to load course reference data", error);
      setCategories([]);
      setDepartments([]);
      setGradeLevels([]);
      setClassrooms([]);
    }
  };

  const loadCourse = async () => {
    try {
      const response = await api.get(`/courses/${id}`);
      const data = response.data.data;
      setCourse({
        id: data.id,
        title: data.title || "",
        description: data.description || "",
        category_id: data.category_id || data.category?.id || "",
        department_id: data.department_id || data.department?.id || "",
        grade_level_id: data.grade_level_id || data.grade_level?.id || "",
        classroom_id: data.classroom_id || data.classroom?.id || "",
        classroom_ids: Array.isArray(data.classrooms)
          ? data.classrooms.map((classroom: { id: string }) => classroom.id)
          : data.classroom_id
            ? [data.classroom_id]
            : [],
        visibility: data.visibility || "public",
        thumbnail: data.thumbnail || "",
        status: data.status || "draft",
        modules: (data.modules || []).map(
          (m: {
            id: string;
            title: string;
            description?: string;
            thumbnail?: string;
            is_published?: boolean;
            order: number;
            lessons?: Lesson[];
          }) => ({
            id: m.id,
            title: m.title || "",
            description: m.description || "",
            thumbnail: m.thumbnail || "",
            is_published: Boolean(m.is_published),
            order: m.order,
            lessons: (m.lessons || []).map((l: Lesson) => ({
              ...l,
              description:
                (l as unknown as { description?: string }).description || "",
              content: (l as unknown as { content?: string }).content || "",
              video_url:
                (l as unknown as { video_url?: string }).video_url || "",
              video_provider:
                (
                  l as unknown as {
                    video_provider?: "youtube" | "vimeo" | "local";
                  }
                ).video_provider || "youtube",
              attachment:
                (l as unknown as { attachment?: string }).attachment || "",
              content_type:
                l.content_type ||
                (l as unknown as { type?: string }).type ||
                "text",
              quiz_questions:
                ((
                  l as unknown as {
                    resources?: { quiz_questions?: Lesson["quiz_questions"] };
                  }
                ).resources?.quiz_questions as Lesson["quiz_questions"]) ||
                l.quiz_questions ||
                [],
              quiz_settings: ((
                l as unknown as {
                  resources?: { quiz_settings?: Lesson["quiz_settings"] };
                }
              ).resources?.quiz_settings as Lesson["quiz_settings"]) ||
                l.quiz_settings || { max_attempts: 1 },
              assignment_data:
                ((
                  l as unknown as {
                    resources?: { assignment_data?: Lesson["assignment_data"] };
                  }
                ).resources?.assignment_data as Lesson["assignment_data"]) ||
                l.assignment_data ||
                undefined,
              article_image:
                ((
                  l as unknown as {
                    resources?: { article_image?: string };
                  }
                ).resources?.article_image as string) ||
                l.article_image ||
                "",
              article_image_name:
                ((
                  l as unknown as {
                    resources?: { article_image_name?: string };
                  }
                ).resources?.article_image_name as string) ||
                l.article_image_name ||
                "",
            })),
          }),
        ),
      });
    } catch {
      toast({
        title: "Error",
        description: "Gagal memuat data kursus",
        variant: "destructive",
      });
      navigate(-1);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (options?: { syncModules?: boolean }) => {
    if (!course || isSavingRef.current) return;
    const shouldSyncModules = options?.syncModules ?? hasModuleChanges;

    // Clear stale auto-save marker to avoid accidental second save burst.
    pendingSaveRef.current = false;
    isSavingRef.current = true;
    setSaving(true);

    try {
      // 1. Save course info
      const payload: Record<string, unknown> = {
        title: course.title,
        description: course.description,
        category_id: course.category_id || null,
        department_id: course.department_id || null,
        grade_level_id: course.grade_level_id || null,
        classroom_id: course.classroom_ids[0] || course.classroom_id || null,
        classroom_ids: course.classroom_ids,
        visibility: getVisibilityFromTarget(course),
        status: course.status,
      };
      await api.put(`/courses/${id}`, payload);

      if (thumbnailFile) {
        const thumbnailPayload = new FormData();
        thumbnailPayload.append("thumbnail", thumbnailFile);
        const thumbnailRes = await api.post(
          `/courses/${id}/thumbnail`,
          thumbnailPayload,
          { headers: { "Content-Type": "multipart/form-data" } },
        );
        const updatedThumbnail = thumbnailRes.data?.data?.thumbnail;
        if (updatedThumbnail) {
          setCourse((prev) =>
            prev ? { ...prev, thumbnail: updatedThumbnail } : prev,
          );
        }
        setThumbnailFile(null);
      }

      if (!shouldSyncModules) {
        toast({
          title: "Berhasil",
          description: "Informasi kursus berhasil disimpan",
        });
        return;
      }

      // 2. Get existing modules from server for comparison
      let existingModules: {
        id: string;
        lessons?: { id: string }[];
      }[] = [];
      try {
        const existingRes = await api.get(`/courses/${id}/modules`);
        existingModules = existingRes.data.data || [];
      } catch (e) {
        console.warn("[Save] Could not fetch existing modules:", e);
        existingModules = [];
      }
      const existingModuleIds = existingModules.map((m) => m.id);
      const currentModuleIds = course.modules
        .map((m) => m.id)
        .filter((mid) => !mid.startsWith("temp-"));

      // 3. Delete removed modules
      for (const existingId of existingModuleIds) {
        if (!currentModuleIds.includes(existingId)) {
          try {
            await api.delete(`/courses/${id}/modules/${existingId}`);
          } catch (e) {
            console.warn("[Save] Failed to delete module:", existingId, e);
          }
        }
      }

      // 4. Create/update modules and their lessons
      for (let i = 0; i < course.modules.length; i++) {
        const mod = course.modules[i];
        let savedModuleId = mod.id;

        if (mod.id.startsWith("temp-")) {
          // Create new module
          const res = await api.post(`/courses/${id}/modules`, {
            title: mod.title || `Modul ${i + 1}`,
            description: mod.description || "",
            order: i + 1,
            is_published:
              course.status === "published" ? true : Boolean(mod.is_published),
          });
          savedModuleId = res.data.data.id;
        } else {
          // Update existing module
          await api.put(`/courses/${id}/modules/${mod.id}`, {
            title: mod.title,
            description: mod.description || "",
            order: i + 1,
            is_published:
              course.status === "published" ? true : Boolean(mod.is_published),
          });
        }

        if (mod.thumbnailFile) {
          const moduleThumbnailPayload = new FormData();
          moduleThumbnailPayload.append("thumbnail", mod.thumbnailFile);
          await api.post(
            `/courses/${id}/modules/${savedModuleId}/thumbnail`,
            moduleThumbnailPayload,
            { headers: { "Content-Type": "multipart/form-data" } },
          );
        }

        // Handle lessons within this module
        const existingModule = existingModules.find((m) => m.id === mod.id);
        const existingLessonIds = (existingModule?.lessons || []).map(
          (l) => l.id,
        );
        const currentLessonIds = (mod.lessons || [])
          .map((l) => l.id)
          .filter((lid) => !lid.startsWith("temp-"));

        // Delete removed lessons
        for (const existingLessonId of existingLessonIds) {
          if (!currentLessonIds.includes(existingLessonId)) {
            try {
              await api.delete(
                `/modules/${savedModuleId}/lessons/${existingLessonId}`,
              );
            } catch (e) {
              console.warn(
                "[Save] Failed to delete lesson:",
                existingLessonId,
                e,
              );
            }
          }
        }

        // Create/update lessons
        for (let j = 0; j < (mod.lessons || []).length; j++) {
          const lesson = mod.lessons![j];
          const lessonPayload: Record<string, unknown> = {
            title: lesson.title,
            type: lesson.content_type || "text",
            order: j + 1,
            is_published: true,
          };

          // Only include content fields if they have values
          if (lesson.content) lessonPayload.content = lesson.content;
          if (lesson.video_url) lessonPayload.video_url = lesson.video_url;
          if (lesson.video_provider)
            lessonPayload.video_provider = lesson.video_provider;
          if (lesson.attachment) lessonPayload.attachment = lesson.attachment;
          if (lesson.description)
            lessonPayload.description = lesson.description;

          if (lesson.content_type === "quiz") {
            lessonPayload.resources = {
              quiz_questions: lesson.quiz_questions || [],
              quiz_settings: lesson.quiz_settings || { max_attempts: 1 },
            };
          }

          if (lesson.content_type === "assignment") {
            lessonPayload.resources = {
              assignment_data: lesson.assignment_data || null,
            };
          }

          if (lesson.content_type === "text") {
            lessonPayload.resources = {
              article_image: lesson.article_image || null,
              article_image_name: lesson.article_image_name || null,
            };
          }

          if (lesson.id.startsWith("temp-")) {
            await api.post(`/modules/${savedModuleId}/lessons`, lessonPayload);
          } else {
            await api.put(
              `/modules/${savedModuleId}/lessons/${lesson.id}`,
              lessonPayload,
            );
          }
        }
      }

      toast({
        title: "Berhasil",
        description: "Kursus, modul dan materi berhasil disimpan",
      });
      setHasModuleChanges(false);

      // Reload to get fresh data with real IDs
      await loadCourse();
    } catch (error: unknown) {
      console.error("[Save] Error:", error);
      const err = error as {
        response?: { data?: { message?: string; errors?: object } };
      };
      const errMsg = err?.response?.data?.message;
      const errDetails = err?.response?.data?.errors;
      toast({
        title: "Gagal menyimpan",
        description:
          errMsg ||
          "Terjadi kesalahan saat menyimpan. Cek console untuk detail.",
        variant: "destructive",
      });
      if (errDetails) console.error("[Save] Validation errors:", errDetails);
    } finally {
      setSaving(false);
      isSavingRef.current = false;
    }
  };

  const addModule = () => {
    if (!course) return;
    setHasModuleChanges(true);
    setCourse({
      ...course,
      modules: [
        ...course.modules,
        {
          id: `temp-${Date.now()}`,
          title: "",
          description: "",
          thumbnail: "",
          thumbnailFile: null,
          is_published: course.status === "published",
          order: course.modules.length + 1,
          lessons: [],
        },
      ],
    });
  };

  const updateModule = (index: number, field: keyof Module, value: string | boolean | File | null) => {
    if (!course) return;
    setHasModuleChanges(true);
    setCourse({
      ...course,
      modules: course.modules.map((m, i) =>
        i === index ? { ...m, [field]: value } : m,
      ),
    });
  };

  const removeModule = (index: number) => {
    if (!course) return;
    setHasModuleChanges(true);
    setCourse({
      ...course,
      modules: course.modules.filter((_, i) => i !== index),
    });
  };

  const moveModule = (fromIndex: number, toIndex: number) => {
    if (!course || fromIndex === toIndex) return;
    setHasModuleChanges(true);
    const modules = [...course.modules];
    const [moved] = modules.splice(fromIndex, 1);
    modules.splice(toIndex, 0, moved);
    setCourse({ ...course, modules });
    // Schedule auto-save to backend after state update
    pendingSaveRef.current = true;
  };

  const moveLesson = (
    moduleIndex: number,
    fromLessonIndex: number,
    toLessonIndex: number,
  ) => {
    if (!course || fromLessonIndex === toLessonIndex) return;
    setHasModuleChanges(true);
    setCourse({
      ...course,
      modules: course.modules.map((m, i) => {
        if (i !== moduleIndex || !m.lessons) return m;
        const lessons = [...m.lessons];
        const [moved] = lessons.splice(fromLessonIndex, 1);
        lessons.splice(toLessonIndex, 0, moved);
        return { ...m, lessons };
      }),
    });
    // Schedule auto-save to backend after state update
    pendingSaveRef.current = true;
  };

  const addLesson = (moduleIndex: number) => {
    if (!course) return;
    const module = course.modules[moduleIndex];
    setEditingModuleId(module.id);
    setEditingLesson(null); // null means creating new
    setLessonEditorOpen(true);
  };

  const editLesson = (moduleIndex: number, lessonIndex: number) => {
    if (!course) return;
    const module = course.modules[moduleIndex];
    const lesson = module.lessons?.[lessonIndex];
    if (lesson) {
      setEditingModuleId(module.id);
      setEditingLesson(lesson);
      setLessonEditorOpen(true);
    }
  };

  const handleSaveLesson = (savedLesson: Lesson) => {
    if (!course) return;
    setHasModuleChanges(true);

    setCourse({
      ...course,
      modules: course.modules.map((m) => {
        if (m.id !== editingModuleId) return m;

        const existingIndex =
          m.lessons?.findIndex((l) => l.id === savedLesson.id) ?? -1;

        if (existingIndex >= 0) {
          // Update existing lesson
          const newLessons = [...(m.lessons || [])];
          newLessons[existingIndex] = savedLesson;
          return { ...m, lessons: newLessons };
        } else {
          // Add new lesson
          return {
            ...m,
            lessons: [
              ...(m.lessons || []),
              { ...savedLesson, order: (m.lessons?.length || 0) + 1 },
            ],
          };
        }
      }),
    });

    // Schedule auto-save to backend after state update
    pendingSaveRef.current = true;
    setLessonEditorOpen(false);
    setEditingLesson(null);
    setEditingModuleId("");
  };

  const deleteLesson = (moduleIndex: number, lessonIndex: number) => {
    if (!course) return;
    setHasModuleChanges(true);
    setCourse({
      ...course,
      modules: course.modules.map((m, i) =>
        i === moduleIndex
          ? { ...m, lessons: m.lessons?.filter((_, li) => li !== lessonIndex) }
          : m,
      ),
    });
    // Schedule auto-save to backend after state update
    pendingSaveRef.current = true;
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

  const thumbnailPreview = thumbnailFile
    ? URL.createObjectURL(thumbnailFile)
    : getMediaUrl(course?.thumbnail);

  const filteredClassrooms = classrooms.filter((classroom) => {
    if (course?.department_id && classroom.department_id !== course.department_id) {
      return false;
    }
    if (
      course?.grade_level_id &&
      classroom.grade_level_id !== course.grade_level_id
    ) {
      return false;
    }
    return true;
  });

  const getVisibilityFromTarget = (nextCourse: Course) => {
    if (nextCourse.classroom_ids.length > 0) return "classroom";
    if (nextCourse.grade_level_id) return "grade";
    if (nextCourse.department_id) return "department";
    return "public";
  };

  const updateCourseTarget = (patch: Partial<Course>) => {
    if (!course) return;
    const nextCourse = {
      ...course,
      ...patch,
    };
    nextCourse.visibility = getVisibilityFromTarget(nextCourse);
    setCourse(nextCourse);
  };

  const toggleClassroom = (classroomId: string) => {
    if (!course) return;
    const nextIds = course.classroom_ids.includes(classroomId)
      ? course.classroom_ids.filter((id) => id !== classroomId)
      : [...course.classroom_ids, classroomId];

    updateCourseTarget({
      classroom_ids: nextIds,
      classroom_id: nextIds[0] || "",
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!course) {
    return <div>Kursus tidak ditemukan</div>;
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
            <h1 className="text-3xl font-bold">Edit Kursus</h1>
            <p className="text-muted-foreground">{course.title}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <a href={`/courses/${id}`} target="_blank">
              <Eye className="h-4 w-4 mr-2" />
              Preview
            </a>
          </Button>
          <Button onClick={() => handleSave()} disabled={saving}>
            <Save className="h-4 w-4 mr-2" />
            {saving ? "Menyimpan..." : "Simpan"}
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="info">Informasi</TabsTrigger>
          <TabsTrigger value="modules">Modul & Materi</TabsTrigger>
          <TabsTrigger value="ai">AI Tools</TabsTrigger>
        </TabsList>

        {/* Info Tab */}
        <TabsContent value="info" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Informasi Kursus</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="title">Judul</Label>
                  <Input
                    id="title"
                    value={course.title}
                    onChange={(e) =>
                      setCourse({ ...course, title: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="category">Kategori</Label>
                  <Select
                    value={course.category_id || "none"}
                    onValueChange={(value) =>
                      setCourse({
                        ...course,
                        category_id: value === "none" ? "" : value,
                      })
                    }
                  >
                    <SelectTrigger id="category">
                      <SelectValue placeholder="Pilih kategori" />
                    </SelectTrigger>
                    <SelectContent
                      side="bottom"
                      position="popper"
                      sideOffset={6}
                      avoidCollisions={false}
                      className="max-h-64 overflow-y-auto"
                    >
                      <SelectItem value="none">Tanpa kategori</SelectItem>
                      {categories.map((cat) => (
                        <SelectItem key={cat.id} value={cat.id}>
                          {cat.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Deskripsi</Label>
                <Textarea
                  id="description"
                  rows={4}
                  value={course.description}
                  onChange={(e) =>
                    setCourse({ ...course, description: e.target.value })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label>Gambar Kursus</Label>
                <div className="grid gap-3 md:grid-cols-[220px_1fr]">
                  <div className="aspect-video overflow-hidden rounded-md border bg-muted">
                    {thumbnailPreview ? (
                      <img
                        src={thumbnailPreview}
                        alt={course.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <Image className="h-8 w-8" />
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Input
                      ref={thumbnailInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        setThumbnailFile(e.target.files?.[0] || null)
                      }
                    />
                    <p className="text-xs text-muted-foreground">
                      Gunakan gambar rasio 16:9, maksimal 2MB. Simpan kursus
                      untuk menerapkan perubahan.
                    </p>
                    {thumbnailFile && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setThumbnailFile(null);
                          if (thumbnailInputRef.current) {
                            thumbnailInputRef.current.value = "";
                          }
                        }}
                      >
                        Batalkan gambar baru
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Status</Label>
                <Select
                  value={course.status}
                  onValueChange={(value) =>
                    setCourse({
                      ...course,
                      status: value,
                      modules:
                        value === "published"
                          ? course.modules.map((module) => ({
                              ...module,
                              is_published: true,
                            }))
                          : course.modules,
                    })
                  }
                >
                  <SelectTrigger id="status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="published">Published</SelectItem>
                    <SelectItem value="archived">Archived</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-4 rounded-lg border p-4">
                <div>
                  <h3 className="text-lg font-semibold">Target Peserta</h3>
                  <p className="text-sm text-muted-foreground">
                    Ubah konsentrasi keahlian, tingkat kelas, dan kelas yang
                    dapat mengakses kursus ini.
                  </p>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="target-department">
                      Konsentrasi Keahlian
                    </Label>
                    <select
                      id="target-department"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                      value={course.department_id}
                      onChange={(event) =>
                        updateCourseTarget({
                          department_id: event.target.value,
                          classroom_ids: [],
                          classroom_id: "",
                        })
                      }
                    >
                      <option value="">Semua Konsentrasi Keahlian</option>
                      {departments.map((department) => (
                        <option key={department.id} value={department.id}>
                          {department.name} ({department.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="target-grade">Tingkat Kelas</Label>
                    <select
                      id="target-grade"
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                      value={course.grade_level_id}
                      onChange={(event) =>
                        updateCourseTarget({
                          grade_level_id: event.target.value,
                          classroom_ids: [],
                          classroom_id: "",
                        })
                      }
                    >
                      <option value="">Semua Tingkat</option>
                      {gradeLevels.map((grade) => (
                        <option key={grade.id} value={grade.id}>
                          {grade.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-3">
                  <Label>Pilih Kelas (bisa pilih lebih dari satu)</Label>
                  {filteredClassrooms.length > 0 ? (
                    <div className="grid gap-2 md:grid-cols-3 lg:grid-cols-4">
                      {filteredClassrooms.map((classroom) => (
                        <label
                          key={classroom.id}
                          htmlFor={`edit-classroom-${classroom.id}`}
                          className={`flex cursor-pointer items-center space-x-2 rounded-lg border p-3 transition-colors ${
                            course.classroom_ids.includes(classroom.id)
                              ? "border-primary bg-primary/10"
                              : "hover:bg-muted"
                          }`}
                        >
                          <Checkbox
                            id={`edit-classroom-${classroom.id}`}
                            checked={course.classroom_ids.includes(classroom.id)}
                            onCheckedChange={() => toggleClassroom(classroom.id)}
                          />
                          <span className="text-sm font-medium">
                            {classroom.name}
                          </span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-lg border-2 border-dashed py-4 text-center text-sm text-muted-foreground">
                      Belum ada kelas sesuai filter target peserta.
                    </p>
                  )}
                  <p className="text-sm text-muted-foreground">
                    {course.classroom_ids.length > 0
                      ? `${course.classroom_ids.length} kelas dipilih`
                      : "Tidak memilih kelas berarti akses mengikuti konsentrasi/tingkat, atau semua siswa jika keduanya kosong."}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Modules Tab */}
        <TabsContent value="modules" className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold">Modul Pembelajaran</h2>
            <Button onClick={addModule}>
              <Plus className="h-4 w-4 mr-2" />
              Tambah Modul
            </Button>
          </div>

          {course.modules.map((module, moduleIndex) => (
            <Card
              key={module.id}
              className={
                draggedModuleIndex === moduleIndex ? "opacity-50" : undefined
              }
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (
                  draggedModuleIndex !== null &&
                  draggedModuleIndex !== moduleIndex
                ) {
                  moveModule(draggedModuleIndex, moduleIndex);
                }
                setDraggedModuleIndex(null);
              }}
            >
              <CardHeader>
                <div className="flex items-start gap-3">
                  <div
                    className="cursor-move text-muted-foreground mt-2"
                    draggable
                    onDragStart={() => setDraggedModuleIndex(moduleIndex)}
                    onDragEnd={() => setDraggedModuleIndex(null)}
                  >
                    <GripVertical className="h-5 w-5" />
                  </div>
                  <div className="flex-1 space-y-3">
                    <div className="flex items-center justify-between">
                      <Badge variant="outline">Modul {moduleIndex + 1}</Badge>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive"
                        onClick={() => removeModule(moduleIndex)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    <Input
                      placeholder="Judul modul"
                      value={module.title}
                      onChange={(e) =>
                        updateModule(moduleIndex, "title", e.target.value)
                      }
                    />
                    <Textarea
                      placeholder="Deskripsi modul..."
                      rows={2}
                      value={module.description}
                      onChange={(e) =>
                        updateModule(moduleIndex, "description", e.target.value)
                      }
                    />
                    <div className="grid gap-3 md:grid-cols-[180px_1fr_180px]">
                      <div className="aspect-video overflow-hidden rounded-md border bg-muted">
                        {module.thumbnailFile || module.thumbnail ? (
                          <img
                            src={
                              module.thumbnailFile
                                ? URL.createObjectURL(module.thumbnailFile)
                                : getMediaUrl(module.thumbnail)
                            }
                            alt={module.title || `Modul ${moduleIndex + 1}`}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                            <Image className="h-7 w-7" />
                          </div>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label>Gambar Modul</Label>
                        <Input
                          type="file"
                          accept="image/*"
                          onChange={(e) =>
                            updateModule(
                              moduleIndex,
                              "thumbnailFile",
                              e.target.files?.[0] || null,
                            )
                          }
                        />
                        <p className="text-xs text-muted-foreground">
                          Gambar akan dikompres saat kursus disimpan.
                        </p>
                      </div>
                      <div className="space-y-2">
                        <Label>Status Modul</Label>
                        <Select
                          value={module.is_published ? "published" : "draft"}
                          onValueChange={(value) =>
                            updateModule(
                              moduleIndex,
                              "is_published",
                              value === "published",
                            )
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="published">Published</SelectItem>
                            <SelectItem value="draft">Draft</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-medium text-sm">Materi</h4>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => addLesson(moduleIndex)}
                    >
                      <Plus className="h-3 w-3 mr-1" />
                      Tambah Materi
                    </Button>
                  </div>

                  {module.lessons && module.lessons.length > 0 ? (
                    <div className="space-y-2">
                      {module.lessons.map((lesson, lessonIndex) => (
                        <div
                          key={lesson.id}
                          className={`flex items-center gap-2 p-3 border rounded-md hover:bg-muted/50 transition-colors ${
                            draggedLesson?.moduleIndex === moduleIndex &&
                            draggedLesson?.lessonIndex === lessonIndex
                              ? "opacity-50"
                              : ""
                          }`}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => {
                            if (
                              draggedLesson &&
                              draggedLesson.moduleIndex === moduleIndex &&
                              draggedLesson.lessonIndex !== lessonIndex
                            ) {
                              moveLesson(
                                moduleIndex,
                                draggedLesson.lessonIndex,
                                lessonIndex,
                              );
                            }
                            setDraggedLesson(null);
                          }}
                        >
                          <span
                            className="cursor-move"
                            draggable
                            onDragStart={() =>
                              setDraggedLesson({ moduleIndex, lessonIndex })
                            }
                            onDragEnd={() => setDraggedLesson(null)}
                          >
                            <GripVertical className="h-4 w-4 text-muted-foreground" />
                          </span>
                          <div className="flex items-center gap-2 flex-1 min-w-0">
                            {getContentIcon(lesson.content_type)}
                            <div className="flex-1 min-w-0">
                              <p className="font-medium truncate">
                                {lesson.title || "Materi tanpa judul"}
                              </p>
                              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                <Badge variant="secondary" className="text-xs">
                                  {getContentLabel(lesson.content_type)}
                                </Badge>
                              </div>
                            </div>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => editLesson(moduleIndex, lessonIndex)}
                          >
                            <Edit className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive"
                            onClick={() =>
                              deleteLesson(moduleIndex, lessonIndex)
                            }
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      Belum ada materi dalam modul ini
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}

          {course.modules.length === 0 && (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">
                <p>Belum ada modul. Klik "Tambah Modul" untuk memulai.</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* AI Tab */}
        <TabsContent value="ai" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bot className="h-5 w-5" />
                AI Tools untuk Kursus Ini
              </CardTitle>
              <CardDescription>
                Gunakan AI untuk otomatisasi evaluasi dan penyusunan asesmen
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <Button
                variant="outline"
                className="h-auto p-4 justify-start"
                onClick={() => navigate("/ai-assistant")}
              >
                <div className="text-left">
                  <p className="font-medium">Generate Quiz</p>
                  <p className="text-sm text-muted-foreground">
                    Buat soal kuis otomatis dari materi
                  </p>
                </div>
              </Button>
              <Button
                variant="outline"
                className="h-auto p-4 justify-start"
                onClick={() => navigate("/ai-assistant")}
              >
                <div className="text-left">
                  <p className="font-medium">Nilai Kuis Otomatis (AI)</p>
                  <p className="text-sm text-muted-foreground">
                    Evaluasi jawaban pilihan ganda dan esai berbasis kunci
                    jawaban
                  </p>
                </div>
              </Button>
              <Button
                variant="outline"
                className="h-auto p-4 justify-start"
                onClick={() => navigate("/ai-assistant")}
              >
                <div className="text-left">
                  <p className="font-medium">Analyze Submissions</p>
                  <p className="text-sm text-muted-foreground">
                    Analisis tugas siswa dengan AI
                  </p>
                </div>
              </Button>
              <Button
                variant="outline"
                className="h-auto p-4 justify-start"
                onClick={() => navigate("/ai-assistant")}
              >
                <div className="text-left">
                  <p className="font-medium">Summarize Content</p>
                  <p className="text-sm text-muted-foreground">
                    Buat ringkasan materi otomatis
                  </p>
                </div>
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Lesson Editor Dialog */}
      <LessonEditor
        lesson={editingLesson}
        moduleId={editingModuleId}
        courseId={id || ""}
        open={lessonEditorOpen}
        onClose={() => {
          setLessonEditorOpen(false);
          setEditingLesson(null);
          setEditingModuleId("");
        }}
        onSave={handleSaveLesson}
      />
    </div>
  );
}
