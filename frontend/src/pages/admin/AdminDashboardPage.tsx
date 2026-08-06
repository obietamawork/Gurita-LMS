import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import {
  Users,
  BookOpen,
  Activity,
  ShieldCheck,
  Bot,
  ArrowRight,
  UserPlus,
  Siren,
  ShieldAlert,
  ScrollText,
  GraduationCap,
} from "lucide-react";
import api from "@/lib/api";
import { getIDSSummary, type IDSSummary } from "@/lib/auditorService";
import { toWIB } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { useAuth } from "@/contexts/AuthContext";

interface DashboardStats {
  totalUsers: number;
  totalStudents: number;
  totalTeachers: number;
  archivedStudents?: number;
  totalCourses: number;
  publishedCourses?: number;
  draftCourses?: number;
  archivedCourses?: number;
  activeEnrollments: number;
  aiRequestsToday: number;
  securityAlerts: number;
  recentLogins: number;
  serverNow?: string;
}

interface AISummary {
  total_requests_today: number;
  blocked_today: number;
  last_blocked_at?: string | null;
}

const AI_FALLBACK: AISummary = {
  total_requests_today: 0,
  blocked_today: 0,
  last_blocked_at: null,
};

const FALLBACK_STATS: DashboardStats = {
  totalUsers: 0,
  totalStudents: 0,
  totalTeachers: 0,
  archivedStudents: 0,
  totalCourses: 0,
  publishedCourses: 0,
  draftCourses: 0,
  archivedCourses: 0,
  activeEnrollments: 0,
  aiRequestsToday: 0,
  securityAlerts: 0,
  recentLogins: 0,
};

const FALLBACK_IDS: IDSSummary = {
  open_alerts: 0,
  critical_open_alerts: 0,
  resolved_today: 0,
  blocked_ips: 0,
  alerts_last_7_days: 0,
  bruteforce_sources: [],
};

export default function AdminDashboardPage() {
  const { hasRole } = useAuth();
  // Security/IDS/AI-monitoring widgets are Superadmin-only — the
  // "administrator" role has no access to those endpoints and would 403.
  const isSuperadmin = hasRole("admin");
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [idsSummary, setIdsSummary] = useState<IDSSummary | null>(null);
  const [aiSummary, setAiSummary] = useState<AISummary>(AI_FALLBACK);
  const [recentLogins, setRecentLogins] = useState<
    Array<{
      id: string;
      user_name: string;
      user_email: string;
      created_at: string;
      ip_address?: string;
    }>
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    try {
      const [dashboardRes, idsRes, aiRes, loginRes] = await Promise.all([
        api.get("/admin/dashboard-stats"),
        isSuperadmin ? getIDSSummary().catch(() => null) : Promise.resolve(null),
        isSuperadmin
          ? api.get("/admin/ai-logs", { params: { today_only: 1 } }).catch(() => null)
          : Promise.resolve(null),
        isSuperadmin
          ? api.get("/admin/audit-logs", { params: { date: "today" } }).catch(() => null)
          : Promise.resolve(null),
      ]);
      setStats(dashboardRes.data.data);
      setIdsSummary(idsRes);

      if (aiRes?.data?.data) {
        const data = aiRes.data.data;
        setAiSummary({
          total_requests_today:
            Number(data?.summary?.total_today ?? data?.usage_logs?.length ?? 0),
          blocked_today: Number(
            data?.summary?.blocked_today ??
              data?.blocked_attempts?.length ??
              0,
          ),
          last_blocked_at:
            data?.summary?.last_blocked_at ??
            data?.blocked_attempts?.[0]?.created_at ??
            null,
        });
      }

      if (loginRes?.data?.data && Array.isArray(loginRes.data.data)) {
        setRecentLogins(
          loginRes.data.data
            .filter(
              (log: any) =>
                log?.action === "login" || log?.description?.includes?.("logged in"),
            )
            .slice(0, 5),
        );
      }
    } catch (error) {
      setStats(FALLBACK_STATS);
      setIdsSummary(FALLBACK_IDS);
      setAiSummary(AI_FALLBACK);
      setRecentLogins([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Panel Admin</h1>
          <p className="text-muted-foreground mt-1">
            Selamat datang di panel administrasi Gurita LMS - SMK Negeri 1
            Sragen
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild>
            <Link to="/admin/users">
              <UserPlus className="h-4 w-4 mr-2" />
              Kelola Pengguna
            </Link>
          </Button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Total Pengguna
            </CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data">
              {loading ? "..." : stats?.totalUsers ?? 0}
            </div>
            <p className="text-xs text-muted-foreground">
              {loading
                ? "Memuat..."
                : `${stats?.totalTeachers ?? 0} guru, ${stats?.totalStudents ?? 0} siswa${
                    (stats?.archivedStudents ?? 0) > 0
                      ? ` (+${stats?.archivedStudents} diarsipkan)`
                      : ""
                  }`}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Total Kursus
            </CardTitle>
            <BookOpen className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data">
              {loading ? "..." : stats?.totalCourses ?? 0}
            </div>
            <p className="text-xs text-muted-foreground">
              {loading
                ? "Memuat..."
                : `${stats?.publishedCourses ?? 0} published · ${stats?.draftCourses ?? 0} draft · ${stats?.archivedCourses ?? 0} archived`}
            </p>
            <Button
              asChild
              variant="link"
              size="sm"
              className="h-auto px-0 text-xs"
            >
              <Link to="/admin/courses">Lihat semua kursus →</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Penggunaan AI Hari Ini
            </CardTitle>
            <Bot className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data">
              {loading ? "..." : stats?.aiRequestsToday ?? 0}
            </div>
            <p className="text-xs text-muted-foreground">
              {loading
                ? "Memuat..."
                : `${aiSummary.blocked_today ?? 0} permintaan diblokir`}
            </p>
          </CardContent>
        </Card>

        {isSuperadmin && (
          <Card
            className="cursor-pointer transition-shadow hover:shadow-md"
            onClick={() => (window.location.href = "/admin/ai-logs")}
            role="link"
            tabIndex={0}
          >
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Alert Keamanan
              </CardTitle>
              <ShieldCheck className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div
                className={`text-2xl font-bold font-data ${(stats?.securityAlerts ?? 0) > 0 ? "text-red-600" : "text-green-600"}`}
              >
                {loading ? "..." : stats?.securityAlerts ?? 0}
              </div>
              <p className="text-xs text-muted-foreground">
                {(stats?.securityAlerts ?? 0) === 0
                  ? "Sistem aman, tidak ada blokir AI yang tertunda"
                  : "Klik untuk meninjau konten diblokir"}
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Quick Actions */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {isSuperadmin && (
          <Card className="hover:shadow-md transition-shadow border-red-200/60 dark:border-red-900/40">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Siren className="h-5 w-5 text-red-500" />
                IDS Center
              </CardTitle>
              <CardDescription>
                {loading
                  ? "Memuat ringkasan IDS..."
                  : `${idsSummary?.open_alerts || 0} alert terbuka, ${idsSummary?.critical_open_alerts || 0} critical/high`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                <div className="rounded-md border p-2">
                  <div className="text-muted-foreground">Open</div>
                  <div className="text-lg font-semibold">
                    {idsSummary?.open_alerts || 0}
                  </div>
                </div>
                <div className="rounded-md border p-2">
                  <div className="text-muted-foreground">Resolved Today</div>
                  <div className="text-lg font-semibold text-green-600">
                    {idsSummary?.resolved_today || 0}
                  </div>
                </div>
              </div>
              <Button asChild variant="outline" className="w-full">
                <Link to="/auditor/ids">
                  Buka IDS Center
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        )}

        <Card className="hover:shadow-md transition-shadow">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              Kelola Pengguna
            </CardTitle>
            <CardDescription>
              Tambah, edit, atau nonaktifkan akun admin, guru, siswa, auditor.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2 text-xs mb-3">
              <div className="rounded-md border p-2">
                <div className="text-muted-foreground">Guru</div>
                <div className="text-lg font-semibold">
                  {stats?.totalTeachers ?? 0}
                </div>
              </div>
              <div className="rounded-md border p-2">
                <div className="text-muted-foreground">Siswa</div>
                <div className="text-lg font-semibold">
                  {stats?.totalStudents ?? 0}
                </div>
              </div>
            </div>
            <Button asChild variant="outline" className="w-full">
              <Link to="/admin/users">
                Buka Kelola Pengguna
                <ArrowRight className="h-4 w-4 ml-2" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-primary" />
              Kelola Siswa
            </CardTitle>
            <CardDescription>
              Direktori siswa lengkap dengan NIS, kelas, dan aksi.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" className="w-full">
              <Link to="/admin/students">
                Buka Direktori Siswa
                <ArrowRight className="h-4 w-4 ml-2" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        {isSuperadmin && (
          <Card className="hover:shadow-md transition-shadow">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ScrollText className="h-5 w-5 text-primary" />
                Activity Logs
              </CardTitle>
              <CardDescription>
                Pantau aktivitas pengguna dan keamanan sistem secara real-time.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline" className="w-full">
                <Link to="/admin/audit-logs">
                  Lihat Activity Logs
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        )}

        {isSuperadmin && (
          <Card className="hover:shadow-md transition-shadow">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-primary" />
                AI Monitoring
              </CardTitle>
              <CardDescription>
                Log penggunaan AI, permintaan diblokir, dan statistik aktivitas.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                <div className="rounded-md border p-2">
                  <div className="text-muted-foreground">Hari Ini</div>
                  <div className="text-lg font-semibold">
                    {aiSummary.total_requests_today ?? 0}
                  </div>
                </div>
                <div className="rounded-md border p-2">
                  <div className="text-muted-foreground">Diblokir</div>
                  <div className="text-lg font-semibold text-red-600">
                    {aiSummary.blocked_today ?? 0}
                  </div>
                </div>
              </div>
              <Button asChild variant="outline" className="w-full">
                <Link to="/admin/ai-logs">
                  Lihat AI Logs
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Recent Activity — Superadmin only (security/audit-log data) */}
      {isSuperadmin && (
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Login Terbaru</CardTitle>
            <CardDescription>
              {loading
                ? "Memuat..."
                : `${stats?.recentLogins ?? 0} login sukses hari ini (WIB)`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {recentLogins.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-4 text-center">
                <Activity className="h-10 w-10 text-muted-foreground" />
                <p className="text-3xl font-bold">
                  {loading ? "..." : stats?.recentLogins ?? 0}
                </p>
                <p className="text-sm text-muted-foreground">
                  percobaan login hari ini
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {recentLogins.map((login) => (
                  <div
                    key={login.id}
                    className="flex flex-col rounded-md border px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">
                        {login.user_name || "Tanpa nama"}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {toWIB(login.created_at)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="truncate">{login.user_email}</span>
                      {login.ip_address ? (
                        <span className="font-mono">{login.ip_address}</span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <Button variant="outline" size="sm" asChild className="mt-4 w-full">
              <Link to="/admin/audit-logs">Lihat Detail Log</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>AI Blocked Content</CardTitle>
            <CardDescription>
              Konten yang diblokir oleh AI Safety (WIB)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col items-center gap-3 py-4 text-center">
              <ShieldAlert className="h-10 w-10 text-red-500" />
              <p className="text-3xl font-bold text-red-600">
                {loading ? "..." : stats?.securityAlerts ?? 0}
              </p>
              <p className="text-sm text-muted-foreground">
                {stats?.securityAlerts === 0
                  ? "Tidak ada konten diblokir"
                  : "konten menunggu review"}
              </p>
              {aiSummary.last_blocked_at ? (
                <p className="text-xs text-muted-foreground">
                  Blokir terakhir:{" "}
                  {formatDistanceToNow(new Date(aiSummary.last_blocked_at), {
                    addSuffix: true,
                    locale: idLocale,
                  })}
                </p>
              ) : null}
              <Button variant="outline" size="sm" asChild>
                <Link to="/admin/ai-logs">Review Konten</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
      )}
    </div>
  );
}
