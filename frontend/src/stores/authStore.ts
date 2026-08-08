import { create } from "zustand";

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  avatar?: string;
  roles: string[];
  permissions: string[];
  email_verified: boolean;
  two_factor_enabled: boolean;
  requires_two_factor_setup?: boolean;
  created_at: string;
  last_login_at?: string;
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setUser: (user: User | null) => void;
  setLoading: (loading: boolean) => void;
  logout: () => void;
  hasRole: (role: string) => boolean;
  hasAnyRole: (roles: string[]) => boolean;
  hasPermission: (permission: string) => boolean;
}

// The access token lives only in an httpOnly cookie the browser controls -
// it is never readable from JS, so there is nothing auth-related left here
// for zustand's persist middleware to safely store. Session state is
// re-derived on load via GET /auth/me (see AuthContext), which succeeds or
// fails based on the cookie the browser already attached.
export const useAuthStore = create<AuthState>()((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,

  setUser: (user) =>
    set({
      user,
      isAuthenticated: !!user,
      isLoading: false,
    }),

  setLoading: (isLoading) => set({ isLoading }),

  logout: () => {
    set({
      user: null,
      isAuthenticated: false,
      isLoading: false,
    });
  },

  hasRole: (role: string) => {
    const { user } = get();
    return user?.roles.includes(role) ?? false;
  },

  hasAnyRole: (roles: string[]) => {
    const { user } = get();
    if (!user || !user.roles) return false;
    return roles.some((role) => user.roles.includes(role));
  },

  hasPermission: (permission: string) => {
    const { user } = get();
    return user?.permissions.includes(permission) ?? false;
  },
}));
