import { createContext, useContext, useEffect, ReactNode } from "react";
import { useAuthStore, User } from "@/stores/authStore";
import api from "@/lib/api";

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (
    email: string,
    password: string,
  ) => Promise<{
    requires2FASetup: boolean;
    requires2FA: boolean;
    challengeId?: string;
  }>;
  verifyTwoFactor: (
    challengeId: string,
    code: string,
    useRecoveryCode?: boolean,
  ) => Promise<void>;
  register: (
    name: string,
    email: string,
    password: string,
    password_confirmation: string,
  ) => Promise<void>;
  logout: () => Promise<void>;
  hasRole: (role: string) => boolean;
  hasAnyRole: (roles: string[]) => boolean;
  hasPermission: (permission: string) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const {
    user,
    isAuthenticated,
    isLoading,
    setUser,
    logout: storeLogout,
    hasRole,
    hasAnyRole,
    hasPermission,
  } = useAuthStore();

  // Check authentication on mount by asking the backend directly - the
  // httpOnly cookie (if any) is attached automatically, and there is no
  // JS-readable token to check first.
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const response = await api.get("/auth/me");
        setUser(response.data.data.user);
      } catch {
        storeLogout();
      }
    };

    checkAuth();
  }, [setUser, storeLogout]);

  const login = async (email: string, password: string) => {
    let response;
    let lastError: unknown;

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        response = await api.post("/auth/login", { email, password });
        break;
      } catch (error: any) {
        lastError = error;
        const networkError = !error?.statusCode || error?.statusCode === 0;
        if (!networkError || attempt === 2) {
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, 1200));
      }
    }

    if (!response) {
      throw lastError;
    }

    const { user, requires_2fa_setup, requires_2fa, challenge_id } =
      response.data.data;

    if (!requires_2fa) {
      setUser(user);
    }

    return {
      requires2FASetup: !!requires_2fa_setup,
      requires2FA: !!requires_2fa,
      challengeId: challenge_id,
    };
  };

  const verifyTwoFactor = async (
    challengeId: string,
    code: string,
    useRecoveryCode = false,
  ) => {
    const response = await api.post("/auth/2fa/verify", {
      challenge_id: challengeId,
      ...(useRecoveryCode ? { recovery_code: code } : { otp: code }),
    });
    const { user } = response.data.data;

    setUser(user);
  };

  const register = async (
    name: string,
    email: string,
    password: string,
    password_confirmation: string,
  ) => {
    const response = await api.post("/auth/register", {
      name,
      email,
      password,
      password_confirmation,
    });
    const { user } = response.data.data;

    setUser(user);
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Ignore error
    } finally {
      storeLogout();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isLoading,
        login,
        verifyTwoFactor,
        register,
        logout,
        hasRole,
        hasAnyRole,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
