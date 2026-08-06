import { Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Loader2 } from "lucide-react";

/**
 * Redirect user ke dashboard sesuai dengan role mereka
 * Priority: admin > teacher > auditor > student
 */
export default function RoleDashboardRedirect() {
  const { isAuthenticated, isLoading, hasRole } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Redirect based on role priority
  if (hasRole("admin") || hasRole("administrator")) {
    return <Navigate to="/admin" replace />;
  }

  if (hasRole("teacher")) {
    return <Navigate to="/teacher" replace />;
  }

  if (hasRole("auditor")) {
    return <Navigate to="/auditor" replace />;
  }

  if (hasRole("student")) {
    return <Navigate to="/student" replace />;
  }

  // Fallback - shouldn't happen if user has a role
  return <Navigate to="/" replace />;
}
