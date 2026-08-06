import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import ProtectedRoute from "./ProtectedRoute";
import { useAuth } from "@/contexts/AuthContext";

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: vi.fn(),
}));

const mockedUseAuth = vi.mocked(useAuth);

function renderProtected(roles?: string[], initialPath = "/protected") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/login" element={<div>Login Page</div>} />
        <Route path="/admin" element={<div>Admin Dashboard</div>} />
        <Route path="/teacher" element={<div>Teacher Dashboard</div>} />
        <Route
          path="/protected"
          element={
            <ProtectedRoute roles={roles}>
              <div>Protected Content</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ProtectedRoute", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows a loading state while auth is being resolved", () => {
    mockedUseAuth.mockReturnValue({
      isAuthenticated: false,
      isLoading: true,
      hasRole: vi.fn(() => false),
    } as unknown as ReturnType<typeof useAuth>);

    renderProtected();

    expect(screen.queryByText("Protected Content")).not.toBeInTheDocument();
    expect(screen.queryByText("Login Page")).not.toBeInTheDocument();
  });

  it("redirects unauthenticated users to /login", () => {
    mockedUseAuth.mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      hasRole: vi.fn(() => false),
    } as unknown as ReturnType<typeof useAuth>);

    renderProtected();

    expect(screen.getByText("Login Page")).toBeInTheDocument();
  });

  it("renders children for an authenticated user when no role is required", () => {
    mockedUseAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      hasRole: vi.fn(() => false),
    } as unknown as ReturnType<typeof useAuth>);

    renderProtected();

    expect(screen.getByText("Protected Content")).toBeInTheDocument();
  });

  it("renders children when the user has one of the required roles", () => {
    mockedUseAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      hasRole: (role: string) => role === "teacher",
    } as unknown as ReturnType<typeof useAuth>);

    renderProtected(["teacher", "admin"]);

    expect(screen.getByText("Protected Content")).toBeInTheDocument();
  });

  it("redirects to the user's own dashboard, not the protected content, when the role doesn't match", () => {
    mockedUseAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      hasRole: (role: string) => role === "teacher",
    } as unknown as ReturnType<typeof useAuth>);

    renderProtected(["admin"]);

    expect(screen.queryByText("Protected Content")).not.toBeInTheDocument();
    expect(screen.getByText("Teacher Dashboard")).toBeInTheDocument();
  });
});
