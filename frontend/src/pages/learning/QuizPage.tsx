import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  HelpCircle,
  CheckCircle,
  XCircle,
  AlertCircle,
  Trophy,
  RotateCcw,
} from "lucide-react";
import { useToast } from "@/hooks/useToast";
import api from "@/lib/api";

interface Question {
  id: string;
  type: "multiple_choice" | "true_false" | "short_answer" | "essay";
  question: string;
  options?: { key: string; text: string }[];
  correct_answer?: string;
}

interface Quiz {
  id: string;
  title: string;
  description: string;
  time_limit_minutes: number;
  passing_score: number;
  max_attempts: number | null;
  attempts_used: number;
  attempts_left: number | null;
  can_attempt: boolean;
  lesson_id?: string;
  next_lesson?: {
    id: string;
    title: string;
    type: string;
    module_id: string;
    module_title?: string;
  } | null;
  questions: Question[];
}

interface QuizResult {
  attempt_id?: string;
  score: number;
  final_score?: number;
  objective_score?: number;
  ai_score?: number | null;
  correct: number;
  total: number;
  passed: boolean | null;
  grading_status?: "final" | "pending_teacher_review";
  grading_source?: string;
  message?: string;
  next_lesson?: Quiz["next_lesson"];
  answers: Record<
    string,
    {
      selected: string;
      correct: string;
      isCorrect: boolean | null;
      grade_level?: "good" | "partial" | "poor" | null;
      points_earned?: number | null;
      max_points?: number;
      grading_source?: string;
      feedback?: string;
    }
  >;
}

type GradeLevel = "good" | "partial" | "poor";

// Essays aren't binary right/wrong — a partially-correct answer shouldn't
// render as flatly "wrong" (red) the way a missed multiple-choice question
// does. Falls back to computing the level from points_earned/max_points for
// attempts submitted before grade_level existed on the response.
function getEssayGradeLevel(answer: {
  grade_level?: GradeLevel | null;
  points_earned?: number | null;
  max_points?: number;
}): GradeLevel | null {
  if (answer.grade_level) return answer.grade_level;
  if (answer.points_earned == null || !answer.max_points) return null;
  const pct = (answer.points_earned / answer.max_points) * 100;
  if (pct >= 80) return "good";
  if (pct >= 50) return "partial";
  return "poor";
}

export default function QuizPage() {
  const { courseId, quizId } = useParams<{
    courseId: string;
    quizId: string;
  }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [started, setStarted] = useState(false);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);
  const hasEssay = (quiz?.questions || []).some((q) => q.type === "essay");

  useEffect(() => {
    loadQuiz();
  }, [quizId]);

  useEffect(() => {
    if (started && timeLeft > 0 && !result) {
      const timer = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            handleSubmit();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [started, timeLeft, result]);

  const loadQuiz = async () => {
    try {
      const response = await api.get(`/quizzes/${quizId}`);
      setQuiz(response.data.data);
      setTimeLeft((response.data.data.time_limit_minutes || 0) * 60);
    } catch {
      setQuiz(null);
      setTimeLeft(0);
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const handleAnswer = (questionId: string, answer: string) => {
    setAnswers({ ...answers, [questionId]: answer });
  };

  const handleSubmit = async () => {
    if (!quiz) return;
    setSubmitting(true);
    setShowConfirmSubmit(false);

    try {
      const response = await api.post(`/quizzes/${quizId}/submit`, { answers });
      setResult(response.data.data);
      setQuiz((prev) => {
        if (!prev) return prev;
        const nextUsed = (prev.attempts_used || 0) + 1;
        const nextLeft =
          prev.max_attempts === null
            ? null
            : Math.max(0, prev.max_attempts - nextUsed);

        return {
          ...prev,
          attempts_used: nextUsed,
          attempts_left: nextLeft,
          can_attempt: nextLeft === null ? true : nextLeft > 0,
        };
      });
    } catch (error: any) {
      toast({
        title: "Submit kuis gagal",
        description:
          error?.response?.data?.message ||
          "Jawaban belum tersimpan. Coba kirim ulang setelah koneksi stabil.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = () => {
    setResult(null);
    setAnswers({});
    setCurrentQuestion(0);
    setStarted(false);
    setTimeLeft(quiz?.time_limit_minutes ? quiz.time_limit_minutes * 60 : 0);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!quiz) {
    return <div>Quiz tidak ditemukan</div>;
  }

  // Result View
  if (result) {
    const canRetry =
      quiz.max_attempts === null || (quiz.attempts_left || 0) > 0;
    const nextLesson = result.next_lesson || quiz.next_lesson;

    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <Card>
          <CardHeader className="text-center">
            {result.passed ? (
              <div className="mx-auto w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mb-4">
                <Trophy className="h-8 w-8 text-green-600" />
              </div>
            ) : (
              <div className="mx-auto w-16 h-16 rounded-full bg-red-100 flex items-center justify-center mb-4">
                <XCircle className="h-8 w-8 text-red-600" />
              </div>
            )}
            <CardTitle className="text-2xl">
              {result.grading_status === "pending_teacher_review"
                ? "Quiz Terkirim"
                : result.passed
                  ? "Selamat! Anda Lulus!"
                  : "Belum Berhasil"}
            </CardTitle>
            <CardDescription>
              {result.grading_status === "pending_teacher_review"
                ? result.message ||
                  "Sebagian nilai masih menunggu penilaian AI/guru."
                : result.passed
                  ? "Anda telah menyelesaikan quiz dengan baik"
                  : `Nilai minimum untuk lulus adalah ${quiz.passing_score}%`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="text-center">
              <div className="text-5xl font-bold mb-2">
                {result.final_score ?? result.score}%
              </div>
              <p className="text-muted-foreground">
                {result.grading_status === "pending_teacher_review"
                  ? `Skor objektif sementara: ${result.objective_score ?? result.score}%`
                  : `${result.correct} dari ${result.total} jawaban objektif benar`}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Skor Objektif</p>
                <p className="text-xl font-semibold">
                  {result.objective_score ?? 0}%
                </p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Skor AI</p>
                <p className="text-xl font-semibold">
                  {result.ai_score ?? "-"}
                  {result.ai_score !== null && result.ai_score !== undefined
                    ? "%"
                    : ""}
                </p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Skor Final</p>
                <p className="text-xl font-semibold">
                  {result.final_score ?? result.score}%
                </p>
              </div>
            </div>

            {result.grading_source && (
              <p className="text-xs text-muted-foreground">
                Sumber penilaian: {result.grading_source}
              </p>
            )}

            <div className="space-y-3">
              <h4 className="font-medium">Ringkasan Jawaban:</h4>
              {quiz.questions.map((q, idx) => {
                const answer = result.answers[q.id];
                const isEssay = q.type === "essay";
                const isPendingEssay =
                  isEssay && result.grading_status === "pending_teacher_review";
                const essayLevel =
                  isEssay && answer ? getEssayGradeLevel(answer) : null;

                // Essays get a 3-way signal (good/partial/poor) since a
                // partially-correct answer isn't "wrong" the way a missed
                // multiple-choice question is. Objective questions stay
                // binary (green/red) via isCorrect.
                const levelClasses: Record<
                  "good" | "partial" | "poor",
                  { card: string; text: string; Icon: typeof CheckCircle }
                > = {
                  good: {
                    card: "bg-green-50 border-green-200",
                    text: "text-green-700",
                    Icon: CheckCircle,
                  },
                  partial: {
                    card: "bg-amber-50 border-amber-200",
                    text: "text-amber-700",
                    Icon: AlertCircle,
                  },
                  poor: {
                    card: "bg-red-50 border-red-200",
                    text: "text-red-700",
                    Icon: XCircle,
                  },
                };

                let cardClass = "bg-red-50 border-red-200";
                let textClass = "text-red-700";
                let StatusIcon = XCircle;

                if (isPendingEssay) {
                  cardClass = "bg-teal/10 border-teal/30";
                  textClass = "text-teal";
                  StatusIcon = Clock;
                } else if (isEssay) {
                  const style = essayLevel ? levelClasses[essayLevel] : null;
                  if (style) {
                    cardClass = style.card;
                    textClass = style.text;
                    StatusIcon = style.Icon;
                  }
                } else if (answer?.isCorrect) {
                  cardClass = "bg-green-50 border-green-200";
                  textClass = "text-green-700";
                  StatusIcon = CheckCircle;
                }

                return (
                  <div
                    key={q.id}
                    className={`p-3 rounded-lg border ${cardClass}`}
                  >
                    <div className="flex items-start gap-2">
                      <StatusIcon
                        className={`h-5 w-5 shrink-0 mt-0.5 ${
                          isPendingEssay
                            ? "text-teal"
                            : isEssay
                              ? textClass
                              : answer?.isCorrect
                                ? "text-green-600"
                                : "text-red-600"
                        }`}
                      />
                      <div>
                        <p className="font-medium">
                          {idx + 1}. {q.question}
                        </p>
                        <p className="text-sm mt-1">
                          Jawaban Anda:{" "}
                          <span className={isPendingEssay ? "text-teal" : textClass}>
                            {answer?.selected || "Tidak dijawab"}
                          </span>
                          {/* Essays have no single "correct" string to show —
                              only objective questions get this hint. */}
                          {!isPendingEssay && !isEssay && !answer?.isCorrect && (
                            <span className="text-green-700 ml-2">
                              (Benar: {answer?.correct})
                            </span>
                          )}
                        </p>
                        {answer?.feedback && (
                          <p className="text-xs mt-1 text-muted-foreground">
                            {answer.feedback}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
          <CardFooter className="flex gap-2 justify-center">
            <Button
              variant="outline"
              onClick={handleRetry}
              disabled={!canRetry}
            >
              <RotateCcw className="h-4 w-4 mr-2" />
              {canRetry ? "Coba Lagi" : "Kesempatan Habis"}
            </Button>
            <Button asChild>
              <Link
                to={
                  nextLesson?.id
                    ? `/learn/${courseId}/lesson/${nextLesson.id}`
                    : `/courses/${courseId}`
                }
              >
                {nextLesson?.id ? (
                  <>
                    Materi Berikutnya
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </>
                ) : (
                  "Kembali ke Kursus"
                )}
              </Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  // Start View
  if (!started) {
    const typeLabel = (() => {
      const types = new Set((quiz.questions || []).map((q) => q.type));
      if (types.size === 1) {
        const only = Array.from(types)[0];
        if (only === "true_false") return "Benar/Salah";
        if (only === "essay") return "Essay";
        return "Pilihan Ganda";
      }
      return "Campuran";
    })();

    return (
      <div className="max-w-2xl mx-auto">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 mb-2">
              <Badge variant="secondary">
                <HelpCircle className="h-3 w-3 mr-1" />
                Quiz
              </Badge>
            </div>
            <CardTitle className="text-2xl">{quiz.title}</CardTitle>
            <CardDescription>{quiz.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 bg-muted rounded-lg">
                <p className="text-sm text-muted-foreground">Jumlah Soal</p>
                <p className="text-xl font-bold">{quiz.questions.length}</p>
              </div>
              <div className="p-4 bg-muted rounded-lg">
                <p className="text-sm text-muted-foreground">Batas Waktu</p>
                <p className="text-xl font-bold">
                  {quiz.time_limit_minutes} menit
                </p>
              </div>
              <div className="p-4 bg-muted rounded-lg">
                <p className="text-sm text-muted-foreground">Nilai Minimum</p>
                <p className="text-xl font-bold">{quiz.passing_score}%</p>
              </div>
              <div className="p-4 bg-muted rounded-lg">
                <p className="text-sm text-muted-foreground">Tipe Soal</p>
                <p className="text-xl font-bold">{typeLabel}</p>
              </div>
              <div className="p-4 bg-muted rounded-lg">
                <p className="text-sm text-muted-foreground">Kesempatan</p>
                <p className="text-xl font-bold">
                  {quiz.max_attempts === null
                    ? "Tidak dibatasi"
                    : `${quiz.attempts_left} tersisa`}
                </p>
              </div>
            </div>

            <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
              <p className="text-sm text-yellow-800">
                <strong>Perhatian:</strong> Setelah quiz dimulai, waktu akan
                berjalan otomatis. Pastikan koneksi internet stabil dan jangan
                refresh halaman.
              </p>
            </div>
          </CardContent>
          <CardFooter className="flex gap-2">
            <Button variant="outline" onClick={() => navigate(-1)}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Kembali
            </Button>
            <Button
              onClick={() => setStarted(true)}
              className="flex-1"
              disabled={!quiz.can_attempt}
            >
              {quiz.can_attempt ? "Mulai Quiz" : "Kesempatan Habis"}
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  // Quiz View
  const question = quiz.questions[currentQuestion];
  const progress = ((currentQuestion + 1) / quiz.questions.length) * 100;
  const answeredCount = Object.keys(answers).length;
  const optionList =
    (question.options && question.options.length > 0
      ? question.options
      : question.type === "true_false"
        ? [
            { key: "A", text: "Benar" },
            { key: "B", text: "Salah" },
          ]
        : []) || [];

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Timer & Progress */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Badge
            variant={timeLeft < 60 ? "destructive" : "secondary"}
            className="text-lg px-3 py-1"
          >
            <Clock className="h-4 w-4 mr-2" />
            {formatTime(timeLeft)}
          </Badge>
          <span className="text-sm text-muted-foreground">
            {answeredCount}/{quiz.questions.length} terjawab
          </span>
        </div>
        <Button
          onClick={() => setShowConfirmSubmit(true)}
          disabled={submitting}
          size="sm"
        >
          {submitting ? "Mengirim..." : "Submit Kuis"}
        </Button>
      </div>

      {submitting && (
        <Card className="border-teal/30 bg-teal/10">
          <CardContent className="py-3 text-sm text-teal">
            {hasEssay
              ? "Jawaban sedang dikirim dan esai sedang dinilai AI. Tetap di halaman ini sampai hasil muncul."
              : "Jawaban sedang dikirim. Tetap di halaman ini sampai hasil muncul."}
          </CardContent>
        </Card>
      )}

      <Progress value={progress} />

      {/* Question Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <Badge>
              Soal {currentQuestion + 1} dari {quiz.questions.length}
            </Badge>
          </div>
          <CardTitle className="text-xl mt-4">{question.question}</CardTitle>
        </CardHeader>
        <CardContent>
          {question.type === "essay" ? (
            <div className="space-y-2">
              <Label htmlFor={`essay-${question.id}`}>Jawaban Esai</Label>
              <Textarea
                id={`essay-${question.id}`}
                rows={8}
                placeholder="Tulis jawaban Anda di sini..."
                value={answers[question.id] || ""}
                onChange={(e) => handleAnswer(question.id, e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Jawaban esai akan direview otomatis oleh AI, dan guru tetap
                dapat melakukan koreksi final.
              </p>
            </div>
          ) : (
            <RadioGroup
              value={answers[question.id] || ""}
              onValueChange={(value) => handleAnswer(question.id, value)}
              className="space-y-3"
            >
              {optionList.map((option) => (
                <div
                  key={option.key}
                  className={`flex items-center space-x-3 p-4 rounded-lg border cursor-pointer transition-colors ${
                    answers[question.id] === option.key
                      ? "border-primary bg-primary/5"
                      : "border-border hover:bg-muted/50"
                  }`}
                  onClick={() => handleAnswer(question.id, option.key)}
                >
                  <RadioGroupItem
                    value={option.key}
                    id={`${question.id}-${option.key}`}
                  />
                  <Label
                    htmlFor={`${question.id}-${option.key}`}
                    className="flex-1 cursor-pointer"
                  >
                    {question.type !== "true_false" && (
                      <span className="font-medium mr-2">{option.key}.</span>
                    )}
                    {option.text}
                  </Label>
                </div>
              ))}
            </RadioGroup>
          )}
        </CardContent>
        <CardFooter className="flex justify-between">
          <Button
            variant="outline"
            onClick={() => setCurrentQuestion((prev) => prev - 1)}
            disabled={currentQuestion === 0}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Sebelumnya
          </Button>
          <Button
            onClick={() => {
              if (currentQuestion === quiz.questions.length - 1) {
                setShowConfirmSubmit(true);
              } else {
                setCurrentQuestion((prev) => prev + 1);
              }
            }}
            disabled={submitting}
          >
            {currentQuestion === quiz.questions.length - 1
              ? "Submit Kuis"
              : "Selanjutnya"}
            <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
        </CardFooter>
      </Card>

      {/* Question Navigator */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Navigasi Soal</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {quiz.questions.map((q, idx) => (
              <Button
                key={q.id}
                variant={
                  currentQuestion === idx
                    ? "default"
                    : answers[q.id]
                      ? "secondary"
                      : "outline"
                }
                size="sm"
                className="w-10 h-10"
                onClick={() => setCurrentQuestion(idx)}
                disabled={submitting}
              >
                {idx + 1}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Confirm Submit Dialog */}
      <AlertDialog open={showConfirmSubmit} onOpenChange={setShowConfirmSubmit}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Kirim Jawaban?</AlertDialogTitle>
            <AlertDialogDescription>
              Anda telah menjawab {answeredCount} dari {quiz.questions.length}{" "}
              soal.
              {answeredCount < quiz.questions.length && (
                <span className="text-yellow-600 block mt-2">
                  Perhatian: Ada {quiz.questions.length - answeredCount} soal
                  yang belum dijawab!
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Kembali</AlertDialogCancel>
            <AlertDialogAction onClick={handleSubmit} disabled={submitting}>
              {submitting
                ? hasEssay
                  ? "Menilai esai..."
                  : "Mengirim..."
                : "Kirim Jawaban"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
