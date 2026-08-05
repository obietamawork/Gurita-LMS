import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  FileText,
  Video,
  HelpCircle,
  ClipboardList,
  Upload,
  FileIcon,
  Link,
  Eye,
  Plus,
  Trash2,
  Save,
  Loader2,
} from "lucide-react";
import { useToast } from "@/hooks/useToast";
import api from "@/lib/api";
import { getMediaUrl } from "@/lib/media";

export interface Lesson {
  id: string;
  module_id?: string;
  title: string;
  description?: string;
  content_type: "text" | "video" | "pdf" | "quiz" | "assignment";
  content?: string;
  video_url?: string;
  video_provider?: "youtube" | "vimeo" | "local";
  attachment?: string;
  attachment_name?: string;
  article_image?: string;
  article_image_name?: string;
  order: number;
  quiz_questions?: QuizQuestion[];
  quiz_settings?: {
    max_attempts?: number;
    due_date?: string;
  };
  assignment_data?: AssignmentData;
}

interface QuizQuestion {
  id: string;
  question: string;
  type: "multiple_choice" | "true_false" | "essay";
  options?: string[];
  correct_answer?: string | number | boolean;
  explanation?: string;
  rubric_criteria?: string;
  points: number;
}

interface AssignmentData {
  instructions: string;
  due_date?: string;
  max_score: number;
  allow_late: boolean;
  file_types?: string[];
  max_file_size?: number;
}

interface LessonEditorProps {
  lesson: Lesson | null;
  moduleId: string;
  courseId: string;
  open: boolean;
  onClose: () => void;
  onSave: (lesson: Lesson) => void;
}

export function LessonEditor({
  lesson,
  moduleId,
  courseId,
  open,
  onClose,
  onSave,
}: LessonEditorProps) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [openingAttachment, setOpeningAttachment] = useState(false);

  const buildInitialFormData = (): Lesson => ({
    id: lesson?.id || `temp-${Date.now()}`,
    module_id: moduleId,
    title: lesson?.title || "",
    content_type: lesson?.content_type || "text",
    content: lesson?.content || "",
    video_url: lesson?.video_url || "",
    video_provider: lesson?.video_provider || "youtube",
    attachment: lesson?.attachment || "",
    attachment_name: lesson?.attachment_name || "",
    article_image: lesson?.article_image || "",
    article_image_name: lesson?.article_image_name || "",
    order: lesson?.order || 1,
    quiz_questions: lesson?.quiz_questions || [],
    quiz_settings: lesson?.quiz_settings || {
      max_attempts: 1,
      due_date: "",
    },
    assignment_data: lesson?.assignment_data || {
      instructions: "",
      max_score: 100,
      allow_late: true,
      file_types: [".pdf", ".doc", ".docx"],
      max_file_size: 10,
    },
  });

  const [formData, setFormData] = useState<Lesson>(buildInitialFormData);

  // Reset form data when dialog opens with different module/lesson
  // Without this, opening "Tambah Materi" on module B would still
  // show module A's data because useState initializer only runs once.
  useEffect(() => {
    if (open) {
      setFormData(buildInitialFormData());
    }
  }, [open, moduleId, lesson?.id]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    const allowedTypes = [
      "application/pdf",
      "application/vnd.ms-powerpoint",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];

    if (!allowedTypes.includes(file.type)) {
      toast({
        title: "Format tidak didukung",
        description: "Hanya file PDF, PPT, PPTX, DOC, DOCX yang diizinkan",
        variant: "destructive",
      });
      return;
    }

    // Check file size (max 50MB)
    if (file.size > 50 * 1024 * 1024) {
      toast({
        title: "File terlalu besar",
        description: "Ukuran maksimal file adalah 50MB",
        variant: "destructive",
      });
      return;
    }

    setUploading(true);
    try {
      const formDataUpload = new FormData();
      formDataUpload.append("file", file);
      formDataUpload.append("course_id", courseId);
      formDataUpload.append("module_id", moduleId);

      const response = await api.post(
        "/teacher/upload-material",
        formDataUpload,
        {
          headers: { "Content-Type": "multipart/form-data" },
        },
      );

      setFormData({
        ...formData,
        attachment: response.data.data.path,
        attachment_name: file.name,
      });

      toast({
        title: "Berhasil",
        description: "File berhasil diupload",
      });
    } catch (error) {
      console.error("Upload error:", error);
      toast({
        title: "Upload Gagal",
        description: "File gagal diupload. Periksa koneksi atau coba lagi.",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const addQuizQuestion = () => {
    const newId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    setFormData({
      ...formData,
      quiz_questions: [
        ...(formData.quiz_questions || []),
        {
          id: newId,
          question: "",
          type: "multiple_choice",
          options: ["", "", "", ""],
          correct_answer: "A",
          explanation: "",
          rubric_criteria: "",
          points: 10,
        },
      ],
    });
  };

  const updateQuizQuestion = (index: number, field: string, value: unknown) => {
    const questions = [...(formData.quiz_questions || [])];
    const current = { ...questions[index], [field]: value };

    if (field === "type") {
      if (value === "true_false") {
        current.options = [];
        current.correct_answer =
          current.correct_answer === false ||
          String(current.correct_answer).toLowerCase() === "false" ||
          String(current.correct_answer).toLowerCase() === "salah"
            ? false
            : true;
      }

      if (value === "multiple_choice") {
        current.options =
          current.options && current.options.length >= 2
            ? current.options
            : ["", "", "", ""];
        current.correct_answer = "A";
      }

      if (value === "essay") {
        current.options = [];
        current.correct_answer = "";
      }
    }

    questions[index] = current;
    setFormData({ ...formData, quiz_questions: questions });
  };

  const handleArticleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast({
        title: "Format tidak didukung",
        description: "Gunakan gambar JPEG, PNG, atau WebP.",
        variant: "destructive",
      });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: "Gambar terlalu besar",
        description: "Ukuran maksimal gambar adalah 5MB.",
        variant: "destructive",
      });
      return;
    }

    setUploading(true);
    try {
      const formDataUpload = new FormData();
      formDataUpload.append("file", file);
      formDataUpload.append("course_id", courseId);
      formDataUpload.append("module_id", moduleId);

      const response = await api.post(
        "/teacher/upload-material",
        formDataUpload,
        {
          headers: { "Content-Type": "multipart/form-data" },
        },
      );

      setFormData({
        ...formData,
        article_image: response.data.data.path,
        article_image_name: file.name,
      });

      toast({
        title: "Berhasil",
        description: "Gambar artikel berhasil diupload dan dikompres.",
      });
    } catch (error) {
      console.error("Article image upload error:", error);
      toast({
        title: "Upload Gagal",
        description: "Gambar artikel gagal diupload.",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const removeQuizQuestion = (index: number) => {
    const questions = [...(formData.quiz_questions || [])];
    questions.splice(index, 1);
    setFormData({ ...formData, quiz_questions: questions });
  };

  const handleSave = async () => {
    if (!formData.title.trim()) {
      toast({
        title: "Error",
        description: "Judul materi harus diisi",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    try {
      // In a real app, this would save to the API
      onSave(formData);
      toast({
        title: "Berhasil",
        description: "Materi ditambahkan. Menyimpan ke server...",
      });
      onClose();
    } catch (error) {
      console.error("Save error:", error);
      toast({
        title: "Error",
        description: "Gagal menyimpan materi",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const getContentTypeIcon = (type: string) => {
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

  const openAttachment = async () => {
    if (!formData.attachment || openingAttachment) return;

    setOpeningAttachment(true);
    try {
      const response = await api.get("/teacher/materials/view", {
        params: { path: formData.attachment },
        responseType: "blob",
      });

      const mimeType = String(
        response.headers["content-type"] || "application/octet-stream",
      );
      const blob = new Blob([response.data], { type: mimeType });
      const objectUrl = URL.createObjectURL(blob);
      window.open(objectUrl, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    } catch (error) {
      console.error("View attachment error:", error);
      toast({
        title: "Gagal membuka file",
        description: "File tidak dapat dibuka. Periksa akses atau coba lagi.",
        variant: "destructive",
      });
    } finally {
      setOpeningAttachment(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent
        className="max-w-4xl max-h-[90vh] overflow-y-auto"
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {getContentTypeIcon(formData.content_type)}
            {lesson ? "Edit Materi" : "Tambah Materi Baru"}
          </DialogTitle>
          <DialogDescription>
            Buat atau edit konten pembelajaran untuk modul ini
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Basic Info */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="title">Judul Materi *</Label>
              <Input
                id="title"
                placeholder="Contoh: Pengenalan OOP"
                value={formData.title ?? ""}
                onChange={(e) =>
                  setFormData({ ...formData, title: e.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="content_type">Tipe Konten</Label>
              <Select
                value={formData.content_type}
                onValueChange={(value: Lesson["content_type"]) =>
                  setFormData({ ...formData, content_type: value })
                }
              >
                <SelectTrigger id="content_type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      Teks / Artikel
                    </div>
                  </SelectItem>
                  <SelectItem value="video">
                    <div className="flex items-center gap-2">
                      <Video className="h-4 w-4" />
                      Video
                    </div>
                  </SelectItem>
                  <SelectItem value="pdf">
                    <div className="flex items-center gap-2">
                      <FileIcon className="h-4 w-4" />
                      PDF / PPT / Dokumen
                    </div>
                  </SelectItem>
                  <SelectItem value="quiz">
                    <div className="flex items-center gap-2">
                      <HelpCircle className="h-4 w-4" />
                      Kuis
                    </div>
                  </SelectItem>
                  <SelectItem value="assignment">
                    <div className="flex items-center gap-2">
                      <ClipboardList className="h-4 w-4" />
                      Tugas
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Content Type Specific Fields */}
          <Tabs value={formData.content_type} className="w-full">
            {/* Text Content */}
            <TabsContent value="text" className="space-y-4">
              <div className="space-y-2">
                <Label>Gambar Artikel (opsional)</Label>
                <div className="grid gap-3 md:grid-cols-[220px_1fr]">
                  <div className="aspect-video overflow-hidden rounded-md border bg-muted">
                    {formData.article_image ? (
                      <img
                        src={getMediaUrl(formData.article_image)}
                        alt={formData.article_image_name || formData.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <Upload className="h-7 w-7" />
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Input
                      type="file"
                      accept="image/*"
                      onChange={handleArticleImageUpload}
                      disabled={uploading}
                    />
                    <p className="text-xs text-muted-foreground">
                      Gambar akan ditampilkan di atas artikel dan dikompres
                      otomatis.
                    </p>
                    {formData.article_image && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setFormData({
                            ...formData,
                            article_image: "",
                            article_image_name: "",
                          })
                        }
                      >
                        Hapus gambar artikel
                      </Button>
                    )}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Konten Materi</Label>
                <Textarea
                  placeholder="Tulis materi pembelajaran di sini. Anda bisa menggunakan Markdown untuk formatting..."
                  rows={12}
                  value={formData.content || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, content: e.target.value })
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Mendukung Markdown: **bold**, *italic*, # heading, - list,
                  dll.
                </p>
              </div>
            </TabsContent>

            {/* Video Content */}
            <TabsContent value="video" className="space-y-4">
              <div className="space-y-2">
                <Label>Platform Video</Label>
                <Select
                  value={formData.video_provider || "youtube"}
                  onValueChange={(value: "youtube" | "vimeo" | "local") =>
                    setFormData({ ...formData, video_provider: value })
                  }
                >
                  <SelectTrigger className="w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="youtube">YouTube</SelectItem>
                    <SelectItem value="vimeo">Vimeo</SelectItem>
                    <SelectItem value="local">Upload Lokal</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {formData.video_provider !== "local" ? (
                <div className="space-y-2">
                  <Label htmlFor="video_url">URL Video</Label>
                  <div className="flex gap-2">
                    <Link className="h-4 w-4 mt-3 text-muted-foreground" />
                    <Input
                      id="video_url"
                      placeholder={
                        formData.video_provider === "youtube"
                          ? "https://youtube.com/watch?v=xxxxx atau https://youtu.be/xxxxx"
                          : "https://vimeo.com/xxxxx"
                      }
                      value={formData.video_url || ""}
                      onChange={(e) =>
                        setFormData({ ...formData, video_url: e.target.value })
                      }
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Paste URL video dari {formData.video_provider}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label>Upload Video</Label>
                  <div className="border-2 border-dashed rounded-lg p-6 text-center">
                    <Upload className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground mb-2">
                      Upload video (max 500MB)
                    </p>
                    <Input
                      type="file"
                      accept="video/*"
                      className="max-w-xs mx-auto"
                      onChange={handleFileUpload}
                    />
                  </div>
                </div>
              )}

              {/* Video Preview */}
              {formData.video_url && formData.video_provider === "youtube" && (
                <div className="space-y-2">
                  <Label>Preview</Label>
                  <div className="aspect-video bg-black rounded-lg overflow-hidden">
                    <iframe
                      src={`https://www.youtube.com/embed/${extractYouTubeId(formData.video_url)}`}
                      className="w-full h-full"
                      allowFullScreen
                    />
                  </div>
                </div>
              )}
            </TabsContent>

            {/* PDF/Document Content */}
            <TabsContent value="pdf" className="space-y-4">
              <div className="space-y-2">
                <Label>Upload Dokumen</Label>
                <div className="border-2 border-dashed rounded-lg p-6 text-center">
                  {formData.attachment ? (
                    <div className="flex items-center justify-center gap-3">
                      <FileIcon className="h-10 w-10 text-primary" />
                      <div className="text-left">
                        <p className="font-medium">
                          {formData.attachment_name}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          File berhasil diupload
                        </p>
                        <div className="flex items-center gap-3 mt-1">
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            className="p-0 h-auto"
                            onClick={openAttachment}
                            disabled={openingAttachment}
                          >
                            <span className="inline-flex items-center">
                              <Eye className="h-3 w-3 mr-1" />
                              {openingAttachment ? "Membuka..." : "Lihat file"}
                            </span>
                          </Button>
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            className="p-0 h-auto"
                            onClick={() =>
                              setFormData({
                                ...formData,
                                attachment: "",
                                attachment_name: "",
                              })
                            }
                          >
                            Hapus & upload ulang
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <Upload className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
                      <p className="text-sm text-muted-foreground mb-2">
                        Upload PDF, PPT, PPTX, DOC, DOCX (max 50MB)
                      </p>
                      <Input
                        type="file"
                        accept=".pdf,.ppt,.pptx,.doc,.docx"
                        className="max-w-xs mx-auto"
                        onChange={handleFileUpload}
                        disabled={uploading}
                      />
                      {uploading && (
                        <div className="flex items-center justify-center gap-2 mt-2">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span className="text-sm">Mengupload...</span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Deskripsi Tambahan (opsional)</Label>
                <Textarea
                  placeholder="Tambahkan catatan atau penjelasan untuk dokumen ini..."
                  rows={4}
                  value={formData.content || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, content: e.target.value })
                  }
                />
              </div>
            </TabsContent>

            {/* Quiz Content */}
            <TabsContent value="quiz" className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-medium">Soal Kuis</h4>
                  <p className="text-sm text-muted-foreground">
                    {formData.quiz_questions?.length || 0} soal dibuat
                  </p>
                </div>
                <Button type="button" onClick={addQuizQuestion}>
                  <Plus className="h-4 w-4 mr-2" />
                  Tambah Soal
                </Button>
              </div>

              {formData.quiz_questions && formData.quiz_questions.length > 0 ? (
                <div className="space-y-4">
                  {formData.quiz_questions.map((question, qIndex) => (
                    <div
                      key={question.id}
                      className="border rounded-lg p-4 space-y-4"
                    >
                      <div className="flex items-start justify-between">
                        <Badge>Soal {qIndex + 1}</Badge>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive"
                          onClick={() => removeQuizQuestion(qIndex)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>

                      <div className="space-y-2">
                        <Label>Pertanyaan</Label>
                        <Textarea
                          placeholder="Tulis pertanyaan..."
                          value={question.question ?? ""}
                          onChange={(e) =>
                            updateQuizQuestion(
                              qIndex,
                              "question",
                              e.target.value,
                            )
                          }
                        />
                      </div>

                      <div className="grid gap-4 md:grid-cols-2">
                        <div className="space-y-2">
                          <Label>Tipe Soal</Label>
                          <Select
                            value={question.type ?? "multiple_choice"}
                            onValueChange={(value) =>
                              updateQuizQuestion(qIndex, "type", value)
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="multiple_choice">
                                Pilihan Ganda
                              </SelectItem>
                              <SelectItem value="true_false">
                                Benar/Salah
                              </SelectItem>
                              <SelectItem value="essay">Essay</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label>Poin</Label>
                          <Input
                            type="number"
                            min={1}
                            value={question.points ?? 1}
                            onChange={(e) =>
                              updateQuizQuestion(
                                qIndex,
                                "points",
                                parseInt(e.target.value) || 0,
                              )
                            }
                          />
                        </div>
                      </div>

                      {question.type === "multiple_choice" && (
                        <div className="space-y-2">
                          <Label>Pilihan Jawaban</Label>
                          {question.options?.map((option, oIndex) => (
                            <div
                              key={oIndex}
                              className="flex items-center gap-2"
                            >
                              <input
                                type="radio"
                                name={`correct-${qIndex}`}
                                checked={
                                  String(question.correct_answer) ===
                                  String.fromCharCode(65 + oIndex)
                                }
                                onChange={() =>
                                  updateQuizQuestion(
                                    qIndex,
                                    "correct_answer",
                                    String.fromCharCode(65 + oIndex),
                                  )
                                }
                              />
                              <Input
                                placeholder={`Pilihan ${String.fromCharCode(65 + oIndex)}`}
                                value={option ?? ""}
                                onChange={(e) => {
                                  const newOptions = [
                                    ...(question.options || []),
                                  ];
                                  newOptions[oIndex] = e.target.value;
                                  updateQuizQuestion(
                                    qIndex,
                                    "options",
                                    newOptions,
                                  );
                                }}
                              />
                            </div>
                          ))}
                          <p className="text-xs text-muted-foreground">
                            Pilih jawaban yang benar dengan radio button
                          </p>
                        </div>
                      )}

                      {question.type === "true_false" && (
                        <div className="space-y-2">
                          <Label>Jawaban Benar</Label>
                          <Select
                            value={String(question.correct_answer)}
                            onValueChange={(value) =>
                              updateQuizQuestion(
                                qIndex,
                                "correct_answer",
                                value === "true",
                              )
                            }
                          >
                            <SelectTrigger className="w-40">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="true">Benar</SelectItem>
                              <SelectItem value="false">Salah</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      {question.type === "essay" && (
                        <div className="space-y-2">
                          <Label>Rubrik Penilaian (untuk guru/AI)</Label>
                          <Textarea
                            placeholder="Contoh: 1) Ketepatan konsep (40%), 2) Struktur jawaban (30%), 3) Contoh pendukung (30%)"
                            rows={3}
                            value={question.rubric_criteria || ""}
                            onChange={(e) =>
                              updateQuizQuestion(
                                qIndex,
                                "rubric_criteria",
                                e.target.value,
                              )
                            }
                          />
                        </div>
                      )}

                      <div className="space-y-2">
                        <Label>Penjelasan (opsional)</Label>
                        <Textarea
                          placeholder="Penjelasan jawaban yang benar..."
                          rows={2}
                          value={question.explanation || ""}
                          onChange={(e) =>
                            updateQuizQuestion(
                              qIndex,
                              "explanation",
                              e.target.value,
                            )
                          }
                        />
                      </div>
                    </div>
                  ))}

                  {/* Bottom add question button - no need to scroll up */}
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full border-dashed"
                    onClick={addQuizQuestion}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Tambah Soal #{(formData.quiz_questions?.length || 0) + 1}
                  </Button>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Kesempatan Mengerjakan (maks.)</Label>
                      <Input
                        type="number"
                        min={1}
                        max={20}
                        value={formData.quiz_settings?.max_attempts || 1}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            quiz_settings: {
                              ...(formData.quiz_settings || {}),
                              max_attempts: Math.max(
                                1,
                                parseInt(e.target.value || "1", 10) || 1,
                              ),
                            },
                          })
                        }
                      />
                      <p className="text-xs text-muted-foreground">
                        Jumlah percobaan yang dapat digunakan siswa untuk kuis
                        ini.
                      </p>
                    </div>
                    <div className="space-y-2">
                      <Label>Batas Waktu (opsional)</Label>
                      <Input
                        type="datetime-local"
                        value={formData.quiz_settings?.due_date || ""}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            quiz_settings: {
                              ...(formData.quiz_settings || {}),
                              due_date: e.target.value,
                            },
                          })
                        }
                      />
                      <p className="text-xs text-muted-foreground">
                        Tenggat waktu pengerjaan kuis. Kosongkan jika tidak ada
                        batas.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 border-2 border-dashed rounded-lg">
                  <HelpCircle className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
                  <p className="text-muted-foreground mb-3">
                    Belum ada soal. Klik tombol di bawah untuk memulai.
                  </p>
                  <Button type="button" onClick={addQuizQuestion}>
                    <Plus className="h-4 w-4 mr-2" />
                    Tambah Soal Pertama
                  </Button>
                </div>
              )}
            </TabsContent>

            {/* Assignment Content */}
            <TabsContent value="assignment" className="space-y-4">
              <div className="space-y-2">
                <Label>Instruksi Tugas</Label>
                <Textarea
                  placeholder="Jelaskan tugas yang harus dikerjakan siswa..."
                  rows={6}
                  value={formData.assignment_data?.instructions || ""}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      assignment_data: {
                        ...formData.assignment_data!,
                        instructions: e.target.value,
                      },
                    })
                  }
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>Nilai Maksimal</Label>
                  <Input
                    type="number"
                    min={1}
                    value={formData.assignment_data?.max_score || 100}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        assignment_data: {
                          ...formData.assignment_data!,
                          max_score: parseInt(e.target.value) || 100,
                        },
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>Batas Waktu (opsional)</Label>
                  <Input
                    type="datetime-local"
                    value={formData.assignment_data?.due_date || ""}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        assignment_data: {
                          ...formData.assignment_data!,
                          due_date: e.target.value,
                        },
                      })
                    }
                  />
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="allow_late"
                  checked={formData.assignment_data?.allow_late ?? true}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      assignment_data: {
                        ...formData.assignment_data!,
                        allow_late: e.target.checked,
                      },
                    })
                  }
                  className="h-4 w-4 rounded border-gray-300"
                />
                <Label htmlFor="allow_late" className="text-sm">
                  Izinkan pengumpulan terlambat
                </Label>
              </div>

              <div className="space-y-2">
                <Label>Format File yang Diizinkan</Label>
                <div className="flex flex-wrap gap-2">
                  {[
                    ".pdf",
                    ".doc",
                    ".docx",
                    ".ppt",
                    ".pptx",
                    ".zip",
                    ".jpg",
                    ".png",
                  ].map((ext) => (
                    <Badge
                      key={ext}
                      variant={
                        formData.assignment_data?.file_types?.includes(ext)
                          ? "default"
                          : "outline"
                      }
                      className="cursor-pointer"
                      onClick={() => {
                        const currentTypes =
                          formData.assignment_data?.file_types || [];
                        const newTypes = currentTypes.includes(ext)
                          ? currentTypes.filter((t) => t !== ext)
                          : [...currentTypes, ext];
                        setFormData({
                          ...formData,
                          assignment_data: {
                            ...formData.assignment_data!,
                            file_types: newTypes,
                          },
                        });
                      }}
                    >
                      {ext}
                    </Badge>
                  ))}
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Menyimpan...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-2" />
                Simpan Materi
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Helper to extract YouTube video ID
function extractYouTubeId(url: string): string {
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, "");
    let candidate = "";

    if (hostname === "youtu.be") {
      candidate = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
    } else if (hostname === "youtube.com" || hostname.endsWith(".youtube.com")) {
      candidate =
        parsed.searchParams.get("v") ??
        parsed.pathname.match(/^\/(?:embed|v|e)\/([^/]+)/)?.[1] ??
        "";
    }

    return /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : "";
  } catch {
    return "";
  }
}

export default LessonEditor;
