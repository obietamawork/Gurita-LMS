import { Outlet, Link, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { getMediaUrl } from "@/lib/media";
import {
  GraduationCap,
  LayoutDashboard,
  BookOpen,
  FolderOpen,
  Users,
  Bot,
  ClipboardList,
  LogOut,
  Menu,
  X,
  ChevronDown,
  Activity,
  FileText,
  Trophy,
  PlusCircle,
  User,
  Cog,
  Siren,
  ShieldAlert,
  UserRoundCheck,
} from "lucide-react";
import { useEffect, useState } from "react";

// Navigation umum - hanya AI Assistant yang bisa diakses semua role
const commonNavigation = [
  { name: "AI Assistant", href: "/ai-assistant", icon: Bot },
];

// Teacher navigation
const teacherNavigation = [
  { name: "Dashboard", href: "/teacher", icon: LayoutDashboard },
  { name: "Kursus Saya", href: "/my-courses", icon: FolderOpen },
  { name: "Pusat Review", href: "/teacher/review", icon: ClipboardList },
  { name: "Buat Kursus", href: "/teacher/courses/create", icon: PlusCircle },
];

// Auditor navigation - Security focused
const auditorNavigation = [
  { name: "IDS Center", href: "/auditor/ids", icon: Siren },
  { name: "Log Aktivitas", href: "/admin/audit-logs", icon: ClipboardList },
  { name: "Log Keamanan", href: "/auditor/logs", icon: FileText },
  { name: "Sesi Aktif", href: "/auditor/sessions", icon: Activity },
];

// Student navigation
const studentNavigation = [
  { name: "Dashboard", href: "/student", icon: Trophy },
  { name: "Pembelajaran", href: "/my-enrollments", icon: BookOpen },
];

// Admin navigation
const adminNavigation = [
  { name: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { name: "Kursus", href: "/admin/courses", icon: BookOpen },
  { name: "Kelola Pengguna", href: "/admin/users", icon: Users },
  { name: "Kelola Siswa", href: "/admin/students", icon: GraduationCap },
  { name: "Kelola Guru", href: "/admin/teachers", icon: UserRoundCheck },
  { name: "Kelola Kelas", href: "/admin/classes", icon: FolderOpen },
];

// Display-only role labels. Backend/route-guard checks always key off the
// role slug (e.g. "admin"), never this label — safe to change without
// touching auth logic.
const roleLabels: Record<string, string> = {
  admin: "Superadmin",
  administrator: "Administrator",
  auditor: "Petugas Keamanan",
  teacher: "Guru",
  student: "Siswa",
};

function getRoleLabel(role?: string | null): string {
  if (!role) return "Pengguna";
  return roleLabels[role] || role;
}

const SIDEBAR_COLLAPSE_STORAGE_KEY = "gurita:sidebar-collapsed";

export default function DashboardLayout() {
  const { user, logout, hasRole } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(SIDEBAR_COLLAPSE_STORAGE_KEY) === "true";
  });

  useEffect(() => {
    window.localStorage.setItem(
      SIDEBAR_COLLAPSE_STORAGE_KEY,
      String(desktopCollapsed),
    );
  }, [desktopCollapsed]);

  // A single toggle drives both the mobile overlay (sidebarOpen) and the
  // desktop collapse (desktopCollapsed) state. Only one set of CSS rules
  // actually applies at a given viewport width, so flipping both is safe.
  const toggleSidebar = () => {
    setSidebarOpen((prev) => !prev);
    setDesktopCollapsed((prev) => !prev);
  };

  const isAdmin = hasRole("admin");
  const isAdministrator = hasRole("administrator") && !isAdmin;
  const isTeacher = hasRole("teacher") && !isAdmin && !isAdministrator;
  const isAuditor = hasRole("auditor") && !isAdmin && !isAdministrator;
  const isStudent = hasRole("student");

  // Determine primary navigation based on role (prioritized)
  const getPrimaryNavigation = () => {
    if (isAdmin || isAdministrator) return adminNavigation;
    if (isTeacher) return teacherNavigation;
    if (isAuditor) return auditorNavigation;
    if (isStudent) return studentNavigation;
    return [];
  };

  const primaryNav = getPrimaryNavigation();

  return (
    <div className="min-h-screen bg-background">
      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 bg-card border-r transition-transform duration-300 overflow-hidden",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
          desktopCollapsed
            ? "lg:-translate-x-full"
            : "lg:translate-x-0",
        )}
      >
        <div className="flex flex-col h-full w-64">
          {/* Logo */}
          <div className="flex items-center justify-between h-16 px-4 border-b">
            <Link to="/" className="flex items-center space-x-3">
              <img
                src="/gurita-logo.png"
                alt="Gurita"
                className="h-12 w-12 rounded-xl"
              />
              <div className="flex flex-col">
                <span className="text-xl font-bold leading-tight">Gurita</span>
                <span className="text-[11px] text-muted-foreground leading-tight">
                  SMK N 1 Sragen
                </span>
              </div>
            </Link>
            <button className="lg:hidden" onClick={() => setSidebarOpen(false)}>
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
            {/* Primary Navigation based on Role */}
            <div className="pb-2">
              <p className="px-3 text-xs font-semibold text-muted-foreground uppercase">
                {isAdmin || isAdministrator
                  ? "Admin"
                  : isTeacher
                    ? "Guru"
                    : isAuditor
                      ? "Keamanan"
                      : "Siswa"}
              </p>
            </div>
            {primaryNav.map((item) => {
              const isActive = location.pathname === item.href;
              return (
                <Link
                  key={item.name}
                  to={item.href}
                  className={cn(
                    "flex items-center px-3 py-2 rounded-full text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-foreground/80 hover:bg-accent hover:text-accent-foreground",
                  )}
                  onClick={() => setSidebarOpen(false)}
                >
                  <item.icon className="h-5 w-5 mr-3" />
                  {item.name}
                </Link>
              );
            })}

            {/* Common Navigation - AI Assistant */}
            <div className="pt-4 pb-2">
              <p className="px-3 text-xs font-semibold text-muted-foreground uppercase">
                Alat
              </p>
            </div>
            {commonNavigation.map((item) => {
              const isActive = location.pathname === item.href;
              return (
                <Link
                  key={item.name}
                  to={item.href}
                  className={cn(
                    "flex items-center px-3 py-2 rounded-full text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-foreground/80 hover:bg-accent hover:text-accent-foreground",
                  )}
                  onClick={() => setSidebarOpen(false)}
                >
                  <item.icon className="h-5 w-5 mr-3" />
                  {item.name}
                </Link>
              );
            })}

            {/* Admin also sees Security section */}
            {isAdmin && (
              <>
                <div className="pt-4 pb-2">
                  <p className="px-3 text-xs font-semibold text-muted-foreground uppercase">
                    Keamanan
                  </p>
                </div>
                {auditorNavigation.map((item) => {
                  const isActive = location.pathname === item.href;
                  return (
                    <Link
                      key={item.name}
                      to={item.href}
                      className={cn(
                        "flex items-center px-3 py-2 rounded-md text-sm font-medium transition-colors",
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-muted",
                      )}
                      onClick={() => setSidebarOpen(false)}
                    >
                      <item.icon className="h-5 w-5 mr-3" />
                      {item.name}
                    </Link>
                  );
                })}
              </>
            )}
          </nav>
        </div>
      </aside>

      {/* Main Content */}
      <div
        className={cn(
          "transition-[padding] duration-300",
          desktopCollapsed ? "lg:pl-0" : "lg:pl-64",
        )}
      >
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center h-16 px-4 bg-background border-b lg:px-6">
          <button
            className="mr-4 rounded-md p-2 -m-2 text-foreground/70 transition-colors hover:bg-accent hover:text-accent-foreground"
            onClick={toggleSidebar}
            aria-label={
              desktopCollapsed || !sidebarOpen ? "Buka menu" : "Tutup menu"
            }
          >
            <Menu className="h-6 w-6" />
          </button>

          <div className="flex-1" />

          {/* User menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 rounded-full pl-1 pr-2 py-1 hover:bg-accent transition-colors">
                <UserAvatar
                  name={user?.name || "User"}
                  src={getMediaUrl(user?.avatar)}
                  size="sm"
                />
                <span className="hidden sm:flex flex-col items-start leading-tight">
                  <span className="text-sm font-medium">{user?.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {getRoleLabel(user?.roles?.[0])}
                  </span>
                </span>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div className="flex flex-col">
                  <span className="font-medium">{user?.name}</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {user?.email}
                  </span>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/profile">
                  <User className="h-4 w-4 mr-2" />
                  Profil
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/settings">
                  <Cog className="h-4 w-4 mr-2" />
                  Pengaturan
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={logout}
                className="text-red-500 focus:text-red-600"
              >
                <LogOut className="h-4 w-4 mr-2" />
                Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        {/* Page Content */}
        <main className="p-4 lg:p-6">
          {user?.requires_two_factor_setup && (
            <div className="mb-5 flex flex-col gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950 sm:flex-row sm:items-center sm:justify-between dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-medium">Keamanan akun belum lengkap</p>
                  <p className="text-sm opacity-90">
                    Dashboard tetap dapat dibuka. Aktifkan 2FA sebelum membuat
                    atau mengubah data penting.
                  </p>
                </div>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link to="/profile?setup=2fa">Aktifkan 2FA</Link>
              </Button>
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
