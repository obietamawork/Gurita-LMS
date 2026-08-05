import { useState, useCallback, useEffect, useRef } from "react";
import authService, {
  User,
  LoginCredentials,
  RegisterData,
  AuthResponse,
} from "../lib/authService";
import { ApiRequestError } from "../lib/api";

// =====================
// Auth Hook
// =====================

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}

export function useAuth() {
  const [state, setState] = useState<AuthState>({
    user: authService.getUser(),
    isAuthenticated: authService.isAuthenticated(),
    isLoading: false,
    error: null,
  });

  const login = useCallback(
    async (credentials: LoginCredentials): Promise<AuthResponse> => {
      setState((prev) => ({ ...prev, isLoading: true, error: null }));
      try {
        const response = await authService.login(credentials);
        setState({
          user: response.user,
          isAuthenticated: true,
          isLoading: false,
          error: null,
        });
        return response;
      } catch (err) {
        const message =
          err instanceof ApiRequestError
            ? err.getFirstError()
            : err instanceof Error
              ? err.message
              : "Login gagal";
        setState((prev) => ({ ...prev, isLoading: false, error: message }));
        throw err;
      }
    },
    [],
  );

  const register = useCallback(
    async (data: RegisterData): Promise<AuthResponse> => {
      setState((prev) => ({ ...prev, isLoading: true, error: null }));
      try {
        const response = await authService.register(data);
        setState({
          user: response.user,
          isAuthenticated: true,
          isLoading: false,
          error: null,
        });
        return response;
      } catch (err) {
        const message =
          err instanceof ApiRequestError
            ? err.getFirstError()
            : err instanceof Error
              ? err.message
              : "Registrasi gagal";
        setState((prev) => ({ ...prev, isLoading: false, error: message }));
        throw err;
      }
    },
    [],
  );

  const logout = useCallback(async () => {
    setState((prev) => ({ ...prev, isLoading: true }));
    try {
      await authService.logout();
    } finally {
      setState({
        user: null,
        isAuthenticated: false,
        isLoading: false,
        error: null,
      });
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!authService.isAuthenticated()) return;

    try {
      const user = await authService.getProfile();
      setState((prev) => ({ ...prev, user }));
    } catch {
      // If profile refresh fails, user might be logged out
      if (!authService.isAuthenticated()) {
        setState({
          user: null,
          isAuthenticated: false,
          isLoading: false,
          error: null,
        });
      }
    }
  }, []);

  const clearError = useCallback(() => {
    setState((prev) => ({ ...prev, error: null }));
  }, []);

  // Authorization helpers
  const hasRole = useCallback((role: User["role"] | User["role"][]) => {
    return authService.hasRole(role);
  }, []);

  const isAdmin = authService.isAdmin();
  const isTeacher = authService.isTeacher();
  const isStudent = authService.isStudent();
  const isAuditor = authService.isAuditor();
  const canManageCourses = authService.canManageCourses();
  const canAccessAdmin = authService.canAccessAdmin();

  return {
    ...state,
    login,
    register,
    logout,
    refreshProfile,
    clearError,
    hasRole,
    isAdmin,
    isTeacher,
    isStudent,
    isAuditor,
    canManageCourses,
    canAccessAdmin,
  };
}

// =====================
// Async Hook
// =====================

interface AsyncState<T> {
  data: T | null;
  isLoading: boolean;
  error: string | null;
}

interface UseAsyncOptions<T> {
  onSuccess?: (data: T) => void;
  onError?: (error: Error) => void;
  immediate?: boolean;
}

export function useAsync<T, Args extends unknown[] = []>(
  asyncFn: (...args: Args) => Promise<T>,
  options: UseAsyncOptions<T> = {},
) {
  const [state, setState] = useState<AsyncState<T>>({
    data: null,
    isLoading: false,
    error: null,
  });

  const mountedRef = useRef(true);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const execute = useCallback(
    async (...args: Args): Promise<T | null> => {
      setState((prev) => ({ ...prev, isLoading: true, error: null }));

      try {
        const data = await asyncFn(...args);

        if (mountedRef.current) {
          setState({ data, isLoading: false, error: null });
          options.onSuccess?.(data);
        }

        return data;
      } catch (err) {
        const message =
          err instanceof ApiRequestError
            ? err.getFirstError()
            : err instanceof Error
              ? err.message
              : "Terjadi kesalahan";

        if (mountedRef.current) {
          setState((prev) => ({ ...prev, isLoading: false, error: message }));
          options.onError?.(err instanceof Error ? err : new Error(message));
        }

        return null;
      }
    },
    [asyncFn, options],
  );

  const reset = useCallback(() => {
    setState({ data: null, isLoading: false, error: null });
  }, []);

  return {
    ...state,
    execute,
    reset,
  };
}

// =====================
// Debounced Search Hook
// =====================

export function useDebouncedSearch<T>(
  searchFn: (query: string) => Promise<T>,
  delay: number = 300,
) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mountedRef = useRef(true);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (!query.trim()) {
      setResults(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    if (timeoutRef.current) clearTimeout(timeoutRef.current);

    timeoutRef.current = setTimeout(async () => {
      try {
        const data = await searchFn(query);
        if (mountedRef.current) {
          setResults(data);
          setIsLoading(false);
        }
      } catch (err) {
        if (mountedRef.current) {
          const message =
            err instanceof ApiRequestError
              ? err.getFirstError()
              : "Pencarian gagal";
          setError(message);
          setIsLoading(false);
        }
      }
    }, delay);
  }, [query, searchFn, delay]);

  return {
    query,
    setQuery,
    results,
    isLoading,
    error,
    clear: () => {
      setQuery("");
      setResults(null);
      setError(null);
    },
  };
}

// =====================
// Pagination Hook
// =====================

interface PaginationState {
  page: number;
  perPage: number;
  total: number;
  lastPage: number;
}

export function usePagination(
  initialPage: number = 1,
  initialPerPage: number = 10,
) {
  const [pagination, setPagination] = useState<PaginationState>({
    page: initialPage,
    perPage: initialPerPage,
    total: 0,
    lastPage: 1,
  });

  const setPage = useCallback((page: number) => {
    setPagination((prev) => ({
      ...prev,
      page: Math.max(1, Math.min(page, prev.lastPage)),
    }));
  }, []);

  const setPerPage = useCallback((perPage: number) => {
    setPagination((prev) => ({ ...prev, perPage, page: 1 }));
  }, []);

  const setTotal = useCallback((total: number, lastPage: number) => {
    setPagination((prev) => ({ ...prev, total, lastPage }));
  }, []);

  const nextPage = useCallback(() => {
    setPagination((prev) => ({
      ...prev,
      page: Math.min(prev.page + 1, prev.lastPage),
    }));
  }, []);

  const prevPage = useCallback(() => {
    setPagination((prev) => ({
      ...prev,
      page: Math.max(prev.page - 1, 1),
    }));
  }, []);

  const reset = useCallback(() => {
    setPagination({
      page: initialPage,
      perPage: initialPerPage,
      total: 0,
      lastPage: 1,
    });
  }, [initialPage, initialPerPage]);

  return {
    ...pagination,
    setPage,
    setPerPage,
    setTotal,
    nextPage,
    prevPage,
    reset,
    hasNext: pagination.page < pagination.lastPage,
    hasPrev: pagination.page > 1,
  };
}

// =====================
// Local Storage Hook
// =====================

export function useLocalStorage<T>(
  key: string,
  initialValue: T,
): [T, (value: T | ((prev: T) => T)) => void] {
  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch {
      return initialValue;
    }
  });

  const setValue = useCallback(
    (value: T | ((prev: T) => T)) => {
      setStoredValue((prev) => {
        const newValue = value instanceof Function ? value(prev) : value;

        try {
          window.localStorage.setItem(key, JSON.stringify(newValue));
        } catch {
          console.error("Failed to save to localStorage");
        }

        return newValue;
      });
    },
    [key],
  );

  return [storedValue, setValue];
}

// =====================
// Toggle Hook
// =====================

export function useToggle(
  initialValue: boolean = false,
): [boolean, () => void, (value: boolean) => void] {
  const [value, setValue] = useState(initialValue);

  const toggle = useCallback(() => setValue((v) => !v), []);
  const set = useCallback((v: boolean) => setValue(v), []);

  return [value, toggle, set];
}

// =====================
// Form Hook
// =====================

interface FormState<T> {
  values: T;
  errors: Partial<Record<keyof T, string>>;
  touched: Partial<Record<keyof T, boolean>>;
  isSubmitting: boolean;
  isValid: boolean;
}

interface UseFormOptions<T> {
  initialValues: T;
  validate?: (values: T) => Partial<Record<keyof T, string>>;
  onSubmit: (values: T) => Promise<void>;
}

export function useForm<T extends Record<string, unknown>>({
  initialValues,
  validate,
  onSubmit,
}: UseFormOptions<T>) {
  const [state, setState] = useState<FormState<T>>({
    values: initialValues,
    errors: {},
    touched: {},
    isSubmitting: false,
    isValid: true,
  });

  const setFieldValue = useCallback(
    <K extends keyof T>(field: K, value: T[K]) => {
      setState((prev) => ({
        ...prev,
        values: { ...prev.values, [field]: value },
      }));
    },
    [],
  );

  const setFieldTouched = useCallback(
    <K extends keyof T>(field: K, touched: boolean = true) => {
      setState((prev) => ({
        ...prev,
        touched: { ...prev.touched, [field]: touched },
      }));
    },
    [],
  );

  const setFieldError = useCallback(
    <K extends keyof T>(field: K, error: string | undefined) => {
      setState((prev) => ({
        ...prev,
        errors: { ...prev.errors, [field]: error },
      }));
    },
    [],
  );

  const validateForm = useCallback(() => {
    if (!validate) return {};

    const errors = validate(state.values);
    setState((prev) => ({
      ...prev,
      errors,
      isValid: Object.keys(errors).length === 0,
    }));

    return errors;
  }, [validate, state.values]);

  const handleSubmit = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();

      const errors = validateForm();
      if (Object.keys(errors).length > 0) return;

      setState((prev) => ({ ...prev, isSubmitting: true }));

      try {
        await onSubmit(state.values);
      } catch (err) {
        if (err instanceof ApiRequestError && err.errors) {
          const fieldErrors: Partial<Record<keyof T, string>> = {};
          for (const [field, messages] of Object.entries(err.errors)) {
            if (field in state.values) {
              fieldErrors[field as keyof T] = Array.isArray(messages)
                ? messages[0]
                : messages;
            }
          }
          setState((prev) => ({ ...prev, errors: fieldErrors }));
        }
        throw err;
      } finally {
        setState((prev) => ({ ...prev, isSubmitting: false }));
      }
    },
    [validateForm, onSubmit, state.values],
  );

  const reset = useCallback(() => {
    setState({
      values: initialValues,
      errors: {},
      touched: {},
      isSubmitting: false,
      isValid: true,
    });
  }, [initialValues]);

  const getFieldProps = useCallback(
    <K extends keyof T>(field: K) => ({
      value: state.values[field],
      onChange: (
        e: React.ChangeEvent<
          HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >,
      ) => {
        setFieldValue(field, e.target.value as T[K]);
      },
      onBlur: () => setFieldTouched(field, true),
      error: state.touched[field] ? state.errors[field] : undefined,
    }),
    [state.values, state.errors, state.touched, setFieldValue, setFieldTouched],
  );

  return {
    ...state,
    setFieldValue,
    setFieldTouched,
    setFieldError,
    validateForm,
    handleSubmit,
    reset,
    getFieldProps,
  };
}

// =====================
// Countdown Hook
// =====================

export function useCountdown(targetDate: Date | null, onComplete?: () => void) {
  const [timeLeft, setTimeLeft] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    total: number;
  } | null>(null);

  useEffect(() => {
    if (!targetDate) {
      setTimeLeft(null);
      return;
    }

    const calculateTimeLeft = () => {
      const difference = targetDate.getTime() - Date.now();

      if (difference <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0, total: 0 });
        onComplete?.();
        return;
      }

      setTimeLeft({
        days: Math.floor(difference / (1000 * 60 * 60 * 24)),
        hours: Math.floor((difference / (1000 * 60 * 60)) % 24),
        minutes: Math.floor((difference / (1000 * 60)) % 60),
        seconds: Math.floor((difference / 1000) % 60),
        total: difference,
      });
    };

    calculateTimeLeft();
    const interval = setInterval(calculateTimeLeft, 1000);

    return () => clearInterval(interval);
  }, [targetDate, onComplete]);

  return timeLeft;
}

// =====================
// Window Size Hook
// =====================

export function useWindowSize() {
  const [size, setSize] = useState({
    width: typeof window !== "undefined" ? window.innerWidth : 0,
    height: typeof window !== "undefined" ? window.innerHeight : 0,
  });

  useEffect(() => {
    const handleResize = () => {
      setSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return {
    ...size,
    isMobile: size.width < 768,
    isTablet: size.width >= 768 && size.width < 1024,
    isDesktop: size.width >= 1024,
  };
}
