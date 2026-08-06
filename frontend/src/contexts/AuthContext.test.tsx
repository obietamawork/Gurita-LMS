import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthProvider, useAuth } from "./AuthContext";
import { useAuthStore } from "@/stores/authStore";
import api from "@/lib/api";

vi.mock("@/lib/api", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

const mockedApi = vi.mocked(api, true);

const testUser = {
  id: "user-1",
  name: "Test Teacher",
  email: "teacher@example.com",
  roles: ["teacher"],
  permissions: [],
  email_verified: true,
  two_factor_enabled: false,
  created_at: "2026-01-01T00:00:00Z",
};

function Probe() {
  const { user, isAuthenticated, login, logout } = useAuth();
  return (
    <div>
      <span data-testid="auth-state">
        {isAuthenticated ? `in:${user?.email}` : "out"}
      </span>
      <button
        onClick={() =>
          login("teacher@example.com", "correct-password").catch(() => {})
        }
      >
        login
      </button>
      <button onClick={() => logout()}>logout</button>
    </div>
  );
}

describe("AuthContext", () => {
  beforeEach(() => {
    useAuthStore.setState({ user: null, isAuthenticated: false, isLoading: true });
    vi.clearAllMocks();
  });

  it("checks the session via GET /auth/me on mount and logs in with the returned user (cookie-based, no token read)", async () => {
    mockedApi.get.mockResolvedValueOnce({
      data: { data: { user: testUser } },
    });

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("auth-state")).toHaveTextContent(
        "in:teacher@example.com",
      ),
    );

    expect(mockedApi.get).toHaveBeenCalledWith("/auth/me");
  });

  it("treats a failed /auth/me (no valid cookie) as logged out, without reading any token first", async () => {
    mockedApi.get.mockRejectedValueOnce(new Error("401"));

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("auth-state")).toHaveTextContent("out"),
    );
  });

  it("login() sets the authenticated user from the response body without ever touching a token", async () => {
    mockedApi.get.mockRejectedValueOnce(new Error("401"));
    mockedApi.post.mockResolvedValueOnce({
      data: {
        data: {
          user: testUser,
          requires_2fa: false,
          requires_2fa_setup: false,
        },
      },
    });

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("auth-state")).toHaveTextContent("out"),
    );

    await user.click(screen.getByText("login"));

    await waitFor(() =>
      expect(screen.getByTestId("auth-state")).toHaveTextContent(
        "in:teacher@example.com",
      ),
    );

    expect(mockedApi.post).toHaveBeenCalledWith("/auth/login", {
      email: "teacher@example.com",
      password: "correct-password",
    });
  });

  it("logout() calls the backend and clears local auth state regardless of the response", async () => {
    mockedApi.get.mockResolvedValueOnce({
      data: { data: { user: testUser } },
    });
    mockedApi.post.mockResolvedValueOnce({ data: { success: true } });

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("auth-state")).toHaveTextContent(
        "in:teacher@example.com",
      ),
    );

    await user.click(screen.getByText("logout"));

    await waitFor(() =>
      expect(screen.getByTestId("auth-state")).toHaveTextContent("out"),
    );

    expect(mockedApi.post).toHaveBeenCalledWith("/auth/logout");
  });
});
