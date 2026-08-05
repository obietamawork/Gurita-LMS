import api from "./api";
import { secureStorage, isRateLimited } from "./security";

// Types
export interface User {
  id: string;
  name: string;
  email: string;
  role: "admin" | "guru" | "siswa" | "auditor";
  avatar?: string;
  email_verified_at?: string;
  phone?: string;
  bio?: string;
  two_factor_enabled?: boolean;
  last_login_at?: string;
  created_at: string;
  updated_at: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
  remember?: boolean;
}

export interface RegisterData {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
  role?: "guru" | "siswa";
}

export interface AuthResponse {
  user: User;
  token: string;
  expires_at: string;
  refresh_token?: string;
}

export interface PasswordResetRequest {
  email: string;
}

export interface PasswordResetData {
  token: string;
  email: string;
  password: string;
  password_confirmation: string;
}

export interface ChangePasswordData {
  current_password: string;
  password: string;
  password_confirmation: string;
}

export interface TwoFactorSetup {
  qr_code: string;
  secret: string;
  recovery_codes: string[];
}

// Token management
const TOKEN_KEY = "auth_token";
const REFRESH_TOKEN_KEY = "refresh_token";
const USER_KEY = "auth_user";

// Auth Service
const authService = {
  // =====================
  // Token Management
  // =====================

  getToken(): string | null {
    return localStorage.getItem("token") || secureStorage.get<string>(TOKEN_KEY);
  },

  setToken(token: string, expiresAt?: string): void {
    // Calculate TTL from expiresAt if provided, default to 24 hours
    const ttl = expiresAt
      ? Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)
      : 86400;

    secureStorage.set(TOKEN_KEY, token, ttl > 0 ? ttl : 86400);
    localStorage.setItem("token", token);
  },

  removeToken(): void {
    secureStorage.remove(TOKEN_KEY);
    secureStorage.remove(REFRESH_TOKEN_KEY);
    secureStorage.remove(USER_KEY);
    localStorage.removeItem("token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("user");
  },

  getUser(): User | null {
    return secureStorage.get<User>(USER_KEY);
  },

  setUser(user: User): void {
    secureStorage.set(USER_KEY, user, 86400);
  },

  isAuthenticated(): boolean {
    return !!this.getToken();
  },

  // =====================
  // Authentication
  // =====================

  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    // Rate limiting
    if (isRateLimited("login", 5, 60000)) {
      throw new Error(
        "Terlalu banyak percobaan login. Silakan tunggu beberapa saat.",
      );
    }

    const response = await api.post<{ data: AuthResponse }>(
      "/auth/login",
      credentials,
    );
    const { token, user, expires_at, refresh_token } = response.data.data;

    this.setToken(token, expires_at);
    this.setUser(user);

    if (refresh_token) {
      secureStorage.set(REFRESH_TOKEN_KEY, refresh_token, 604800); // 7 days
    }

    return response.data.data;
  },

  async register(data: RegisterData): Promise<AuthResponse> {
    // Rate limiting
    if (isRateLimited("register", 3, 300000)) {
      throw new Error(
        "Terlalu banyak percobaan registrasi. Silakan tunggu beberapa saat.",
      );
    }

    const response = await api.post<{ data: AuthResponse }>(
      "/auth/register",
      data,
    );
    const { token, user, expires_at } = response.data.data;

    this.setToken(token, expires_at);
    this.setUser(user);

    return response.data.data;
  },

  async logout(): Promise<void> {
    try {
      await api.post("/auth/logout");
    } catch {
      // Ignore errors during logout
    } finally {
      this.removeToken();
    }
  },

  async refreshToken(): Promise<AuthResponse> {
    const refreshToken = secureStorage.get<string>(REFRESH_TOKEN_KEY);

    if (!refreshToken) {
      throw new Error("No refresh token available");
    }

    const response = await api.post<{ data: AuthResponse }>("/auth/refresh", {
      refresh_token: refreshToken,
    });

    const { token, user, expires_at, refresh_token } = response.data.data;

    this.setToken(token, expires_at);
    this.setUser(user);

    if (refresh_token) {
      secureStorage.set(REFRESH_TOKEN_KEY, refresh_token, 604800);
    }

    return response.data.data;
  },

  // =====================
  // Profile
  // =====================

  async getProfile(): Promise<User> {
    const response = await api.get<{ data: User | { user: User } }>("/auth/me");
    const user = "user" in response.data.data ? response.data.data.user : response.data.data;
    this.setUser(user);
    return user;
  },

  async updateProfile(data: Partial<User>): Promise<User> {
    const response = await api.put<{ data: User }>("/profile", data);
    const user = response.data.data;
    this.setUser(user);
    return user;
  },

  async updateAvatar(file: File): Promise<User> {
    const formData = new FormData();
    formData.append("avatar", file);

    const response = await api.post<{ data: User }>(
      "/profile/avatar",
      formData,
      {
        headers: { "Content-Type": "multipart/form-data" },
      },
    );

    const user = response.data.data;
    this.setUser(user);
    return user;
  },

  // =====================
  // Password Management
  // =====================

  async changePassword(data: ChangePasswordData): Promise<void> {
    await api.put("/profile/password", data);
  },

  async requestPasswordReset(data: PasswordResetRequest): Promise<void> {
    // Rate limiting
    if (isRateLimited("password-reset", 3, 300000)) {
      throw new Error(
        "Terlalu banyak permintaan reset password. Silakan tunggu beberapa saat.",
      );
    }

    await api.post("/auth/forgot-password", data);
  },

  async resetPassword(data: PasswordResetData): Promise<void> {
    await api.post("/auth/reset-password", data);
  },

  // =====================
  // Email Verification
  // =====================

  async sendVerificationEmail(): Promise<void> {
    // Rate limiting
    if (isRateLimited("verification-email", 3, 300000)) {
      throw new Error(
        "Terlalu banyak permintaan verifikasi. Silakan tunggu beberapa saat.",
      );
    }

    await api.post("/auth/email/verify/resend");
  },

  async verifyEmail(token: string): Promise<void> {
    await api.post("/auth/email/verify", { token });

    // Refresh user data
    await this.getProfile();
  },

  // =====================
  // Two-Factor Authentication
  // =====================

  async enable2FA(): Promise<TwoFactorSetup> {
    const response = await api.post<{ data: TwoFactorSetup }>(
      "/profile/2fa/setup",
    );
    return response.data.data;
  },

  async confirm2FA(code: string): Promise<string[]> {
    const response = await api.post<{ data: { recovery_codes: string[] } }>(
      "/profile/2fa/confirm",
      { otp: code },
    );
    return response.data.data.recovery_codes;
  },

  async disable2FA(currentPassword: string, otp: string): Promise<void> {
    await api.post("/profile/2fa/disable", {
      current_password: currentPassword,
      otp,
    });

    // Refresh user data
    await this.getProfile();
  },

  async verify2FA(
    challengeId: string,
    code: string,
    useRecoveryCode = false,
  ): Promise<AuthResponse> {
    const response = await api.post<{ data: AuthResponse }>(
      "/auth/2fa/verify",
      {
        challenge_id: challengeId,
        ...(useRecoveryCode ? { recovery_code: code } : { otp: code }),
      },
    );
    const { token, user, expires_at } = response.data.data;

    this.setToken(token, expires_at);
    this.setUser(user);

    return response.data.data;
  },

  async getRecoveryCodes(): Promise<string[]> {
    throw new Error(
      "Recovery-code viewing is not exposed by the current backend API contract.",
    );
  },

  async regenerateRecoveryCodes(
    currentPassword: string,
    otp: string,
  ): Promise<string[]> {
    const response = await api.post<{ data: { recovery_codes: string[] } }>(
      "/profile/2fa/recovery-codes/regenerate",
      { current_password: currentPassword, otp },
    );
    return response.data.data.recovery_codes;
  },

  // =====================
  // Sessions
  // =====================

  async getSessions(): Promise<{
    current_session: {
      id: string;
      ip_address: string;
      user_agent: string;
      last_active: string;
    };
    other_sessions: Array<{
      id: string;
      ip_address: string;
      user_agent: string;
      last_active: string;
    }>;
  }> {
    throw new Error(
      "Self-service session listing is not exposed by the current backend API contract. Use auditor active-session routes for privileged monitoring.",
    );
  },

  async terminateSession(sessionId: string): Promise<void> {
    throw new Error(
      "Self-service session termination is not exposed by the current backend API contract. Use auditor session termination routes for privileged monitoring.",
    );
  },

  async terminateAllOtherSessions(): Promise<void> {
    throw new Error(
      "Self-service session termination is not exposed by the current backend API contract. Use auditor session termination routes for privileged monitoring.",
    );
  },

  // =====================
  // Authorization Helpers
  // =====================

  hasRole(role: User["role"] | User["role"][]): boolean {
    const user = this.getUser();
    if (!user) return false;

    if (Array.isArray(role)) {
      return role.includes(user.role);
    }

    return user.role === role;
  },

  isAdmin(): boolean {
    return this.hasRole("admin");
  },

  isTeacher(): boolean {
    return this.hasRole(["admin", "guru"]);
  },

  isStudent(): boolean {
    return this.hasRole("siswa");
  },

  isAuditor(): boolean {
    return this.hasRole("auditor");
  },

  canManageCourses(): boolean {
    return this.hasRole(["admin", "guru"]);
  },

  canAccessAdmin(): boolean {
    return this.hasRole(["admin", "auditor"]);
  },
};

// Export default instance
export default authService;

// Export type for use in components
export type AuthService = typeof authService;
