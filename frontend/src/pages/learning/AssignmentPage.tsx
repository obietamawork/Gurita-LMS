import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  ArrowLeft,
  Clock,
  FileUp,
  Upload,
  X,
  CheckCircle,
  AlertCircle,
  Calendar,
  FileText,
  Bot,
} from "lucide-react";
import { useToast } from "@/hooks/useToast";
import api from "@/lib/api";

interface Assignment {
  id: string;
  title: string;
  description: string;
  instructions: string;
  due_date: string;
  max_score: number;
  allow_late_submission: boolean;
  submission_type: "text" | "file" | "both";
  max_file_size_mb: number;
  allowed_extensions: string[];
}

interface Submission {
  id: string;
  text_content?: string;
  file_url?: string;
  file_name?: string;
  submitted_at: string;
  score?: number;
  feedback?: string;
  status: "pending" | "graded" | "returned";
}

export default function AssignmentPage() {
  const { courseId, assignmentId } = useParams<{
    courseId: string;
    assignmentId: string;
  }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [textContent, setTextContent] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  useEffect(() => {
    loadData();
  }, [assignmentId]);

  const loadData = async () => {
    try {
      const [assignmentRes, submissionRes] = await Promise.all([
        api.get(`/assignments/${assignmentId}`),
        api.get(`/assignments/${assignmentId}/my-submission`),
      ]);
      setAssignment(assignmentRes.data.data);
      setSubmission(submissionRes.data.data);
      if (submissionRes.data.data?.text_content) {
        setTextContent(submissionRes.data.data.text_content);
      }
    } catch {
      setAssignment(null);
      setSubmission(null);
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !assignment) return;

    // Check file size
    if (file.size > assignment.max_file_size_mb * 1024 * 1024) {
      toast({
        title: "Error",
        description: `Ukuran file melebihi batas ${assignment.max_file_size_mb}MB`,
        variant: "destructive",
      });
      return;
    }

    // Check extension
    const ext = "." + file.name.split(".").pop()?.toLowerCase();
    if (!assignment.allowed_extensions.includes(ext)) {
      toast({
        title: "Error",
        description: `Tipe file tidak diizinkan. Gunakan: ${assignment.allowed_extensions.join(", ")}`,
        variant: "destructive",
      });
      return;
    }

    setSelectedFile(file);
  };

  const handleSubmit = async () => {
    if (!assignment) return;

    if (assignment.submission_type !== "file" && !textContent.trim()) {
      toast({
        title: "Error",
        description: "Mohon isi jawaban Anda",
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);

    try {
      const formData = new FormData();
      if (textContent) {
        formData.append("text_content", textContent);
      }
      if (selectedFile) {
        formData.append("file", selectedFile);
      }

      const response = await api.post(
        `/assignments/${assignmentId}/submit`,
        formData,
        { headers: { "Content-Type": "multipart/form-data" } },
      );
      setSubmission(response.data.data);
      toast({
        title: "Berhasil",
        description: "Tugas berhasil dikumpulkan",
      });
    } catch {
      toast({
        title: "Gagal",
        description: "Tidak dapat mengumpulkan tugas",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const isOverdue = assignment
    ? new Date(assignment.due_date) < new Date()
    : false;

  const canSubmit =
    assignment &&
    (!isOverdue || assignment.allow_late_submission) &&
    (!submission || submission.status === "returned");

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    });
  };

  const getTimeRemaining = () => {
    if (!assignment) return "";
    const now = new Date();
    const due = new Date(assignment.due_date);
    const diff = due.getTime() - now.getTime();

    if (diff < 0) return "Sudah lewat batas waktu";

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

    if (days > 0) return `${days} hari ${hours} jam lagi`;
    if (hours > 0) return `${hours} jam lagi`;
    return "Kurang dari 1 jam";
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!assignment) {
    return <div>Tugas tidak ditemukan</div>;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold font-data">{assignment.title}</h1>
          <p className="text-muted-foreground">{assignment.description}</p>
        </div>
      </div>

      {/* Assignment Info */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-muted-foreground mb-1">
              <Calendar className="h-4 w-4" />
              <span className="text-sm">Batas Waktu</span>
            </div>
            <p className="font-medium text-sm">
              {formatDate(assignment.due_date)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-muted-foreground mb-1">
              <Clock className="h-4 w-4" />
              <span className="text-sm">Sisa Waktu</span>
            </div>
            <p
              className={`font-medium text-sm ${isOverdue ? "text-red-600" : "text-green-600"}`}
            >
              {getTimeRemaining()}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-muted-foreground mb-1">
              <FileText className="h-4 w-4" />
              <span className="text-sm">Nilai Maksimal</span>
            </div>
            <p className="font-medium">{assignment.max_score} poin</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-muted-foreground mb-1">
              <FileUp className="h-4 w-4" />
              <span className="text-sm">Status</span>
            </div>
            {submission ? (
              <Badge
                className={
                  submission.status === "graded"
                    ? "bg-green-100 text-green-800"
                    : submission.status === "returned"
                      ? "bg-yellow-100 text-yellow-800"
                      : "bg-teal/10 text-teal"
                }
              >
                {submission.status === "graded"
                  ? "Dinilai"
                  : submission.status === "returned"
                    ? "Dikembalikan"
                    : "Menunggu Penilaian"}
              </Badge>
            ) : (
              <Badge variant="outline">Belum Dikumpulkan</Badge>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Teacher feedback remains visible for graded and returned submissions. */}
      {submission && (submission.score != null || submission.feedback) && (
        <Card
          className={
            submission.status === "returned"
              ? "border-amber-200 bg-amber-50"
              : "border-green-200 bg-green-50"
          }
        >
          <CardHeader>
            <CardTitle
              className={`flex items-center gap-2 ${
                submission.status === "returned"
                  ? "text-amber-800"
                  : "text-green-800"
              }`}
            >
              {submission.status === "returned" ? (
                <AlertCircle className="h-5 w-5" />
              ) : (
                <CheckCircle className="h-5 w-5" />
              )}
              {submission.status === "returned"
                ? "Tugas Perlu Diperbaiki"
                : "Tugas Telah Dinilai"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-4">
              {submission.score != null && (
                <div className="text-center">
                  <div className="text-4xl font-bold text-green-700">
                    {submission.score}
                  </div>
                  <div className="text-sm text-green-600">
                    dari {assignment.max_score}
                  </div>
                </div>
              )}
              {submission.feedback && (
                <div className="flex-1 p-4 bg-white rounded-lg">
                  <p className="text-sm font-medium mb-1">Feedback Guru:</p>
                  <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                    {submission.feedback}
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Instructions */}
      <Card>
        <CardHeader>
          <CardTitle>Instruksi Tugas</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="prose prose-slate max-w-none dark:prose-invert">
            <ReactMarkdown skipHtml>{assignment.instructions}</ReactMarkdown>
          </div>
        </CardContent>
      </Card>

      {/* Submission Form */}
      {canSubmit && (
        <Card>
          <CardHeader>
            <CardTitle>Kumpulkan Tugas</CardTitle>
            <CardDescription>
              {submission?.status === "returned"
                ? "Perbaiki dan kumpulkan ulang tugas Anda"
                : "Masukkan jawaban dan/atau upload file tugas"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {assignment.submission_type !== "file" && (
              <div className="space-y-2">
                <label className="text-sm font-medium">Jawaban Teks</label>
                <Textarea
                  placeholder="Tulis jawaban Anda di sini..."
                  rows={8}
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                />
              </div>
            )}

            {assignment.submission_type !== "text" && (
              <div className="space-y-2">
                <label className="text-sm font-medium">Upload File</label>
                <div
                  className={`border-2 border-dashed rounded-lg p-8 text-center ${
                    selectedFile
                      ? "border-primary bg-primary/5"
                      : "border-border"
                  }`}
                >
                  {selectedFile ? (
                    <div className="flex items-center justify-center gap-2">
                      <FileText className="h-5 w-5 text-primary" />
                      <span className="font-medium">{selectedFile.name}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setSelectedFile(null)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                      <p className="text-sm text-muted-foreground mb-2">
                        Klik untuk upload atau drag & drop
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Maks {assignment.max_file_size_mb}MB -{" "}
                        {assignment.allowed_extensions.join(", ")}
                      </p>
                      <input
                        ref={fileInputRef}
                        type="file"
                        className="hidden"
                        accept={assignment.allowed_extensions.join(",")}
                        onChange={handleFileSelect}
                      />
                      <Button
                        variant="outline"
                        className="mt-4"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        Pilih File
                      </Button>
                    </>
                  )}
                </div>
              </div>
            )}

            {isOverdue && assignment.allow_late_submission && (
              <div className="flex items-center gap-2 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                <AlertCircle className="h-5 w-5 text-yellow-600" />
                <p className="text-sm text-yellow-800">
                  Tugas ini sudah melewati batas waktu. Pengumpulan terlambat
                  masih diperbolehkan tetapi mungkin ada pengurangan nilai.
                </p>
              </div>
            )}
          </CardContent>
          <CardFooter>
            <Button
              className="w-full"
              onClick={handleSubmit}
              disabled={submitting}
            >
              <Upload className="h-4 w-4 mr-2" />
              {submitting ? "Mengumpulkan..." : "Kumpulkan Tugas"}
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Previous Submission */}
      {submission && submission.status !== "returned" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-green-600" />
              Tugas Sudah Dikumpulkan
            </CardTitle>
            <CardDescription>
              Dikumpulkan pada {formatDate(submission.submitted_at)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {submission.text_content && (
              <div className="p-4 bg-muted rounded-lg">
                <p className="text-sm font-medium mb-2">Jawaban Anda:</p>
                <p className="text-sm whitespace-pre-wrap">
                  {submission.text_content}
                </p>
              </div>
            )}
            {submission.file_name && (
              <div className="flex items-center gap-2 mt-2">
                <FileText className="h-4 w-4" />
                <span className="text-sm">{submission.file_name}</span>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* AI Help */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Bot className="h-5 w-5" />
            Butuh Bantuan?
          </CardTitle>
          <CardDescription>
            AI Assistant dapat membantu menjelaskan konsep, bukan memberikan
            jawaban langsung
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" asChild>
            <Link to="/ai-assistant">
              Tanya AI tentang konsep terkait tugas ini
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
