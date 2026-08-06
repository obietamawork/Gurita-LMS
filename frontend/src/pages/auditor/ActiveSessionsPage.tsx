import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Users,
  Search,
  RefreshCw,
  Globe,
  Clock,
  Monitor,
  Smartphone,
  Laptop,
  LogOut,
  Shield,
  Activity,
  MapPin,
  AlertTriangle,
} from "lucide-react";
import { TableSkeleton } from "@/components/ui/skeleton";
import api from "@/lib/api";
import { toWIB, toWIBTime } from "@/lib/utils";

interface ActiveSession {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  user_role: string;
  ip_address: string;
  user_agent: string;
  device_type: "desktop" | "mobile" | "tablet";
  browser: string;
  os: string;
  location?: string;
  last_activity: string;
  login_at: string;
  is_suspicious: boolean;
}

interface SessionStats {
  total_active: number;
  admin_sessions: number;
  teacher_sessions: number;
  student_sessions: number;
  desktop_sessions: number;
  mobile_sessions: number;
}

const EMPTY_STATS: SessionStats = {
  total_active: 0,
  admin_sessions: 0,
  teacher_sessions: 0,
  student_sessions: 0,
  desktop_sessions: 0,
  mobile_sessions: 0,
};

const detectDeviceType = (ua: string): "desktop" | "mobile" | "tablet" => {
  const value = (ua || "").toLowerCase();
  if (/tablet|ipad/.test(value)) return "tablet";
  if (/mobile|android|iphone/.test(value)) return "mobile";
  return "desktop";
};

const detectBrowser = (ua: string): string => {
  const value = ua || "";
  if (/Edg\//.test(value)) return "Edge";
  if (/Firefox\//.test(value)) return "Firefox";
  if (/Chrome\//.test(value)) return "Chrome";
  if (/Safari\//.test(value) && !/Chrome\//.test(value)) return "Safari";
  return "Unknown";
};

const detectOS = (ua: string): string => {
  const value = ua || "";
  if (/Windows/i.test(value)) return "Windows";
  if (/Android/i.test(value)) return "Android";
  if (/iPhone|iPad|iOS/i.test(value)) return "iOS";
  if (/Mac OS X|Macintosh/i.test(value)) return "macOS";
  if (/Linux/i.test(value)) return "Linux";
  return "Unknown";
};

export default function ActiveSessionsPage() {
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [stats, setStats] = useState<SessionStats>(EMPTY_STATS);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    fetchSessions();
    // Auto-refresh every 30 seconds
    const interval = setInterval(fetchSessions, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchSessions = async () => {
    setIsLoading(true);
    try {
      const response = await api.get("/audit/active-sessions");
      const data = response.data?.data || response.data;
      const rawSessions = Array.isArray(data?.sessions)
        ? data.sessions
        : Array.isArray(data)
          ? data
          : [];

      const normalizedSessions: ActiveSession[] = rawSessions.map(
        (session: any) => {
          const userAgent = session?.user_agent || "Unknown";
          const role =
            (Array.isArray(session?.roles) && session.roles[0]) || "user";
          return {
            id: String(session?.id || ""),
            user_id: String(session?.user_id || ""),
            user_name: session?.user_name || "Unknown User",
            user_email: session?.user_email || "-",
            user_role: role,
            ip_address: session?.ip_address || "Unknown",
            user_agent: userAgent,
            device_type: detectDeviceType(userAgent),
            browser: detectBrowser(userAgent),
            os: detectOS(userAgent),
            location: undefined,
            last_activity: session?.last_activity || new Date().toISOString(),
            login_at: session?.last_activity || new Date().toISOString(),
            is_suspicious: false,
          };
        },
      );

      setSessions(normalizedSessions);

      const byRole = data?.by_role || {};
      setStats({
        total_active: Number(
          data?.total_active || normalizedSessions.length || 0,
        ),
        admin_sessions: Number(byRole.admin || 0),
        teacher_sessions: Number(byRole.teacher || 0),
        student_sessions: Number(byRole.student || 0),
        desktop_sessions: normalizedSessions.filter(
          (s) => s.device_type === "desktop",
        ).length,
        mobile_sessions: normalizedSessions.filter(
          (s) => s.device_type !== "desktop",
        ).length,
      });
    } catch (error) {
      setSessions([]);
      setStats(EMPTY_STATS);
    } finally {
      setIsLoading(false);
    }
  };

  const getDeviceIcon = (type: string) => {
    switch (type) {
      case "mobile":
        return <Smartphone className="h-4 w-4" />;
      case "tablet":
        return <Laptop className="h-4 w-4" />;
      default:
        return <Monitor className="h-4 w-4" />;
    }
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case "admin":
        return "bg-red-500 text-white";
      case "teacher":
        return "bg-teal text-teal-foreground";
      case "student":
        return "bg-green-500 text-white";
      case "auditor":
        return "bg-purple-500 text-white";
      default:
        return "bg-gray-500 text-white";
    }
  };

  const getTimeSinceActivity = (date: string) => {
    const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (seconds < 60) return "Just now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  };

  const terminateSession = async (sessionId: string) => {
    try {
      await api.post(`/audit/sessions/${sessionId}/terminate`);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } catch (error) {
      console.error("Failed to terminate session:", error);
    }
  };

  const filteredSessions = (Array.isArray(sessions) ? sessions : []).filter(
    (session) =>
      (session?.user_name || "")
        .toLowerCase()
        .includes(searchQuery.toLowerCase()) ||
      (session?.user_email || "")
        .toLowerCase()
        .includes(searchQuery.toLowerCase()) ||
      (session?.ip_address || "").includes(searchQuery),
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <Users className="h-8 w-8 text-primary" />
            Active Sessions
          </h1>
          <p className="text-muted-foreground">
            Monitor sesi pengguna aktif secara real-time
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchSessions}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Active</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data">{stats?.total_active}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Admin</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data text-red-500">
              {stats?.admin_sessions}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Teacher</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data text-teal">
              {stats?.teacher_sessions}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Student</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data text-green-500">
              {stats?.student_sessions}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Desktop</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data flex items-center gap-2">
              <Monitor className="h-5 w-5" />
              {stats?.desktop_sessions}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Mobile</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data flex items-center gap-2">
              <Smartphone className="h-5 w-5" />
              {stats?.mobile_sessions}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Sessions Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <CardTitle>Active Sessions</CardTitle>
              <CardDescription>
                Daftar semua sesi pengguna yang sedang aktif
              </CardDescription>
            </div>
            <div className="relative w-full md:w-[300px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Cari user, email, atau IP..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <TableSkeleton rows={5} columns={7} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Device</TableHead>
                  <TableHead>IP / Location</TableHead>
                  <TableHead>Last Activity</TableHead>
                  <TableHead>Login Time</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSessions.map((session) => (
                  <TableRow
                    key={session.id}
                    className={
                      session.is_suspicious
                        ? "bg-red-50 dark:bg-red-950/20"
                        : ""
                    }
                  >
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {session.is_suspicious && (
                          <AlertTriangle className="h-4 w-4 text-red-500" />
                        )}
                        <div>
                          <p className="font-medium">{session.user_name}</p>
                          <p className="text-xs text-muted-foreground">
                            {session.user_email}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={getRoleBadgeColor(
                          session.user_role || "user",
                        )}
                      >
                        {(session.user_role || "user").toUpperCase()}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {getDeviceIcon(session.device_type)}
                        <div>
                          <p className="text-sm">{session.browser}</p>
                          <p className="text-xs text-muted-foreground">
                            {session.os}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Globe className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm">{session.ip_address}</p>
                          {session.location && (
                            <p className="text-xs text-muted-foreground flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {session.location}
                            </p>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Activity className="h-4 w-4 text-green-500" />
                        <span className="text-sm">
                          {getTimeSinceActivity(session.last_activity)}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm">
                          {session.login_at ? toWIBTime(session.login_at) : "-"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-red-500 hover:text-red-700 hover:bg-red-50"
                        onClick={() => terminateSession(session.id)}
                      >
                        <LogOut className="h-4 w-4 mr-1" />
                        Terminate
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
