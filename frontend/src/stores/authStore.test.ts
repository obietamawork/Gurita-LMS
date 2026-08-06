import { describe, it, expect, beforeEach, vi } from "vitest";
import { useAuthStore, User } from "./authStore";

const baseUser: User = {
  id: "user-1",
  name: "Test User",
  email: "test@example.com",
  roles: ["teacher"],
  permissions: ["courses.create"],
  email_verified: true,
  two_factor_enabled: false,
  created_at: "2026-01-01T00:00:00Z",
};

describe("authStore", () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      isLoading: true,
    });
  });

  it("starts unauthenticated with no user", () => {
    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.isAuthenticated).toBe(false);
  });

  it("setUser marks the session authenticated and clears loading", () => {
    useAuthStore.getState().setUser(baseUser);
    const state = useAuthStore.getState();
    expect(state.user).toEqual(baseUser);
    expect(state.isAuthenticated).toBe(true);
    expect(state.isLoading).toBe(false);
  });

  it("setUser(null) marks the session unauthenticated", () => {
    useAuthStore.getState().setUser(baseUser);
    useAuthStore.getState().setUser(null);
    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.isAuthenticated).toBe(false);
  });

  it("logout clears user and auth state", () => {
    useAuthStore.getState().setUser(baseUser);
    useAuthStore.getState().logout();
    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.isAuthenticated).toBe(false);
    expect(state.isLoading).toBe(false);
  });

  it("hasRole reflects the current user's roles", () => {
    expect(useAuthStore.getState().hasRole("teacher")).toBe(false);
    useAuthStore.getState().setUser(baseUser);
    expect(useAuthStore.getState().hasRole("teacher")).toBe(true);
    expect(useAuthStore.getState().hasRole("admin")).toBe(false);
  });

  it("hasAnyRole matches if any given role is present", () => {
    useAuthStore.getState().setUser(baseUser);
    expect(useAuthStore.getState().hasAnyRole(["admin", "teacher"])).toBe(
      true,
    );
    expect(useAuthStore.getState().hasAnyRole(["admin", "auditor"])).toBe(
      false,
    );
  });

  it("hasPermission reflects the current user's permissions", () => {
    useAuthStore.getState().setUser(baseUser);
    expect(useAuthStore.getState().hasPermission("courses.create")).toBe(
      true,
    );
    expect(useAuthStore.getState().hasPermission("users.delete")).toBe(
      false,
    );
  });

  // Regression guard for the ASVS P0 fix: the JWT now lives only in an
  // httpOnly cookie. If a future change reintroduces a JS-readable token
  // into this store or localStorage, this test should catch it.
  it("never exposes a token field or touches localStorage", () => {
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem");
    useAuthStore.getState().setUser(baseUser);
    useAuthStore.getState().logout();

    expect(useAuthStore.getState()).not.toHaveProperty("token");
    expect(useAuthStore.getState()).not.toHaveProperty("setToken");
    expect(
      setItemSpy.mock.calls.some(([key]) =>
        /token/i.test(String(key)),
      ),
    ).toBe(false);

    setItemSpy.mockRestore();
  });
});
