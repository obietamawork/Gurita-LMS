import { useState, useCallback, useEffect } from "react";
import courseService, {
  Course,
  Module,
  Lesson,
  Quiz,
  QuizAttempt,
  QuizQuestion,
  Assignment,
  Enrollment,
  CourseListParams,
  PaginatedResponse,
} from "../lib/courseService";
import { ApiRequestError } from "../lib/api";
import { usePagination } from "./useAuth";

// =====================
// Courses Hook
// =====================

interface CoursesState {
  courses: Course[];
  isLoading: boolean;
  error: string | null;
}

export function useCourses(initialParams?: CourseListParams) {
  const [state, setState] = useState<CoursesState>({
    courses: [],
    isLoading: false,
    error: null,
  });

  const [params, setParams] = useState<CourseListParams>(initialParams || {});
  const pagination = usePagination(
    initialParams?.page || 1,
    initialParams?.per_page || 10,
  );

  const fetchCourses = useCallback(
    async (newParams?: CourseListParams) => {
      setState((prev) => ({ ...prev, isLoading: true, error: null }));

      try {
        const fetchParams = {
          ...params,
          ...newParams,
          page: pagination.page,
          per_page: pagination.perPage,
        };
        const response = await courseService.getCourses(fetchParams);

        setState({
          courses: response.data,
          isLoading: false,
          error: null,
        });

        pagination.setTotal(response.meta.total, response.meta.last_page);

        return response;
      } catch (err) {
        const message =
          err instanceof ApiRequestError
            ? err.getFirstError()
            : "Gagal memuat kursus";
        setState((prev) => ({ ...prev, isLoading: false, error: message }));
        return null;
      }
    },
    [params, pagination],
  );

  const searchCourses = useCallback(
    (search: string) => {
      setParams((prev) => ({ ...prev, search }));
      pagination.setPage(1);
    },
    [pagination],
  );

  const filterByCategory = useCallback(
    (category_id: string | undefined) => {
      setParams((prev) => ({ ...prev, category_id }));
      pagination.setPage(1);
    },
    [pagination],
  );

  const sortBy = useCallback(
    (
      sort_by: CourseListParams["sort_by"],
      sort_order: CourseListParams["sort_order"] = "asc",
    ) => {
      setParams((prev) => ({ ...prev, sort_by, sort_order }));
    },
    [],
  );

  useEffect(() => {
    fetchCourses();
  }, [pagination.page, pagination.perPage]);

  return {
    ...state,
    ...pagination,
    params,
    fetchCourses,
    searchCourses,
    filterByCategory,
    sortBy,
    refresh: () => fetchCourses(),
  };
}

// =====================
// Single Course Hook
// =====================

interface CourseState {
  course: Course | null;
  modules: Module[];
  enrollment: Enrollment | null;
  isLoading: boolean;
  error: string | null;
}

export function useCourse(courseId: string) {
  const [state, setState] = useState<CourseState>({
    course: null,
    modules: [],
    enrollment: null,
    isLoading: true,
    error: null,
  });

  const fetchCourse = useCallback(async () => {
    if (!courseId) return;

    setState((prev) => ({ ...prev, isLoading: true, error: null }));

    try {
      const [course, modules] = await Promise.all([
        courseService.getCourse(courseId),
        courseService.getModules(courseId),
      ]);

      // Try to get enrollment if user is enrolled
      let enrollment: Enrollment | null = null;
      try {
        enrollment = await courseService.getEnrollment(courseId);
      } catch {
        // User might not be enrolled, that's okay
      }

      setState({
        course,
        modules,
        enrollment,
        isLoading: false,
        error: null,
      });
    } catch (err) {
      const message =
        err instanceof ApiRequestError
          ? err.getFirstError()
          : "Gagal memuat kursus";
      setState((prev) => ({ ...prev, isLoading: false, error: message }));
    }
  }, [courseId]);

  const enroll = useCallback(async () => {
    if (!courseId) return null;

    try {
      const enrollment = await courseService.enrollCourse(courseId);
      setState((prev) => ({ ...prev, enrollment }));
      return enrollment;
    } catch (err) {
      const message =
        err instanceof ApiRequestError
          ? err.getFirstError()
          : "Gagal mendaftar kursus";
      throw new Error(message, { cause: err });
    }
  }, [courseId]);

  useEffect(() => {
    fetchCourse();
  }, [fetchCourse]);

  return {
    ...state,
    fetchCourse,
    enroll,
    isEnrolled: !!state.enrollment,
    refresh: fetchCourse,
  };
}

// =====================
// Course Management Hook (for Teachers/Admins)
// =====================

export function useCourseManagement() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createCourse = useCallback(async (data: Partial<Course>) => {
    setIsSubmitting(true);
    setError(null);

    try {
      const course = await courseService.createCourse(data);
      return course;
    } catch (err) {
      const message =
        err instanceof ApiRequestError
          ? err.getFirstError()
          : "Gagal membuat kursus";
      setError(message);
      throw err;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const updateCourse = useCallback(
    async (id: string, data: Partial<Course>) => {
      setIsSubmitting(true);
      setError(null);

      try {
        const course = await courseService.updateCourse(id, data);
        return course;
      } catch (err) {
        const message =
          err instanceof ApiRequestError
            ? err.getFirstError()
            : "Gagal memperbarui kursus";
        setError(message);
        throw err;
      } finally {
        setIsSubmitting(false);
      }
    },
    [],
  );

  const deleteCourse = useCallback(async (id: string) => {
    setIsSubmitting(true);
    setError(null);

    try {
      await courseService.deleteCourse(id);
    } catch (err) {
      const message =
        err instanceof ApiRequestError
          ? err.getFirstError()
          : "Gagal menghapus kursus";
      setError(message);
      throw err;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const publishCourse = useCallback(async (id: string) => {
    setIsSubmitting(true);
    setError(null);

    try {
      const course = await courseService.publishCourse(id);
      return course;
    } catch (err) {
      const message =
        err instanceof ApiRequestError
          ? err.getFirstError()
          : "Gagal mempublikasikan kursus";
      setError(message);
      throw err;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const archiveCourse = useCallback(async (id: string) => {
    setIsSubmitting(true);
    setError(null);

    try {
      const course = await courseService.archiveCourse(id);
      return course;
    } catch (err) {
      const message =
        err instanceof ApiRequestError
          ? err.getFirstError()
          : "Gagal mengarsipkan kursus";
      setError(message);
      throw err;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  return {
    isSubmitting,
    error,
    createCourse,
    updateCourse,
    deleteCourse,
    publishCourse,
    archiveCourse,
    clearError: () => setError(null),
  };
}

// =====================
// Module Management Hook
// =====================

export function useModuleManagement(courseId: string) {
  const [modules, setModules] = useState<Module[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchModules = useCallback(async () => {
    if (!courseId) return;

    setIsLoading(true);
    setError(null);

    try {
      const data = await courseService.getModules(courseId);
      setModules(data);
    } catch (err) {
      const message =
        err instanceof ApiRequestError
          ? err.getFirstError()
          : "Gagal memuat modul";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, [courseId]);

  const createModule = useCallback(
    async (data: Partial<Module>) => {
      setIsSubmitting(true);
      setError(null);

      try {
        const module = await courseService.createModule(courseId, data);
        setModules((prev) => [...prev, module]);
        return module;
      } catch (err) {
        const message =
          err instanceof ApiRequestError
            ? err.getFirstError()
            : "Gagal membuat modul";
        setError(message);
        throw err;
      } finally {
        setIsSubmitting(false);
      }
    },
    [courseId],
  );

  const updateModule = useCallback(
    async (moduleId: string, data: Partial<Module>) => {
      setIsSubmitting(true);
      setError(null);

      try {
        const module = await courseService.updateModule(
          courseId,
          moduleId,
          data,
        );
        setModules((prev) => prev.map((m) => (m.id === moduleId ? module : m)));
        return module;
      } catch (err) {
        const message =
          err instanceof ApiRequestError
            ? err.getFirstError()
            : "Gagal memperbarui modul";
        setError(message);
        throw err;
      } finally {
        setIsSubmitting(false);
      }
    },
    [courseId],
  );

  const deleteModule = useCallback(
    async (moduleId: string) => {
      setIsSubmitting(true);
      setError(null);

      try {
        await courseService.deleteModule(courseId, moduleId);
        setModules((prev) => prev.filter((m) => m.id !== moduleId));
      } catch (err) {
        const message =
          err instanceof ApiRequestError
            ? err.getFirstError()
            : "Gagal menghapus modul";
        setError(message);
        throw err;
      } finally {
        setIsSubmitting(false);
      }
    },
    [courseId],
  );

  const reorderModules = useCallback(
    async (moduleIds: string[]) => {
      setIsSubmitting(true);
      setError(null);

      try {
        await courseService.reorderModules(courseId, moduleIds);
        // Reorder locally
        const orderedModules = moduleIds
          .map((id) => modules.find((m) => m.id === id))
          .filter((m): m is Module => m !== undefined);
        setModules(orderedModules);
      } catch (err) {
        const message =
          err instanceof ApiRequestError
            ? err.getFirstError()
            : "Gagal mengurutkan modul";
        setError(message);
        throw err;
      } finally {
        setIsSubmitting(false);
      }
    },
    [courseId, modules],
  );

  useEffect(() => {
    fetchModules();
  }, [fetchModules]);

  return {
    modules,
    isLoading,
    isSubmitting,
    error,
    fetchModules,
    createModule,
    updateModule,
    deleteModule,
    reorderModules,
    clearError: () => setError(null),
  };
}

// =====================
// Lesson Progress Hook
// =====================

export function useLessonProgress(moduleId: string) {
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [currentLesson, setCurrentLesson] = useState<Lesson | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchLessons = useCallback(async () => {
    if (!moduleId) return;

    setIsLoading(true);
    setError(null);

    try {
      const data = await courseService.getLessons(moduleId);
      setLessons(data);
    } catch (err) {
      const message =
        err instanceof ApiRequestError
          ? err.getFirstError()
          : "Gagal memuat pelajaran";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, [moduleId]);

  const selectLesson = useCallback(
    async (lessonId: string) => {
      try {
        const lesson = await courseService.getLesson(moduleId, lessonId);
        setCurrentLesson(lesson);
        return lesson;
      } catch (err) {
        const message =
          err instanceof ApiRequestError
            ? err.getFirstError()
            : "Gagal memuat pelajaran";
        setError(message);
        return null;
      }
    },
    [moduleId],
  );

  const markComplete = useCallback(
    async (lessonId: string) => {
      try {
        await courseService.markLessonComplete(lessonId);
        setLessons((prev) =>
          prev.map((l) =>
            l.id === lessonId ? { ...l, is_completed: true } : l,
          ),
        );
        if (currentLesson?.id === lessonId) {
          setCurrentLesson((prev) =>
            prev ? { ...prev, is_completed: true } : null,
          );
        }
      } catch (err) {
        const message =
          err instanceof ApiRequestError
            ? err.getFirstError()
            : "Gagal menandai selesai";
        throw new Error(message, { cause: err });
      }
    },
    [currentLesson],
  );

  const markIncomplete = useCallback(
    async (lessonId: string) => {
      try {
        await courseService.markLessonIncomplete(lessonId);
        setLessons((prev) =>
          prev.map((l) =>
            l.id === lessonId ? { ...l, is_completed: false } : l,
          ),
        );
        if (currentLesson?.id === lessonId) {
          setCurrentLesson((prev) =>
            prev ? { ...prev, is_completed: false } : null,
          );
        }
      } catch (err) {
        const message =
          err instanceof ApiRequestError
            ? err.getFirstError()
            : "Gagal menandai belum selesai";
        throw new Error(message, { cause: err });
      }
    },
    [currentLesson],
  );

  useEffect(() => {
    fetchLessons();
  }, [fetchLessons]);

  const completedCount = lessons.filter((l) => l.is_completed).length;
  const progressPercentage =
    lessons.length > 0
      ? Math.round((completedCount / lessons.length) * 100)
      : 0;

  return {
    lessons,
    currentLesson,
    isLoading,
    error,
    fetchLessons,
    selectLesson,
    markComplete,
    markIncomplete,
    completedCount,
    totalCount: lessons.length,
    progressPercentage,
  };
}

// =====================
// My Enrollments Hook
// =====================

export function useMyEnrollments() {
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pagination = usePagination();

  const fetchEnrollments = useCallback(
    async (status?: string) => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await courseService.getMyEnrollments({
          status,
          page: pagination.page,
        });

        setEnrollments(response.data);
        pagination.setTotal(response.meta.total, response.meta.last_page);
      } catch (err) {
        const message =
          err instanceof ApiRequestError
            ? err.getFirstError()
            : "Gagal memuat pendaftaran";
        setError(message);
      } finally {
        setIsLoading(false);
      }
    },
    [pagination],
  );

  useEffect(() => {
    fetchEnrollments();
  }, [pagination.page]);

  const activeEnrollments = enrollments.filter((e) => e.status === "active");
  const completedEnrollments = enrollments.filter(
    (e) => e.status === "completed",
  );

  return {
    enrollments,
    activeEnrollments,
    completedEnrollments,
    isLoading,
    error,
    ...pagination,
    fetchEnrollments,
    refresh: () => fetchEnrollments(),
  };
}

// =====================
// Quiz Attempt Hook
// =====================

export function useQuizAttempt(quizId: string) {
  const [quiz, setQuiz] = useState<
    (QuizAttempt & { questions: QuizQuestion[] }) | null
  >(null);
  const [questions, setQuestions] = useState<any[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Map<string, any>>(new Map());
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);

  const startAttempt = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const data = await courseService.startQuizAttempt(quizId);
      setQuiz(data);
      setQuestions(data.questions || []);
      setCurrentQuestionIndex(0);
      setAnswers(new Map());
      setResult(null);
      return data;
    } catch (err) {
      const message =
        err instanceof ApiRequestError
          ? err.getFirstError()
          : "Gagal memulai kuis";
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [quizId]);

  const setAnswer = useCallback((questionId: string, answer: any) => {
    setAnswers((prev) => new Map(prev).set(questionId, answer));
  }, []);

  const nextQuestion = useCallback(() => {
    setCurrentQuestionIndex((prev) => Math.min(prev + 1, questions.length - 1));
  }, [questions.length]);

  const prevQuestion = useCallback(() => {
    setCurrentQuestionIndex((prev) => Math.max(prev - 1, 0));
  }, []);

  const goToQuestion = useCallback(
    (index: number) => {
      setCurrentQuestionIndex(
        Math.max(0, Math.min(index, questions.length - 1)),
      );
    },
    [questions.length],
  );

  const submitAttempt = useCallback(async () => {
    setIsSubmitting(true);
    setError(null);

    try {
      const answerArray = Array.from(answers.entries()).map(
        ([questionId, answer]) => ({
          question_id: questionId,
          selected_option_id: typeof answer === "string" ? answer : undefined,
          text_answer: typeof answer === "object" ? answer.text : undefined,
        }),
      );

      const attemptResult = await courseService.submitQuizAttempt(
        quizId,
        answerArray as any,
      );
      setResult(attemptResult);
      return attemptResult;
    } catch (err) {
      const message =
        err instanceof ApiRequestError
          ? err.getFirstError()
          : "Gagal mengirim jawaban";
      setError(message);
      throw err;
    } finally {
      setIsSubmitting(false);
    }
  }, [quizId, answers]);

  const currentQuestion = questions[currentQuestionIndex] || null;
  const answeredCount = answers.size;
  const isComplete = answeredCount === questions.length;

  return {
    quiz,
    questions,
    currentQuestion,
    currentQuestionIndex,
    answers,
    isLoading,
    isSubmitting,
    error,
    result,
    startAttempt,
    setAnswer,
    nextQuestion,
    prevQuestion,
    goToQuestion,
    submitAttempt,
    answeredCount,
    totalQuestions: questions.length,
    isComplete,
    isFirstQuestion: currentQuestionIndex === 0,
    isLastQuestion: currentQuestionIndex === questions.length - 1,
  };
}
