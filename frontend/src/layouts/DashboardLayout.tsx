import { Outlet, Link, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { getMediaUrl } from "@/lib/media";
import {
  GraduationCap,
  LayoutDashboard,
  BookOpen,
  FolderOpen,
  Users,
  Settings,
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
import { useState } from "react";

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

export default function DashboardLayout() {
  const { user, logout, hasRole } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const isAdmin = hasRole("admin");
  const isTeacher = hasRole("teacher") && !isAdmin;
  const isAuditor = hasRole("auditor") && !isAdmin;
  const isStudent = hasRole("student");

  // Determine primary navigation based on role (prioritized)
  const getPrimaryNavigation = () => {
    if (isAdmin) return adminNavigation;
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
          "fixed inset-y-0 left-0 z-50 w-64 bg-card border-r transform transition-transform duration-300 lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex flex-col h-full">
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
                {isAdmin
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

          {/* User Info */}
          <div className="p-4 border-t">
            <div className="flex items-center space-x-3">
              <Link
                to="/profile"
                className="rounded-full transition-opacity hover:opacity-90"
              >
                <UserAvatar
                  name={user?.name || "User"}
                  src={getMediaUrl(user?.avatar)}
                  size="md"
                />
              </Link>
              <div className="flex-1 min-w-0">
                <Link
                  to="/profile"
                  className="text-sm font-medium truncate block hover:underline"
                >
                  {user?.name}
                </Link>
                <p className="text-xs text-muted-foreground truncate">
                  {user?.roles[0]}
                </p>
              </div>
            </div>
            <div className="flex gap-2 mt-3">
              <Link to="/profile" className="flex-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start"
                >
                  <User className="h-4 w-4 mr-2" />
                  Profil
                </Button>
              </Link>
              <Link to="/settings" className="flex-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start"
                >
                  <Cog className="h-4 w-4 mr-2" />
                  Pengaturan
                </Button>
              </Link>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="w-full mt-2 justify-start text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20"
              onClick={logout}
            >
              <LogOut className="h-4 w-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="lg:pl-64">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center h-16 px-4 bg-background border-b lg:px-6">
          <button
            className="lg:hidden mr-4"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="h-6 w-6" />
          </button>

          <div className="flex-1" />

          {/* User menu - desktop */}
          <div className="hidden lg:flex items-center space-x-4">
            <span className="text-sm text-muted-foreground">{user?.email}</span>
          </div>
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
