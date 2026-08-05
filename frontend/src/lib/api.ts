import axios, {
  AxiosError,
  InternalAxiosRequestConfig,
  AxiosResponse,
} from "axios";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api/v1";

// API Error interface
export interface ApiError {
  success: false;
  message: string;
  error_code?: string;
  code?: string;
  errors?: Record<string, string[]>;
  retry_after?: number;
}

// API Response interface
export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
}

// Custom error class
export class ApiRequestError extends Error {
  public statusCode: number;
  public errorCode?: string;
  public errors?: Record<string, string[]>;
  public retryAfter?: number;

  constructor(
    message: string,
    statusCode: number,
    errorCode?: string,
    errors?: Record<string, string[]>,
    retryAfter?: number,
  ) {
    super(message);
    this.name = "ApiRequestError";
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.errors = errors;
    this.retryAfter = retryAfter;
  }

  // Get first error message from validation errors
  getFirstError(): string {
    if (this.errors) {
      const firstKey = Object.keys(this.errors)[0];
      if (firstKey && this.errors[firstKey].length > 0) {
        return this.errors[firstKey][0];
      }
    }
    return this.message;
  }

  // Check if it's a validation error
  isValidationError(): boolean {
    return this.statusCode === 422;
  }

  // Check if it's an authentication error
  isAuthError(): boolean {
    return this.statusCode === 401;
  }

  // Check if it's a rate limit error
  isRateLimited(): boolean {
    return this.statusCode === 429;
  }
}

const api = axios.create({
  baseURL: API_URL,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
  withCredentials: true,
  timeout: 30000, // 30 seconds timeout
});

// Request interceptor - add token and request tracking
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Add request ID for tracking
    config.headers["X-Request-ID"] = crypto.randomUUID();

    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  },
);

// Response interceptor - handle errors
api.interceptors.response.use(
  (response: AxiosResponse) => response,
  async (error: AxiosError<ApiError> & { config: { _retry?: boolean } }) => {
    const originalRequest = error.config;

    if (error.code === "ECONNABORTED") {
      throw new ApiRequestError(
        "Respons server terlalu lama. Coba pertanyaan yang lebih spesifik atau ulangi beberapa saat lagi.",
        0,
        "TIMEOUT",
      );
    }

    if (error.code === "ERR_CANCELED") {
      throw new ApiRequestError(
        "Permintaan dihentikan.",
        0,
        "REQUEST_CANCELED",
      );
    }

    // Handle network errors
    if (!error.response) {
      throw new ApiRequestError(
        "Tidak dapat terhubung ke server. Periksa koneksi internet Anda.",
        0,
        "NETWORK_ERROR",
      );
    }

    const { status, data } = error.response;

    // Handle 401 Unauthorized
    if (status === 401 && !originalRequest._retry) {
      // Check if it's a token expiry
      if (data?.error_code === "TOKEN_EXPIRED") {
        originalRequest._retry = true;

        // Try to refresh token
        const token = localStorage.getItem("token");
        if (token) {
          try {
            const response = await axios.post(
              `${API_URL}/auth/refresh`,
              {},
              {
                headers: {
                  Authorization: `Bearer ${token}`,
                },
              },
            );

            const { token: newToken } = response.data.data;
            localStorage.setItem("token", newToken);
            originalRequest.headers.Authorization = `Bearer ${newToken}`;

            return api(originalRequest);
          } catch (_refreshError) {
            // Refresh failed, logout user
            localStorage.removeItem("token");
            localStorage.removeItem("user");
            window.location.href = "/login?expired=true";
            throw new ApiRequestError(
              "Sesi Anda telah berakhir. Silakan login kembali.",
              401,
              "SESSION_EXPIRED",
            );
          }
        }
      }

      // No token or invalid token
      localStorage.removeItem("token");
      localStorage.removeItem("user");

      // Only redirect if not already on login page
      if (!window.location.pathname.includes("/login")) {
        window.location.href = "/login";
      }

      throw new ApiRequestError(
        data?.message || "Silakan login untuk melanjutkan.",
        401,
        data?.error_code || "UNAUTHENTICATED",
      );
    }

    // Handle 403 Forbidden
    if (status === 403) {
      const errorCode = data?.error_code || data?.code || "FORBIDDEN";

      throw new ApiRequestError(
        data?.message ||
          "Anda tidak memiliki akses untuk melakukan tindakan ini.",
        403,
        errorCode,
      );
    }

    // Handle 404 Not Found
    if (status === 404) {
      throw new ApiRequestError(
        data?.message || "Data tidak ditemukan.",
        404,
        data?.error_code || "NOT_FOUND",
      );
    }

    // Handle 422 Validation Error
    if (status === 422) {
      throw new ApiRequestError(
        data?.message || "Data yang dikirim tidak valid.",
        422,
        data?.error_code || "VALIDATION_ERROR",
        data?.errors,
      );
    }

    // Handle 429 Rate Limited
    if (status === 429) {
      throw new ApiRequestError(
        data?.message || "Terlalu banyak permintaan. Silakan tunggu sebentar.",
        429,
        data?.error_code || "RATE_LIMITED",
        undefined,
        data?.retry_after,
      );
    }

    // Handle 500+ Server Errors
    if (status >= 500) {
      throw new ApiRequestError(
        data?.message ||
          "Terjadi kesalahan pada server. Silakan coba lagi nanti.",
        status,
        data?.error_code || "SERVER_ERROR",
      );
    }

    // Generic error
    throw new ApiRequestError(
      data?.message || "Terjadi kesalahan. Silakan coba lagi.",
      status,
      data?.error_code,
    );
  },
);

// Helper functions for common operations
export const apiHelpers = {
  // Check if user is authenticated
  isAuthenticated(): boolean {
    return !!localStorage.getItem("token");
  },

  // Get current token
  getToken(): string | null {
    return localStorage.getItem("token");
  },

  // Set token
  setToken(token: string): void {
    localStorage.setItem("token", token);
  },

  // Clear auth data
  clearAuth(): void {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  },

  // Format validation errors for form
  formatValidationErrors(
    errors?: Record<string, string[]>,
  ): Record<string, string> {
    if (!errors) return {};

    const formatted: Record<string, string> = {};
    for (const [key, messages] of Object.entries(errors)) {
      formatted[key] = messages[0] || "Invalid value";
    }
    return formatted;
  },

  // Handle API error with toast
  handleError(
    error: unknown,
    showToast?: (message: string, type: "error") => void,
  ): string {
    if (error instanceof ApiRequestError) {
      const message = error.isValidationError()
        ? error.getFirstError()
        : error.message;
      showToast?.(message, "error");
      return message;
    }

    const message = "Terjadi kesalahan tidak terduga";
    showToast?.(message, "error");
    return message;
  },
};

export default api;
