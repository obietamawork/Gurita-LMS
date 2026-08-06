import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, FileText, Save } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import api from "@/lib/api";
import { useToast } from "@/hooks/useToast";

type SubmissionDetail = {
  id: string;
  status: string;
  score: number | null;
  feedback: string | null;
  content: string | null;
  files?: Array<{ path?: string; name?: string }>;
  is_late: boolean;
  late_days: number;
  submitted_at: string | null;
  graded_at: string | null;
  assignment: {
    title: string;
    max_score: number;
    due_date: string | null;
    allow_late_submission: boolean;
  };
  lesson: { title: string };
  course: { id: string; title: string };
  student: { name: string; email: string };
};

export default function AssignmentSubmissionReviewPage() {
  const { submissionId } = useParams<{ submissionId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submission, setSubmission] = useState<SubmissionDetail | null>(null);
  const [score, setScore] = useState("");
  const [feedback, setFeedback] = useState("");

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

  const openProtectedFile = async (path?: string, fallbackName?: string) => {
    if (!path) return;

    try {
      const res = await api.get("/materials/view", {
        params: { path },
        responseType: "blob",
      });
      const type = String(res.headers["content-type"] || "application/octet-stream");
      const objectUrl = URL.createObjectURL(new Blob([res.data], { type }));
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
        description: "Coba lagi beberapa saat.",
        variant: "destructive",
      });
    }
  };

  const loadSubmission = async () => {
    setLoading(true);
    try {
      const response = await api.get(`/teacher/submissions/${submissionId}`);
      const data = response.data?.data as SubmissionDetail;
      setSubmission(data);
      setScore(data.score != null ? String(data.score) : "");
      setFeedback(data.feedback || "");
    } catch {
      toast({
        title: "Gagal memuat tugas",
        description: "Submission tidak dapat diambil.",
        variant: "destructive",
      });
      navigate("/teacher/review");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubmission();
  }, [submissionId]);

  const submitGrade = async () => {
    const numericScore = Number(score);
    if (!Number.isFinite(numericScore)) {
      toast({
        title: "Nilai belum valid",
        description: "Masukkan nilai numerik sebelum menyimpan.",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    try {
      await api.post(`/teacher/submissions/${submissionId}/grade`, {
        score: numericScore,
        feedback,
      });
      toast({
        title: "Nilai tersimpan",
        description: "Tugas berhasil dinilai.",
      });
      await loadSubmission();
    } catch (error: any) {
      toast({
        title: "Gagal menyimpan nilai",
        description: error?.response?.data?.message || "Tugas belum bisa dinilai.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
      </div>
    );
  }

  if (!submission) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold font-data">Review Tugas</h1>
            <p className="text-sm text-muted-foreground">
              {submission.assignment.title} - {submission.student.name}
            </p>
          </div>
        </div>
        <Button asChild variant="outline">
          <Link to="/teacher/review">Kembali ke Pusat Review</Link>
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <CardTitle>Jawaban Siswa</CardTitle>
                  <CardDescription>
                    {submission.course.title} - {submission.lesson.title}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant={submission.status === "graded" ? "default" : "secondary"}>
                    {submission.status === "graded" ? "Sudah dinilai" : "Menunggu nilai"}
                  </Badge>
                  <Badge variant={submission.is_late ? "destructive" : "outline"}>
                    {submission.is_late ? "Terlambat" : "Tepat waktu"}
                  </Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 rounded-md border bg-muted/20 p-3 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-xs text-muted-foreground">Deadline</p>
                  <p className="font-medium">
                    {formatDateTime(submission.assignment.due_date)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Submit</p>
                  <p className="font-medium">
                    {formatDateTime(submission.submitted_at)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Keterlambatan</p>
                  <p className="font-medium">
                    {submission.is_late
                      ? `${submission.late_days || 1} hari`
                      : "-"}
                  </p>
                </div>
              </div>

              <div className="rounded-md border p-4">
                <p className="text-xs font-medium text-muted-foreground">
                  Jawaban teks
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm">
                  {submission.content || "Tidak ada jawaban teks."}
                </p>
              </div>

              <div className="rounded-md border p-4">
                <p className="text-xs font-medium text-muted-foreground">
                  Lampiran
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(submission.files || []).length === 0 && (
                    <p className="text-sm text-muted-foreground">
                      Tidak ada lampiran.
                    </p>
                  )}
                  {(submission.files || []).map((file, index) => (
                    <Button
                      key={`${file.path || index}`}
                      type="button"
                      variant="outline"
                      onClick={() =>
                        openProtectedFile(file.path, file.name || "lampiran")
                      }
                    >
                      <FileText className="mr-2 h-4 w-4" />
                      {file.name || `Lampiran ${index + 1}`}
                    </Button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Finalisasi Nilai</CardTitle>
            <CardDescription>
              Guru memegang keputusan akhir penilaian tugas.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 rounded-md border bg-muted/20 p-3 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Nilai saat ini</p>
                <p className="text-xl font-semibold">
                  {submission.score ?? "Belum dinilai"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Skor maksimal</p>
                <p className="font-medium">{submission.assignment.max_score}</p>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="score">Nilai</Label>
              <Input
                id="score"
                type="number"
                min={0}
                max={submission.assignment.max_score || 100}
                value={score}
                onChange={(event) => setScore(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="feedback">Feedback</Label>
              <Textarea
                id="feedback"
                rows={5}
                value={feedback}
                onChange={(event) => setFeedback(event.target.value)}
                placeholder="Feedback untuk siswa..."
              />
            </div>
            <Button className="w-full" onClick={submitGrade} disabled={saving}>
              <Save className="mr-2 h-4 w-4" />
              {saving ? "Menyimpan..." : "Simpan Nilai"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
