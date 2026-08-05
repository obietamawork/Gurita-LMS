import api from "./api";
import { isRateLimited, generateSecureId } from "./security";

// =====================
// Types
// =====================

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: Date;
  metadata?: {
    model?: string;
    tokens_used?: number;
    processing_time_ms?: number;
  };
}

export interface ChatResponse {
  conversation_id: string;
  message: string;
  tokens_used: number;
  suggestions?: string[];
  references?: AIReference[];
}

export interface AIReference {
  title: string;
  url?: string;
  type: "course" | "lesson" | "document" | "external";
}

export interface QuizQuestion {
  id: number;
  question: string;
  type: "multiple_choice" | "essay" | "true_false" | "short_answer";
  options?: Record<string, string>;
  correct_answer?: string;
  explanation?: string;
  points: number;
}

export interface GeneratedQuiz {
  topic: string;
  difficulty: string;
  questions: QuizQuestion[];
  message: string;
  estimated_time_minutes?: number;
}

export interface GeneratedContent {
  content_type: string;
  topic: string;
  content: string;
  word_count: number;
  outline?: string[];
  key_points?: string[];
}

export interface SubmissionAnalysis {
  student_name: string;
  score_estimate: number;
  strengths: string[];
  improvements: string[];
  plagiarism_score: number;
  detailed_feedback?: string;
  rubric_scores?: Record<string, number>;
}

export interface ConceptExplanation {
  concept: string;
  detail_level: string;
  explanation: string;
  examples?: string[];
  related_concepts?: string[];
  visual_aids?: string[];
}

export interface PracticeProblem {
  subject: string;
  difficulty: string;
  problem: string;
  hints: string[];
  estimated_time: string;
  solution?: string;
  step_by_step?: string[];
}

export interface StudyTips {
  subject: string;
  learning_style: string;
  tips: string[];
  recommended_resources: string[];
  study_schedule?: {
    topic: string;
    duration_minutes: number;
    activities: string[];
  }[];
}

interface AIQueuedResponse {
  request_id: string;
  feature: string;
  status: "queued" | "processing" | "succeeded" | "failed_final";
  message?: string;
}

interface AIRequestStatus {
  id: string;
  feature_type: string;
  status: "queued" | "processing" | "succeeded" | "failed_final";
  attempts: number;
  error_message?: string | null;
  completed_at?: string | null;
}

interface AIRequestResult {
  id: string;
  feature_type: string;
  status: "queued" | "processing" | "succeeded" | "failed_final";
  result?: {
    provider_response?: any;
    message?: string | null;
    model?: string | null;
    tokens?: number | null;
    cached?: boolean;
  } | null;
  error_message?: string | null;
  completed_at?: string | null;
}

// New interfaces for enhanced AI features
export interface ContentAnalysis {
  readability_score: number;
  estimated_reading_time_minutes: number;
  key_concepts: string[];
  suggested_improvements: string[];
  seo_keywords?: string[];
  sentiment?: "positive" | "neutral" | "negative";
}

export interface LearningPathRecommendation {
  courses: Array<{
    id: string;
    title: string;
    reason: string;
    priority: number;
  }>;
  skills_to_develop: string[];
  estimated_completion_weeks: number;
}

export interface WritingSuggestion {
  original: string;
  suggested: string;
  reason: string;
  type: "grammar" | "style" | "clarity" | "structure";
}

export interface TranslationResult {
  translated_content: string;
  source_language: string;
  target_language: string;
  confidence: number;
}

// Rate limiting config
const RATE_LIMITS = {
  chat: { max: 20, window: 60000 },
  generate: { max: 10, window: 60000 },
  analyze: { max: 15, window: 60000 },
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const getProviderResponse = (result: AIRequestResult["result"]): any => {
  if (!result) return null;
  return result.provider_response ?? result;
};

const waitForAIResult = async (
  requestId: string,
  timeoutMs = 120000,
  intervalMs = 2000,
): Promise<AIRequestResult> => {
  const started = Date.now();

  while (Date.now() - started < timeoutMs) {
    const statusRes = await api.get(`/ai/requests/${requestId}`);
    const statusData = statusRes.data?.data as AIRequestStatus;

    if (statusData?.status === "succeeded") {
      const resultRes = await api.get(`/ai/requests/${requestId}/result`);
      return resultRes.data?.data as AIRequestResult;
    }

    if (statusData?.status === "failed_final") {
      throw new Error(
        statusData.error_message || "Permintaan AI gagal diproses.",
      );
    }

    await sleep(intervalMs);
  }

  throw new Error(
    "Permintaan AI masih diproses. Silakan cek lagi beberapa saat.",
  );
};

export const aiService = {
  // =====================
  // General Chat
  // =====================

  chat: async (
    message: string,
    conversationId?: string,
    context?: { course_id?: string; lesson_id?: string },
  ): Promise<ChatResponse> => {
    if (
      isRateLimited("ai-chat", RATE_LIMITS.chat.max, RATE_LIMITS.chat.window)
    ) {
      throw new Error("Terlalu banyak permintaan. Silakan tunggu sebentar.");
    }

    const response = await api.post("/ai/chat", {
      message,
      conversation_id: conversationId,
      course_id: context?.course_id,
      lesson_id: context?.lesson_id,
      guided_mode: true,
    });
    return response.data.data;
  },

  streamChat: async (
    message: string,
    onChunk: (chunk: string) => void,
    conversationId?: string,
    context?: { course_id?: string; lesson_id?: string },
  ): Promise<ChatResponse> => {
    if (
      isRateLimited("ai-chat", RATE_LIMITS.chat.max, RATE_LIMITS.chat.window)
    ) {
      throw new Error("Terlalu banyak permintaan. Silakan tunggu sebentar.");
    }

    const response = await fetch(`${api.defaults.baseURL}/ai/chat/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${localStorage.getItem("auth_token")}`,
        Accept: "text/event-stream",
      },
      body: JSON.stringify({
        message,
        conversation_id: conversationId,
        context,
      }),
    });

    if (!response.ok) {
      throw new Error("Gagal mengirim pesan ke AI");
    }

    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    let fullContent = "";

    if (reader) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          const lines = chunk.split("\n");

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6);
              if (data === "[DONE]") continue;

              try {
                const parsed = JSON.parse(data);
                if (parsed.content) {
                  fullContent += parsed.content;
                  onChunk(parsed.content);
                }
              } catch {
                // Ignore parse errors
              }
            }
          }
        }
      } finally {
        reader.releaseLock();
      }
    }

    return {
      conversation_id: conversationId || generateSecureId(),
      message: fullContent,
      tokens_used: 0,
    };
  },

  getChatHistory: async (conversationId?: string) => {
    const url = conversationId
      ? `/ai/chat/history/${conversationId}`
      : "/ai/chat/history";
    const response = await api.get(url);
    return response.data.data;
  },

  getChatSessions: async (): Promise<
    Array<{
      id: string;
      title: string;
      message_count: number;
      last_message_at: string;
      created_at: string;
    }>
  > => {
    const response = await api.get("/ai/chat/sessions");
    return response.data.data;
  },

  deleteChatSession: async (sessionId: string): Promise<void> => {
    await api.delete(`/ai/chat/sessions/${sessionId}`);
  },

  clearChatHistory: async () => {
    await api.delete("/ai/chat/history");
  },

  // =====================
  // Teacher Features
  // =====================

  generateQuiz: async (
    topic: string,
    numQuestions?: number,
    difficulty?: "easy" | "medium" | "hard",
    questionTypes?: ("multiple_choice" | "essay" | "true_false")[],
  ): Promise<GeneratedQuiz> => {
    if (
      isRateLimited(
        "ai-generate",
        RATE_LIMITS.generate.max,
        RATE_LIMITS.generate.window,
      )
    ) {
      throw new Error(
        "Terlalu banyak permintaan generate. Silakan tunggu sebentar.",
      );
    }

    const response = await api.post("/ai/generate-quiz", {
      topic,
      num_questions: numQuestions,
      difficulty,
      question_types: questionTypes,
    });
    const data = response.data?.data as AIQueuedResponse;
    if (data?.request_id) {
      const result = await waitForAIResult(data.request_id);
      const provider = getProviderResponse(result.result);
      return {
        topic: provider?.topic || topic,
        difficulty: provider?.difficulty || difficulty || "medium",
        questions: provider?.questions || [],
        message: provider?.message || "Quiz berhasil diproses.",
        estimated_time_minutes: provider?.estimated_time_minutes,
      };
    }
    return data as unknown as GeneratedQuiz;
  },

  generateQuizFromContent: async (
    content: string,
    options?: {
      num_questions?: number;
      difficulty?: "easy" | "medium" | "hard";
      question_types?: ("multiple_choice" | "essay" | "true_false")[];
    },
  ): Promise<GeneratedQuiz> => {
    if (
      isRateLimited(
        "ai-generate",
        RATE_LIMITS.generate.max,
        RATE_LIMITS.generate.window,
      )
    ) {
      throw new Error(
        "Terlalu banyak permintaan generate. Silakan tunggu sebentar.",
      );
    }

    const response = await api.post("/ai/generate-quiz-from-content", {
      content,
      ...options,
    });
    return response.data.data;
  },

  generateContent: async (
    contentType:
      | "lesson"
      | "summary"
      | "explanation"
      | "activity"
      | "discussion",
    topic: string,
    length?: "short" | "medium" | "long",
    level?: "beginner" | "intermediate" | "advanced",
  ): Promise<GeneratedContent> => {
    if (
      isRateLimited(
        "ai-generate",
        RATE_LIMITS.generate.max,
        RATE_LIMITS.generate.window,
      )
    ) {
      throw new Error(
        "Terlalu banyak permintaan generate. Silakan tunggu sebentar.",
      );
    }

    const response = await api.post("/ai/generate-content", {
      content_type: contentType,
      topic,
      length,
      level,
    });
    const data = response.data?.data as AIQueuedResponse;
    if (data?.request_id) {
      const result = await waitForAIResult(data.request_id);
      const provider = getProviderResponse(result.result);
      const content = provider?.content || provider?.message || "";
      return {
        content_type: provider?.content_type || contentType,
        topic: provider?.topic || topic,
        content,
        word_count:
          provider?.word_count || (content ? content.split(/\s+/).length : 0),
        outline: provider?.outline,
        key_points: provider?.key_points,
      };
    }
    return data as unknown as GeneratedContent;
  },

  generateLessonOutline: async (
    title: string,
    description: string,
    level: "beginner" | "intermediate" | "advanced",
  ): Promise<{
    sections: Array<{
      title: string;
      duration_minutes: number;
      content_points: string[];
    }>;
    learning_objectives: string[];
    prerequisites: string[];
    activities: string[];
  }> => {
    if (
      isRateLimited(
        "ai-generate",
        RATE_LIMITS.generate.max,
        RATE_LIMITS.generate.window,
      )
    ) {
      throw new Error(
        "Terlalu banyak permintaan generate. Silakan tunggu sebentar.",
      );
    }

    const response = await api.post("/ai/generate-lesson-outline", {
      title,
      description,
      level,
    });
    return response.data.data;
  },

  analyzeSubmissions: async (
    submissions: Array<{ student_name: string; content: string }>,
    rubric?: Record<string, number>,
  ): Promise<{
    total_submissions: number;
    analysis: SubmissionAnalysis[];
    average_score: number;
    class_insights: {
      common_strengths: string[];
      common_weaknesses: string[];
      recommendations: string[];
    };
  }> => {
    if (
      isRateLimited(
        "ai-analyze",
        RATE_LIMITS.analyze.max,
        RATE_LIMITS.analyze.window,
      )
    ) {
      throw new Error(
        "Terlalu banyak permintaan analisis. Silakan tunggu sebentar.",
      );
    }

    const response = await api.post("/ai/analyze-submissions", {
      submissions,
      rubric,
    });
    const data = response.data?.data as AIQueuedResponse;
    if (data?.request_id) {
      const result = await waitForAIResult(data.request_id);
      const provider = getProviderResponse(result.result);
      return {
        total_submissions: provider?.total_submissions || submissions.length,
        analysis: provider?.analysis || [],
        average_score: provider?.average_score || 0,
        class_insights: provider?.class_insights || {
          common_strengths: [],
          common_weaknesses: [],
          recommendations: [],
        },
      };
    }
    return data as any;
  },

  analyzeContent: async (content: string): Promise<ContentAnalysis> => {
    if (
      isRateLimited(
        "ai-analyze",
        RATE_LIMITS.analyze.max,
        RATE_LIMITS.analyze.window,
      )
    ) {
      throw new Error(
        "Terlalu banyak permintaan analisis. Silakan tunggu sebentar.",
      );
    }

    const response = await api.post("/ai/analyze-content", { content });
    return response.data.data;
  },

  improveContent: async (
    content: string,
    type: "clarity" | "engagement" | "accessibility" | "seo",
  ): Promise<{
    improved_content: string;
    changes: string[];
    improvement_score: number;
  }> => {
    if (
      isRateLimited(
        "ai-generate",
        RATE_LIMITS.generate.max,
        RATE_LIMITS.generate.window,
      )
    ) {
      throw new Error(
        "Terlalu banyak permintaan generate. Silakan tunggu sebentar.",
      );
    }

    const response = await api.post("/ai/improve-content", {
      content,
      type,
    });
    return response.data.data;
  },

  // =====================
  // Student Features
  // =====================

  explainConcept: async (
    concept: string,
    detailLevel?: "basic" | "intermediate" | "advanced",
    context?: string,
  ): Promise<ConceptExplanation> => {
    if (
      isRateLimited("ai-chat", RATE_LIMITS.chat.max, RATE_LIMITS.chat.window)
    ) {
      throw new Error("Terlalu banyak permintaan. Silakan tunggu sebentar.");
    }

    const response = await api.post("/ai/explain-concept", {
      concept,
      detail_level: detailLevel,
      context,
    });
    const data = response.data?.data as AIQueuedResponse;
    if (data?.request_id) {
      const result = await waitForAIResult(data.request_id);
      const provider = getProviderResponse(result.result);
      return {
        concept: provider?.concept || concept,
        detail_level: provider?.detail_level || detailLevel || "intermediate",
        explanation: provider?.explanation || provider?.message || "",
        examples: provider?.examples,
        related_concepts: provider?.related_concepts,
        visual_aids: provider?.visual_aids,
      };
    }
    return data as unknown as ConceptExplanation;
  },

  practiceProblem: async (
    subject: string,
    difficulty?: "easy" | "medium" | "hard",
    includeSolution?: boolean,
  ): Promise<PracticeProblem> => {
    if (
      isRateLimited(
        "ai-generate",
        RATE_LIMITS.generate.max,
        RATE_LIMITS.generate.window,
      )
    ) {
      throw new Error(
        "Terlalu banyak permintaan generate. Silakan tunggu sebentar.",
      );
    }

    const response = await api.post("/ai/practice-problem", {
      subject,
      difficulty,
      include_solution: includeSolution,
    });
    const data = response.data?.data as AIQueuedResponse;
    if (data?.request_id) {
      const result = await waitForAIResult(data.request_id);
      const provider = getProviderResponse(result.result);
      return {
        subject: provider?.subject || subject,
        difficulty: provider?.difficulty || difficulty || "medium",
        problem: provider?.problem || provider?.message || "",
        hints: provider?.hints || [],
        estimated_time: provider?.estimated_time || "",
        solution: provider?.solution,
        step_by_step: provider?.step_by_step,
      };
    }
    return data as unknown as PracticeProblem;
  },

  checkProblemAnswer: async (
    problemId: string,
    answer: string,
  ): Promise<{
    is_correct: boolean;
    feedback: string;
    correct_answer?: string;
    explanation: string;
    hints?: string[];
  }> => {
    const response = await api.post("/ai/check-answer", {
      problem_id: problemId,
      answer,
    });
    return response.data.data;
  },

  studyTips: async (
    subject: string,
    learningStyle?: "visual" | "auditory" | "kinesthetic" | "reading",
    availableTime?: number, // in minutes
  ): Promise<StudyTips> => {
    const response = await api.post("/ai/study-tips", {
      subject,
      learning_style: learningStyle,
      available_time: availableTime,
    });
    const data = response.data?.data as AIQueuedResponse;
    if (data?.request_id) {
      const result = await waitForAIResult(data.request_id);
      const provider = getProviderResponse(result.result);
      return {
        subject: provider?.subject || subject,
        learning_style: provider?.learning_style || learningStyle || "visual",
        tips: provider?.tips || [],
        recommended_resources: provider?.recommended_resources || [],
        study_schedule: provider?.study_schedule,
      };
    }
    return data as unknown as StudyTips;
  },

  // =====================
  // Learning Recommendations
  // =====================

  getPersonalizedRecommendations:
    async (): Promise<LearningPathRecommendation> => {
      const response = await api.get("/ai/recommendations/learning-path");
      return response.data.data;
    },

  getNextLessonRecommendation: async (
    courseId: string,
  ): Promise<{
    next_lesson: {
      id: string;
      title: string;
      module_title: string;
    };
    reason: string;
    estimated_completion_minutes: number;
  }> => {
    const response = await api.get(
      `/ai/recommendations/next-lesson/${courseId}`,
    );
    return response.data.data;
  },

  getSkillGapAnalysis: async (): Promise<{
    current_skills: string[];
    skill_gaps: string[];
    recommended_courses: Array<{
      id: string;
      title: string;
      covers_skills: string[];
    }>;
  }> => {
    const response = await api.get("/ai/recommendations/skill-gap");
    return response.data.data;
  },

  // =====================
  // Writing Assistance
  // =====================

  getWritingAssistance: async (
    text: string,
    type: "grammar" | "style" | "citation" | "structure",
  ): Promise<{
    suggestions: WritingSuggestion[];
    overall_feedback: string;
    improved_text?: string;
  }> => {
    if (
      isRateLimited(
        "ai-analyze",
        RATE_LIMITS.analyze.max,
        RATE_LIMITS.analyze.window,
      )
    ) {
      throw new Error(
        "Terlalu banyak permintaan analisis. Silakan tunggu sebentar.",
      );
    }

    const response = await api.post("/ai/assist/writing", {
      text,
      type,
    });
    return response.data.data;
  },

  // =====================
  // Translation
  // =====================

  translateContent: async (
    content: string,
    targetLanguage: "id" | "en",
  ): Promise<TranslationResult> => {
    if (
      isRateLimited(
        "ai-generate",
        RATE_LIMITS.generate.max,
        RATE_LIMITS.generate.window,
      )
    ) {
      throw new Error(
        "Terlalu banyak permintaan generate. Silakan tunggu sebentar.",
      );
    }

    const response = await api.post("/ai/translate", {
      content,
      target_language: targetLanguage,
    });
    return response.data.data;
  },

  // =====================
  // Summarization
  // =====================

  summarizeContent: async (
    content: string,
    maxLength?: number,
  ): Promise<{
    summary: string;
    key_points: string[];
    word_count: number;
  }> => {
    if (
      isRateLimited(
        "ai-analyze",
        RATE_LIMITS.analyze.max,
        RATE_LIMITS.analyze.window,
      )
    ) {
      throw new Error(
        "Terlalu banyak permintaan analisis. Silakan tunggu sebentar.",
      );
    }

    const response = await api.post("/ai/summarize", {
      content,
      max_length: maxLength || 200,
    });
    return response.data.data;
  },

  // =====================
  // Plagiarism Detection
  // =====================

  detectPlagiarism: async (
    content: string,
  ): Promise<{
    plagiarism_score: number;
    matches: Array<{
      matched_text: string;
      source?: string;
      similarity_percentage: number;
    }>;
    is_original: boolean;
  }> => {
    if (
      isRateLimited(
        "ai-analyze",
        RATE_LIMITS.analyze.max,
        RATE_LIMITS.analyze.window,
      )
    ) {
      throw new Error(
        "Terlalu banyak permintaan analisis. Silakan tunggu sebentar.",
      );
    }

    const response = await api.post("/ai/detect-plagiarism", { content });
    return response.data.data;
  },
};

export default aiService;
