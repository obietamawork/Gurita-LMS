import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Loader2 } from "lucide-react";

interface ProtectedRouteProps {
  children: React.ReactNode;
  roles?: string[];
}

/**
 * Helper function to get default dashboard path for user role
 */
function getDefaultDashboard(hasRole: (role: string) => boolean): string {
  if (hasRole("admin")) return "/admin";
  if (hasRole("administrator")) return "/admin";
  if (hasRole("teacher")) return "/teacher";
  if (hasRole("auditor")) return "/auditor";
  if (hasRole("student")) return "/student";
  return "/";
}

export default function ProtectedRoute({
  children,
  roles,
}: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, hasRole } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Check role access - redirect to their proper dashboard if not allowed
  if (roles && roles.length > 0) {
    const hasRequiredRole = roles.some((role) => hasRole(role));
    if (!hasRequiredRole) {
      const defaultDash = getDefaultDashboard(hasRole);
      return <Navigate to={defaultDash} replace />;
    }
  }

  return <>{children}</>;
}
