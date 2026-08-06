// Generic hooks. `useAuth` lives in @/contexts/AuthContext, not here - this
// file used to also export a second, dead `useAuth` backed by the removed
// localStorage-based authService.
export {
  useAsync,
  useDebouncedSearch,
  usePagination,
  useLocalStorage,
  useToggle,
  useForm,
  useCountdown,
  useWindowSize,
} from "./useAuth";

// Course hooks
export {
  useCourses,
  useCourse,
  useCourseManagement,
  useModuleManagement,
  useLessonProgress,
  useMyEnrollments,
  useQuizAttempt,
} from "./useCourse";

// Auditor hooks
export {
  useSecurityStats,
  useSecurityLogs,
  useActiveSessions,
  useBlockedIPs,
} from "./useAuditor";

// Toast hook
export { useToast } from "./useToast";
