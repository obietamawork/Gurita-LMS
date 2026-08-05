import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { ArrowLeft, CheckCircle2, Save, Search, Sparkles, XCircle } from "lucide-react";
import { useToast } from "@/hooks/useToast";
import api from "@/lib/api";

type AttemptAnswer = {
  question: string;
  type: string;
  selected: string;
  correct: string;
  isCorrect: boolean | null;
  points_earned: number | null;
  max_points: number;
  grading_source?: string;
  feedback?: string;
};

type AttemptDetail = {
  id: string;
  quiz: { id: string; title: string; passing_score: number };
  course: { id: string; title: string };
  student: { id: string; name: string; email: string };
  score: number | null;
  percentage: number | null;
  ai_score: number | null;
  manual_score: number | null;
  grading_source: string;
  teacher_review_required: boolean;
  status: string;
  submitted_at: string;
  graded_at: string | null;
  answers: Record<string, AttemptAnswer>;
  ai_feedback?: {
    teacher_feedback?: string;
  } | null;
};

type PendingAttemptSummary = {
  id: string;
};

export default function QuizAttemptReviewPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState<AttemptDetail | null>(null);
  const [manualScore, setManualScore] = useState<string>("");
  const [teacherFeedback, setTeacherFeedback] = useState<string>("");
  const [keepAi, setKeepAi] = useState(false);
  const [nextAttemptId, setNextAttemptId] = useState<string | null>(null);
  const [answerQuery, setAnswerQuery] = useState("");

  const manualScoreNum = Number(manualScore || 0);
  const aiScoreNum = Number(attempt?.ai_score ?? NaN);
  const canUseAiMix = Number.isFinite(aiScoreNum);
  const predictedFinal =
    keepAi && canUseAiMix
      ? Math.round(((manualScoreNum + aiScoreNum) / 2) * 100) / 100
      : manualScoreNum;

  useEffect(() => {
    const loadAttempt = async () => {
      try {
        const [response, queueRes] = await Promise.all([
          api.get(`/teacher/quiz-attempts/${attemptId}`),
          api.get("/teacher/quiz-attempts/pending", {
            params: { status: "pending" },
          }),
        ]);

        const data = response.data?.data as AttemptDetail;
        const queueData = (queueRes.data?.data ||
          []) as PendingAttemptSummary[];

        setAttempt(data);
        setManualScore(String(data.manual_score ?? data.score ?? 0));
        setTeacherFeedback(data.ai_feedback?.teacher_feedback || "");

        const nextCandidate = queueData.find((item) => item.id !== attemptId);
        setNextAttemptId(nextCandidate?.id || null);
      } catch {
        toast({
          title: "Gagal memuat attempt",
          description: "Data review tidak dapat diambil.",
          variant: "destructive",
        });
        navigate("/teacher/review");
      } finally {
        setLoading(false);
      }
    };

    loadAttempt();
  }, [attemptId]);

  const answers = useMemo(() => {
    if (!attempt?.answers) return [];
    return Object.entries(attempt.answers).map(([id, value]) => ({
      id,
      ...value,
    }));
  }, [attempt]);

  const filteredAnswers = useMemo(() => {
    const q = answerQuery.trim().toLowerCase();
    if (!q) return answers;

    return answers.filter((answer) =>
      [
        answer.question,
        answer.type,
        answer.selected,
        answer.correct,
        answer.feedback || "",
        answer.isCorrect === true ? "benar" : "",
        answer.isCorrect === false ? "salah" : "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [answers, answerQuery]);

  const objectiveCorrect = answers.filter((answer) => answer.isCorrect === true).length;
  const objectiveWrong = answers.filter((answer) => answer.isCorrect === false).length;
  const essayCount = answers.filter((answer) => answer.type === "essay").length;

  const formatQuestionType = (type: string) => {
    const labels: Record<string, string> = {
      multiple_choice: "Pilihan Ganda",
      true_false: "Benar/Salah",
      essay: "Esai",
    };

    return labels[type] || type;
  };

  const handleFinalize = async (reviewNext = false) => {
    if (!attempt) return;

    const reviewedAttempt = attempt;
    const scoreNum = Number(manualScore);
    if (!Number.isFinite(scoreNum) || scoreNum < 0 || scoreNum > 100) {
      toast({
        title: "Nilai tidak valid",
        description: "Masukkan nilai 0 sampai 100.",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    try {
      await api.post(`/quiz-attempts/${attemptId}/finalize`, {
        manual_score: scoreNum,
        teacher_feedback: teacherFeedback,
        keep_ai_recommendation: keepAi,
      });

      toast({
        title: "Berhasil",
        description: "Nilai akhir attempt berhasil disimpan.",
      });

      if (reviewNext && nextAttemptId) {
        navigate(`/teacher/quiz-attempts/${nextAttemptId}/review`, {
          replace: true,
        });
        return;
      }

      navigate("/teacher/review", {
        state: {
          finalizedAttemptId: attemptId,
          reviewToast: `Nilai final ${reviewedAttempt.student.name} berhasil disimpan.`,
        },
      });
    } catch {
      toast({
        title: "Gagal menyimpan",
        description: "Tidak dapat menyimpan nilai akhir.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!attempt) {
    return <div>Attempt tidak ditemukan.</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">Review Kuis</h1>
            <p className="text-muted-foreground">
              {attempt.quiz.title} - {attempt.student.name}
            </p>
          </div>
        </div>
        <Button asChild variant="outline">
          <Link to="/teacher/review">Kembali ke Pusat Review</Link>
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <CardTitle>Jawaban Siswa</CardTitle>
                  <CardDescription>
                    Tinjau setiap jawaban sebelum finalisasi nilai.
                  </CardDescription>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-md border bg-green-50 px-3 py-2">
                    <p className="text-muted-foreground">Benar</p>
                    <p className="text-lg font-semibold text-green-700">
                      {objectiveCorrect}
                    </p>
                  </div>
                  <div className="rounded-md border bg-red-50 px-3 py-2">
                    <p className="text-muted-foreground">Salah</p>
                    <p className="text-lg font-semibold text-red-700">
                      {objectiveWrong}
                    </p>
                  </div>
                  <div className="rounded-md border bg-blue-50 px-3 py-2">
                    <p className="text-muted-foreground">Esai</p>
                    <p className="text-lg font-semibold text-blue-700">
                      {essayCount}
                    </p>
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="relative max-w-xl">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Cari soal, jawaban, tipe, atau catatan AI..."
                  className="pl-9"
                  value={answerQuery}
                  onChange={(event) => setAnswerQuery(event.target.value)}
                />
              </div>

              {filteredAnswers.length === 0 && (
                <div className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">
                  Tidak ada jawaban sesuai pencarian.
                </div>
              )}
              {filteredAnswers.map((answer, idx) => (
                <div
                  key={answer.id}
                  className="overflow-hidden rounded-lg border bg-background"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b bg-muted/20 px-4 py-3">
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">
                        Soal {idx + 1}
                      </p>
                      <p className="mt-1 font-semibold">{answer.question}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant={answer.type === "essay" ? "secondary" : "outline"}>
                        {formatQuestionType(answer.type)}
                      </Badge>
                      {answer.isCorrect === true && (
                        <Badge className="bg-green-100 text-green-800">
                          <CheckCircle2 className="mr-1 h-3 w-3" />
                          Benar
                        </Badge>
                      )}
                      {answer.isCorrect === false && (
                        <Badge variant="destructive">
                          <XCircle className="mr-1 h-3 w-3" />
                          Salah
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="grid gap-3 p-4 text-sm md:grid-cols-2">
                    <div className="rounded-md border bg-muted/10 p-3">
                      <p className="text-xs font-medium text-muted-foreground">
                        Jawaban siswa
                      </p>
                      <p className="mt-1 whitespace-pre-wrap">
                        {answer.selected || "(kosong)"}
                      </p>
                    </div>
                    {answer.type !== "essay" && (
                      <div className="rounded-md border bg-muted/10 p-3">
                        <p className="text-xs font-medium text-muted-foreground">
                          Kunci
                        </p>
                        <p className="mt-1">{answer.correct || "-"}</p>
                      </div>
                    )}
                  </div>
                  {answer.feedback && (
                    <div className="border-t bg-blue-50/60 px-4 py-3 text-xs text-blue-900">
                      <span className="font-medium">Catatan AI:</span>{" "}
                      {answer.feedback}
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="sticky top-4">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-4 w-4" />
                Finalisasi Nilai
              </CardTitle>
              <CardDescription>
                Nilai akhir tetap ditentukan guru.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2 text-sm">
                <div className="rounded-md border bg-muted/20 p-3">
                  <p className="text-xs text-muted-foreground">Skor saat ini</p>
                  <p className="text-xl font-semibold">{attempt.score ?? "-"}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-md border bg-muted/20 p-3">
                    <p className="text-xs text-muted-foreground">AI</p>
                    <p className="font-semibold">{attempt.ai_score ?? "-"}</p>
                  </div>
                  <div className="rounded-md border bg-muted/20 p-3">
                    <p className="text-xs text-muted-foreground">Final</p>
                    <p className="font-semibold">
                      {Number.isFinite(predictedFinal) ? predictedFinal : "-"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="manual_score">Nilai Guru (0-100)</Label>
                <Input
                  id="manual_score"
                  type="number"
                  min={0}
                  max={100}
                  value={manualScore}
                  onChange={(e) => setManualScore(e.target.value)}
                />
              </div>

              <div className="flex items-center justify-between rounded-md border p-3">
                <div>
                  <p className="text-sm font-medium">Gabungkan dengan AI</p>
                  <p className="text-xs text-muted-foreground">
                    Jika aktif, nilai akhir = rata-rata nilai guru dan AI.
                  </p>
                </div>
                <Switch
                  checked={keepAi}
                  onCheckedChange={setKeepAi}
                  disabled={!canUseAiMix}
                />
              </div>
              {!canUseAiMix && (
                <p className="text-xs text-muted-foreground">
                  Skor AI belum tersedia, final akan memakai nilai guru.
                </p>
              )}

              <div className="space-y-2">
                <Label htmlFor="teacher_feedback">Catatan Guru</Label>
                <Textarea
                  id="teacher_feedback"
                  rows={4}
                  value={teacherFeedback}
                  onChange={(e) => setTeacherFeedback(e.target.value)}
                  placeholder="Catatan akhir untuk siswa..."
                />
              </div>

              <div className="space-y-2">
                {nextAttemptId && (
                  <Button
                    className="w-full"
                    variant="outline"
                    onClick={() => handleFinalize(true)}
                    disabled={saving}
                  >
                    <Save className="h-4 w-4 mr-2" />
                    {saving ? "Menyimpan..." : "Simpan & Review Berikutnya"}
                  </Button>
                )}
                <Button
                  className="w-full"
                  onClick={() => handleFinalize(false)}
                  disabled={saving}
                >
                  <Save className="h-4 w-4 mr-2" />
                  {saving ? "Menyimpan..." : "Simpan Nilai Final"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
