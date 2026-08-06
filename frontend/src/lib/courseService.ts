import api, { ApiRequestError } from "./api";

const unsupportedBackendRoute = (feature: string): never => {
  throw new ApiRequestError(
    `${feature} is not implemented in the current backend API contract.`,
    501,
    "FRONTEND_CONTRACT_UNSUPPORTED",
  );
};

// Types
export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  parent_id?: string;
  course_count?: number;
}

export interface Teacher {
  id: string;
  name: string;
  email: string;
  avatar?: string;
}

export interface Course {
  id: string;
  title: string;
  slug: string;
  description: string;
  short_description?: string;
  thumbnail?: string;
  status: "draft" | "published" | "archived";
  is_featured: boolean;
  category_id: string;
  teacher_id: string;
  category?: Category;
  teacher?: Teacher;
  modules_count?: number;
  lessons_count?: number;
  enrolled_count?: number;
  average_rating?: number;
  created_at: string;
  updated_at: string;
}

export interface Module {
  id: string;
  course_id: string;
  title: string;
  description?: string;
  order: number;
  is_published: boolean;
  lessons?: Lesson[];
  lessons_count?: number;
  created_at: string;
  updated_at: string;
}

export interface Lesson {
  id: string;
  module_id: string;
  title: string;
  content: string;
  content_type: "text" | "video" | "document" | "interactive";
  video_url?: string;
  document_url?: string;
  duration_minutes?: number;
  order: number;
  is_free_preview: boolean;
  is_published: boolean;
  is_completed?: boolean; // For enrolled students
  created_at: string;
  updated_at: string;
}

export interface Enrollment {
  id: string;
  user_id: string;
  course_id: string;
  status: "active" | "completed" | "suspended";
  progress_percentage: number;
  completed_lessons: number;
  total_lessons: number;
  enrolled_at: string;
  completed_at?: string;
  course?: Course;
}

export interface Quiz {
  id: string;
  module_id: string;
  title: string;
  description?: string;
  time_limit_minutes: number;
  passing_score: number;
  max_attempts: number;
  shuffle_questions: boolean;
  shuffle_options: boolean;
  show_correct_answers: boolean;
  is_published: boolean;
  questions_count?: number;
  available_from?: string;
  available_until?: string;
}

export interface QuizQuestion {
  id: string;
  quiz_id: string;
  question_text: string;
  question_type: "multiple_choice" | "true_false" | "short_answer" | "essay";
  options?: QuizOption[];
  points: number;
  order: number;
  explanation?: string;
}

export interface QuizOption {
  id: string;
  question_id: string;
  text: string;
  is_correct: boolean;
  order: number;
}

export interface QuizAttempt {
  id: string;
  quiz_id: string;
  user_id: string;
  score: number;
  max_score: number;
  percentage: number;
  passed: boolean;
  started_at: string;
  completed_at?: string;
  time_spent_seconds?: number;
  answers?: QuizAnswer[];
}

export interface QuizAnswer {
  question_id: string;
  selected_option_id?: string;
  text_answer?: string;
  is_correct: boolean;
  points_earned: number;
}

export interface Assignment {
  id: string;
  module_id: string;
  title: string;
  description: string;
  instructions?: string;
  max_score: number;
  due_date: string;
  allow_late_submission: boolean;
  late_penalty_percent: number;
  max_file_size_mb: number;
  allowed_file_types: string[];
  is_group_assignment: boolean;
  max_group_members?: number;
  is_published: boolean;
  submissions_count?: number;
  my_submission?: Submission;
}

export interface Submission {
  id: string;
  assignment_id: string;
  user_id: string;
  content?: string;
  file_url?: string;
  file_name?: string;
  submitted_at: string;
  is_late: boolean;
  score?: number;
  feedback?: string;
  graded_at?: string;
  graded_by?: string;
}

export interface LessonProgress {
  lesson_id: string;
  user_id: string;
  is_completed: boolean;
  completed_at?: string;
  time_spent_seconds: number;
}

// Course List Params
export interface CourseListParams {
  page?: number;
  per_page?: number;
  search?: string;
  category_id?: string;
  status?: string;
  teacher_id?: string;
  is_featured?: boolean;
  sort_by?: "title" | "created_at" | "enrolled_count" | "rating";
  sort_order?: "asc" | "desc";
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

// Course Service
const courseService = {
  // =====================
  // Courses
  // =====================

  async getCourses(
    params?: CourseListParams,
  ): Promise<PaginatedResponse<Course>> {
    const response = await api.get("/courses", { params });
    return response.data;
  },

  async getCourse(id: string): Promise<Course> {
    const response = await api.get(`/courses/${id}`);
    return response.data.data;
  },

  async createCourse(data: Partial<Course>): Promise<Course> {
    const response = await api.post("/courses", data);
    return response.data.data;
  },

  async updateCourse(id: string, data: Partial<Course>): Promise<Course> {
    const response = await api.put(`/courses/${id}`, data);
    return response.data.data;
  },

  async deleteCourse(id: string): Promise<void> {
    await api.delete(`/courses/${id}`);
  },

  async getMyCourses(
    params?: CourseListParams,
  ): Promise<PaginatedResponse<Course>> {
    const response = await api.get("/my-courses", { params });
    return response.data;
  },

  async publishCourse(id: string): Promise<Course> {
    const response = await api.put(`/courses/${id}`, { status: "published" });
    return response.data.data;
  },

  async archiveCourse(id: string): Promise<Course> {
    const response = await api.put(`/courses/${id}`, { status: "archived" });
    return response.data.data;
  },

  // =====================
  // Enrollments
  // =====================

  async enrollCourse(courseId: string): Promise<Enrollment> {
    const response = await api.post(`/courses/${courseId}/enroll`);
    return response.data.data;
  },

  async getMyEnrollments(params?: {
    status?: string;
    page?: number;
  }): Promise<PaginatedResponse<Enrollment>> {
    const response = await api.get("/my-enrollments", { params });
    return response.data;
  },

  async getEnrollment(courseId: string): Promise<Enrollment> {
    const response = await api.get("/my-enrollments");
    const enrollments = response.data.data?.data || response.data.data || [];
    const enrollment = enrollments.find(
      (item: Enrollment) => `${item.course_id}` === `${courseId}` || `${item.course?.id}` === `${courseId}`,
    );
    if (!enrollment) {
      throw new ApiRequestError("Enrollment not found for this course.", 404);
    }
    return enrollment;
  },

  async getCourseStudents(
    courseId: string,
    params?: { page?: number; search?: string },
  ): Promise<
    PaginatedResponse<
      Enrollment & { user: { id: string; name: string; email: string } }
    >
  > {
    const response = await api.get(`/courses/${courseId}/enrollments`, {
      params,
    });
    return response.data;
  },

  // =====================
  // Modules
  // =====================

  async getModules(courseId: string): Promise<Module[]> {
    const response = await api.get(`/courses/${courseId}/modules`);
    return response.data.data;
  },

  async getModule(courseId: string, moduleId: string): Promise<Module> {
    const response = await api.get(`/courses/${courseId}/modules/${moduleId}`);
    return response.data.data;
  },

  async createModule(courseId: string, data: Partial<Module>): Promise<Module> {
    const response = await api.post(`/courses/${courseId}/modules`, data);
    return response.data.data;
  },

  async updateModule(
    courseId: string,
    moduleId: string,
    data: Partial<Module>,
  ): Promise<Module> {
    const response = await api.put(
      `/courses/${courseId}/modules/${moduleId}`,
      data,
    );
    return response.data.data;
  },

  async deleteModule(courseId: string, moduleId: string): Promise<void> {
    await api.delete(`/courses/${courseId}/modules/${moduleId}`);
  },

  async reorderModules(_courseId: string, _moduleIds: string[]): Promise<void> {
    unsupportedBackendRoute("Module reordering");
  },

  // =====================
  // Lessons
  // =====================

  async getLessons(moduleId: string): Promise<Lesson[]> {
    const response = await api.get(`/modules/${moduleId}/lessons`);
    return response.data.data;
  },

  async getLesson(moduleId: string, lessonId: string): Promise<Lesson> {
    const response = await api.get(`/modules/${moduleId}/lessons/${lessonId}`);
    return response.data.data;
  },

  async createLesson(
    data: Partial<Lesson> & { module_id: string },
  ): Promise<Lesson> {
    const response = await api.post(`/modules/${data.module_id}/lessons`, data);
    return response.data.data;
  },

  async updateLesson(
    moduleId: string,
    lessonId: string,
    data: Partial<Lesson>,
  ): Promise<Lesson> {
    const response = await api.put(
      `/modules/${moduleId}/lessons/${lessonId}`,
      data,
    );
    return response.data.data;
  },

  async deleteLesson(moduleId: string, lessonId: string): Promise<void> {
    await api.delete(`/modules/${moduleId}/lessons/${lessonId}`);
  },

  async markLessonComplete(lessonId: string): Promise<LessonProgress> {
    const response = await api.post(`/lessons/${lessonId}/complete`);
    return response.data.data;
  },

  async markLessonIncomplete(_lessonId: string): Promise<LessonProgress> {
    return unsupportedBackendRoute("Marking lessons incomplete");
  },

  // =====================
  // Quizzes
  // =====================

  async getQuizzes(_moduleId: string): Promise<Quiz[]> {
    return unsupportedBackendRoute("Module quiz listing");
  },

  async getQuiz(
    quizId: string,
  ): Promise<Quiz & { questions?: QuizQuestion[] }> {
    const response = await api.get(`/quizzes/${quizId}`);
    return response.data.data;
  },

  async createQuiz(
    _data: Partial<Quiz> & {
      module_id: string;
      questions?: Partial<QuizQuestion>[];
    },
  ): Promise<Quiz> {
    return unsupportedBackendRoute("Quiz creation through courseService");
  },

  async updateQuiz(_quizId: string, _data: Partial<Quiz>): Promise<Quiz> {
    return unsupportedBackendRoute("Quiz update through courseService");
  },

  async deleteQuiz(_quizId: string): Promise<void> {
    unsupportedBackendRoute("Quiz deletion through courseService");
  },

  async startQuizAttempt(
    quizId: string,
  ): Promise<QuizAttempt & { questions: QuizQuestion[] }> {
    const response = await api.get(`/quizzes/${quizId}`);
    return response.data.data;
  },

  async submitQuizAttempt(
    quizId: string,
    answers: QuizAnswer[],
  ): Promise<QuizAttempt> {
    const response = await api.post(`/quizzes/${quizId}/submit`, { answers });
    return response.data.data;
  },

  async getQuizAttempts(_quizId: string): Promise<QuizAttempt[]> {
    return unsupportedBackendRoute("Quiz attempt listing by quiz");
  },

  async getQuizAttempt(attemptId: string): Promise<QuizAttempt> {
    const response = await api.get(`/quiz-attempts/${attemptId}`);
    return response.data.data;
  },

  // =====================
  // Assignments
  // =====================

  async getAssignments(_moduleId: string): Promise<Assignment[]> {
    return unsupportedBackendRoute("Module assignment listing");
  },

  async getAssignment(_assignmentId: string): Promise<Assignment> {
    return unsupportedBackendRoute("Assignment lookup by assignment id");
  },

  async createAssignment(
    _data: Partial<Assignment> & { module_id: string },
  ): Promise<Assignment> {
    return unsupportedBackendRoute("Assignment creation through courseService");
  },

  async updateAssignment(
    _assignmentId: string,
    _data: Partial<Assignment>,
  ): Promise<Assignment> {
    return unsupportedBackendRoute("Assignment update through courseService");
  },

  async deleteAssignment(_assignmentId: string): Promise<void> {
    unsupportedBackendRoute("Assignment deletion through courseService");
  },

  async submitAssignment(
    _assignmentId: string,
    _data: { content?: string; file?: File },
  ): Promise<Submission> {
    return unsupportedBackendRoute("Assignment submission by assignment id");
  },

  async getSubmissions(
    _assignmentId: string,
    _params?: { page?: number },
  ): Promise<
    PaginatedResponse<
      Submission & { user: { id: string; name: string; email: string } }
    >
  > {
    return unsupportedBackendRoute(
      "Assignment submission listing by assignment id",
    );
  },

  async gradeSubmission(
    _submissionId: string,
    _data: { score: number; feedback?: string },
  ): Promise<Submission> {
    return unsupportedBackendRoute("Assignment grading through courseService");
  },

  // =====================
  // Categories
  // =====================

  async getCategories(): Promise<Category[]> {
    const response = await api.get("/categories");
    return response.data.data;
  },

  // =====================
  // Progress & Stats
  // =====================

  async getCourseProgress(_courseId: string): Promise<{
    total_lessons: number;
    completed_lessons: number;
    progress_percentage: number;
    lessons: LessonProgress[];
  }> {
    return unsupportedBackendRoute("Course progress summary");
  },

  async getCourseStats(_courseId: string): Promise<{
    enrolled_count: number;
    completed_count: number;
    average_progress: number;
    average_quiz_score: number;
  }> {
    return unsupportedBackendRoute("Course statistics summary");
  },
};

export default courseService;
