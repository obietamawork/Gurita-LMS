import { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Shield, AlertTriangle, Lock } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface RoleGuardProps {
  children: ReactNode;
  allowedRoles: string[];
  fallback?: ReactNode;
  redirectTo?: string;
  showAccessDenied?: boolean;
}

/**
 * RoleGuard Component
 *
 * Zero Trust Security Model Implementation:
 * - Deny by Default: Access is denied unless explicitly granted
 * - Least Privilege: Users only access what their role permits
 * - Role-Based Access Control (RBAC): Permission based on user roles
 *
 * @param children - Content to render if access is granted
 * @param allowedRoles - Array of roles that can access this content
 * @param fallback - Optional custom component to show when access denied
 * @param redirectTo - Optional URL to redirect when access denied
 * @param showAccessDenied - Show access denied message instead of hiding content
 */
export default function RoleGuard({
  children,
  allowedRoles,
  fallback,
  redirectTo,
  showAccessDenied = true,
}: RoleGuardProps) {
  const { user, isAuthenticated, hasAnyRole, isLoading } = useAuth();

  // Still loading auth state
  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  // Not authenticated - redirect to login
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  // Check if user has any of the allowed roles
  const hasAccess = hasAnyRole(allowedRoles);

  // Access granted - render children
  if (hasAccess) {
    return <>{children}</>;
  }

  // Access denied - redirect if specified
  if (redirectTo) {
    return <Navigate to={redirectTo} replace />;
  }

  // Access denied - show custom fallback if provided
  if (fallback) {
    return <>{fallback}</>;
  }

  // Access denied - show default access denied message
  if (showAccessDenied) {
    return (
      <AccessDeniedMessage allowedRoles={allowedRoles} userRoles={user.roles} />
    );
  }

  // Hide content completely
  return null;
}

interface AccessDeniedMessageProps {
  allowedRoles: string[];
  userRoles: string[];
}

function AccessDeniedMessage({
  allowedRoles,
  userRoles,
}: AccessDeniedMessageProps) {
  return (
    <div className="flex items-center justify-center min-h-[400px] p-4">
      <Card className="max-w-md w-full border-destructive/50">
        <CardHeader className="text-center">
          <div className="mx-auto w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mb-4">
            <Shield className="h-8 w-8 text-destructive" />
          </div>
          <CardTitle className="flex items-center justify-center gap-2">
            <Lock className="h-5 w-5" />
            Akses Ditolak
          </CardTitle>
          <CardDescription>
            Anda tidak memiliki izin untuk mengakses halaman ini
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-muted/50 rounded-lg p-4 space-y-2">
            <div className="flex items-start gap-2 text-sm">
              <AlertTriangle className="h-4 w-4 text-amber-500 mt-0.5 flex-shrink-0" />
              <div>
                <p className="font-medium">Zero Trust Security</p>
                <p className="text-muted-foreground text-xs">
                  Sistem menggunakan model keamanan "deny by default" dimana
                  akses hanya diberikan kepada role yang diizinkan.
                </p>
              </div>
            </div>
          </div>

          <div className="text-sm space-y-2">
            <p className="text-muted-foreground">
              <span className="font-medium">Role Anda:</span>{" "}
              <span className="text-foreground">{userRoles.join(", ")}</span>
            </p>
            <p className="text-muted-foreground">
              <span className="font-medium">Role yang Dibutuhkan:</span>{" "}
              <span className="text-foreground">
                {allowedRoles.join(" atau ")}
              </span>
            </p>
          </div>

          <div className="flex gap-2 pt-4">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => window.history.back()}
            >
              Kembali
            </Button>
            <Button
              className="flex-1"
              onClick={() => (window.location.href = "/dashboard")}
            >
              Ke Dashboard
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Utility component for inline role checking
interface RequireRoleProps {
  roles: string[];
  children: ReactNode;
  fallback?: ReactNode;
}

export function RequireRole({
  roles,
  children,
  fallback = null,
}: RequireRoleProps) {
  const { hasAnyRole, isAuthenticated } = useAuth();

  if (!isAuthenticated) return null;

  if (hasAnyRole(roles)) {
    return <>{children}</>;
  }

  return <>{fallback}</>;
}

// HOC for role-based access control
export function withRoleGuard<P extends object>(
  WrappedComponent: React.ComponentType<P>,
  allowedRoles: string[],
  options?: {
    redirectTo?: string;
    fallback?: ReactNode;
  },
) {
  return function RoleGuardedComponent(props: P) {
    return (
      <RoleGuard
        allowedRoles={allowedRoles}
        redirectTo={options?.redirectTo}
        fallback={options?.fallback}
      >
        <WrappedComponent {...props} />
      </RoleGuard>
    );
  };
}
