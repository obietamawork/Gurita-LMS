import { useState, useRef, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/useToast";
import {
  Bot,
  Send,
  User,
  BookOpen,
  Brain,
  Lightbulb,
  FileQuestion,
  AlertCircle,
  Trash2,
  ShieldCheck,
  Sparkles,
  Square,
  Loader2,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import api from "@/lib/api";
import { ApiRequestError } from "@/lib/api";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  isLoading?: boolean;
}

interface QuickAction {
  icon: React.ReactNode;
  label: string;
  prompt: string;
  description: string;
}

export default function AIAssistantPage() {
  const { user, hasRole } = useAuth();
  const { toast } = useToast();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isTakingAWhile, setIsTakingAWhile] = useState(false);
  const messageEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const isTeacher = hasRole("teacher") || hasRole("admin");

  const quickActions: QuickAction[] = isTeacher
    ? [
        {
          icon: <FileQuestion className="h-5 w-5" />,
          label: "Buat Soal Quiz",
          prompt: "Buatkan 5 soal quiz pilihan ganda untuk materi ",
          description: "Soal pilihan ganda siap edit",
        },
        {
          icon: <BookOpen className="h-5 w-5" />,
          label: "Buat Materi",
          prompt: "Buatkan materi pembelajaran tentang ",
          description: "Kerangka materi terstruktur",
        },
        {
          icon: <Lightbulb className="h-5 w-5" />,
          label: "Ide Pembelajaran",
          prompt: "Berikan ide pembelajaran kreatif untuk topik ",
          description: "Aktivitas kelas yang praktis",
        },
        {
          icon: <Brain className="h-5 w-5" />,
          label: "Analisis Tugas",
          prompt: "Analisis dan berikan feedback untuk tugas siswa berikut: ",
          description: "Feedback dengan rubrik ringkas",
        },
      ]
    : [
        {
          icon: <Lightbulb className="h-5 w-5" />,
          label: "Jelaskan Materi",
          prompt: "Jelaskan dengan sederhana tentang ",
          description: "Penjelasan bertahap",
        },
        {
          icon: <FileQuestion className="h-5 w-5" />,
          label: "Latihan Soal",
          prompt: "Berikan latihan soal untuk materi ",
          description: "Soal latihan dan jawaban",
        },
        {
          icon: <BookOpen className="h-5 w-5" />,
          label: "Ringkasan",
          prompt: "Buatkan ringkasan singkat tentang ",
          description: "Poin penting materi",
        },
        {
          icon: <Brain className="h-5 w-5" />,
          label: "Tips Belajar",
          prompt: "Berikan tips belajar efektif untuk memahami ",
          description: "Strategi belajar personal",
        },
      ];

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const generateId = () => Math.random().toString(36).substring(7);
  const renderMessage = (message: Message) => {
    if (message.role === "user") {
      return (
        <div className="whitespace-pre-wrap text-sm leading-6">
          {message.content}
        </div>
      );
    }

    return (
      <div className="space-y-3 text-sm leading-7 text-foreground [&_strong]:font-semibold [&_em]:italic [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:border [&_pre]:bg-muted/60 [&_pre]:p-3">
        <ReactMarkdown
          skipHtml
          components={{
          a: ({ children, href }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary underline underline-offset-4"
            >
              {children}
            </a>
          ),
          p: ({ children }) => <p className="last:mb-0">{children}</p>,
          h1: ({ children }) => (
            <h3 className="text-base font-semibold">{children}</h3>
          ),
          h2: ({ children }) => (
            <h3 className="text-base font-semibold">{children}</h3>
          ),
          h3: ({ children }) => (
            <h4 className="text-sm font-semibold">{children}</h4>
          ),
          }}
        >
          {message.content}
        </ReactMarkdown>
      </div>
    );
  };

  const sendMessage = async (content: string) => {
    if (!content.trim() || isLoading) return;

    const userMessage: Message = {
      id: generateId(),
      role: "user",
      content: content.trim(),
      timestamp: new Date(),
    };

    const loadingMessage: Message = {
      id: generateId(),
      role: "assistant",
      content: "",
      timestamp: new Date(),
      isLoading: true,
    };

    setMessages((prev) => [...prev, userMessage, loadingMessage]);
    setInput("");
    setIsLoading(true);
    setIsTakingAWhile(false);
    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    const slowResponseTimer = setTimeout(
      () => setIsTakingAWhile(true),
      15000,
    );

    try {
      // The backend picks the teacher vs. student AI prompt itself based on
      // the authenticated user's role - same endpoint either way.
      const response = await api.post(
        "/ai/chat",
        {
          message: content,
          conversation_id:
            messages.length > 0 ? "session-" + Date.now() : undefined,
        },
        { timeout: 145000, signal: abortController.signal },
      );

      const assistantMessage: Message = {
        id: generateId(),
        role: "assistant",
        content:
          response.data?.data?.message ||
          response.data?.data?.response ||
          response.data?.data?.content ||
          response.data?.message ||
          "Maaf, saya tidak dapat memproses permintaan Anda.",
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev.slice(0, -1), assistantMessage]);
    } catch (error: any) {
      if (
        error instanceof ApiRequestError &&
        error.errorCode === "REQUEST_CANCELED"
      ) {
        const stoppedMessage: Message = {
          id: generateId(),
          role: "assistant",
          content: "Permintaan dihentikan.",
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev.slice(0, -1), stoppedMessage]);
        return;
      }

      const assistantMessage: Message = {
        id: generateId(),
        role: "assistant",
        content:
          error instanceof ApiRequestError
            ? error.message
            : error?.response?.data?.message ||
              "Layanan AI sedang tidak tersedia. Silakan coba lagi beberapa saat.",
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev.slice(0, -1), assistantMessage]);

      if (error instanceof ApiRequestError && error.errorCode === "TIMEOUT") {
        toast({
          title: "Respons AI Lambat",
          description:
            "Model membutuhkan waktu terlalu lama. Coba pertanyaan yang lebih spesifik.",
          variant: "destructive",
        });
      } else if (error.response?.status === 429) {
        toast({
          title: "Batas Tercapai",
          description:
            "Anda telah mencapai batas permintaan AI. Coba lagi nanti.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Layanan AI Tidak Tersedia",
          description: "Gagal mendapatkan respons AI dari server.",
          variant: "destructive",
        });
      }
    } finally {
      clearTimeout(slowResponseTimer);
      setIsTakingAWhile(false);
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleQuickAction = (action: QuickAction) => {
    setInput(action.prompt);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const clearChat = () => {
    abortControllerRef.current?.abort();
    setMessages([]);
  };

  const stopGeneration = () => {
    abortControllerRef.current?.abort();
  };

  return (
    <div className="flex h-[calc(100vh-8rem)] min-h-[620px] flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-md border bg-background px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-muted">
            <Bot className="h-5 w-5 text-primary" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight">
              AI Assistant
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="gap-1">
                <Sparkles className="h-3.5 w-3.5" />
                {isTeacher ? "Teacher workspace" : "Student workspace"}
              </Badge>
              <Badge variant="outline" className="gap-1">
                <ShieldCheck className="h-3.5 w-3.5" />
                Monitored
              </Badge>
            </div>
          </div>
        </div>
        {messages.length > 0 && (
          <Button variant="outline" size="sm" onClick={clearChat}>
            <Trash2 className="h-4 w-4 mr-2" />
            Hapus Chat
          </Button>
        )}
      </div>

      <div className="grid flex-1 min-h-0 gap-4">
        <Card className="flex min-h-0 flex-col overflow-hidden">
          <ScrollArea className="flex-1">
            {messages.length === 0 ? (
              <div className="flex min-h-[420px] flex-col justify-center p-6">
                <div className="max-w-2xl">
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-md border bg-muted">
                    <Bot className="h-5 w-5 text-primary" />
                  </div>
                  <h2 className="text-2xl font-semibold tracking-tight">
                    Halo, {user?.name || "selamat datang"}
                  </h2>
                  <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
                    {isTeacher
                      ? "Mulai dari draft soal, materi, ide kelas, atau feedback tugas. Jawaban akan tampil dengan format markdown yang rapi."
                      : "Tanyakan materi, minta ringkasan, atau latihan soal. Jawaban akan dibuat bertahap dan mudah dibaca."}
                  </p>
                </div>
                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {quickActions.map((action, i) => (
                    <button
                      key={i}
                      onClick={() => handleQuickAction(action)}
                      className="rounded-md border bg-background p-4 text-left transition-colors hover:bg-muted"
                    >
                      <div className="mb-2 flex items-center gap-2">
                        <span className="text-primary">{action.icon}</span>
                        <span className="text-sm font-medium">
                          {action.label}
                        </span>
                      </div>
                      <p className="text-xs leading-5 text-muted-foreground">
                        {action.description}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-5 p-5">
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex gap-3 ${
                      message.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    {message.role === "assistant" && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-muted">
                        <Bot className="h-4 w-4 text-primary" />
                      </div>
                    )}
                    <div
                      className={`max-w-[min(780px,85%)] rounded-md border px-4 py-3 shadow-sm ${
                        message.role === "user"
                          ? "border-primary bg-primary text-primary-foreground"
                          : "bg-background"
                      }`}
                    >
                      {message.isLoading ? (
                        <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Menganalisis permintaan...</span>
                          </div>
                          {isTakingAWhile && (
                            <span className="pl-6 text-xs">
                              Pertanyaan ini butuh waktu lebih lama dari
                              biasanya, masih diproses.
                            </span>
                          )}
                        </div>
                      ) : (
                        renderMessage(message)
                      )}
                    </div>
                    {message.role === "user" && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-muted">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                ))}
                <div ref={messageEndRef} />
              </div>
            )}
          </ScrollArea>

          <div className="border-t bg-muted/20 p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="flex items-end gap-2"
            >
              <Textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    sendMessage(input);
                  }
                }}
                placeholder={
                  isTeacher
                    ? "Tulis kebutuhan materi, soal, rubrik, atau feedback..."
                    : "Tulis pertanyaan belajar, topik, atau latihan yang dibutuhkan..."
                }
                disabled={isLoading}
                className="min-h-[54px] flex-1 resize-none"
              />
              {isLoading ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-[54px] shrink-0"
                  onClick={stopGeneration}
                >
                  <Square className="h-4 w-4 mr-2" />
                  Stop
                </Button>
              ) : (
                <Button
                  type="submit"
                  className="h-[54px] w-[54px] shrink-0"
                  disabled={!input.trim()}
                  aria-label="Kirim pesan"
                >
                  <Send className="h-4 w-4" />
                </Button>
              )}
            </form>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              AI dapat membuat kesalahan. Verifikasi informasi penting.
            </p>
          </div>
        </Card>
      </div>

      <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <AlertCircle className="h-3 w-3" />
        <span>AI dimonitor untuk keamanan. Konten tidak pantas akan diblokir.</span>
      </div>
    </div>
  );
}
