import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Shield,
  AlertTriangle,
  Activity,
  Users,
  Lock,
  Eye,
  Search,
  RefreshCw,
  Download,
  Filter,
  TrendingUp,
  TrendingDown,
  Clock,
  FileWarning,
  ShieldAlert,
  ShieldCheck,
  Globe,
  Server,
} from "lucide-react";
import { DashboardSkeleton } from "@/components/ui/skeleton";
import api from "@/lib/api";

interface SecurityStats {
  total_users: number;
  active_sessions: number;
  failed_logins_today: number;
  suspicious_activities: number;
  blocked_ips: number;
  security_score: number;
  threats_blocked: number;
  pending_reviews: number;
}

interface SecurityEvent {
  id: string;
  type:
    | "login_failed"
    | "suspicious_activity"
    | "blocked_ip"
    | "password_reset"
    | "role_change"
    | "data_access";
  severity: "low" | "medium" | "high" | "critical";
  message: string;
  user_email?: string;
  ip_address: string;
  user_agent?: string;
  created_at: string;
  resolved: boolean;
}

interface ThreatSummary {
  type: string;
  count: number;
  trend: "up" | "down" | "stable";
  percentage_change: number;
}

const EMPTY_STATS: SecurityStats = {
  total_users: 0,
  active_sessions: 0,
  failed_logins_today: 0,
  suspicious_activities: 0,
  blocked_ips: 0,
  security_score: 0,
  threats_blocked: 0,
  pending_reviews: 0,
};

export default function AuditorDashboardPage() {
  const [stats, setStats] = useState<SecurityStats | null>(null);
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [threats, setThreats] = useState<ThreatSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSeverity, setSelectedSeverity] = useState<string>("all");

  useEffect(() => {
    fetchSecurityData();
  }, []);

  const normalizeEventType = (action?: string): SecurityEvent["type"] => {
    const value = (action || "").toLowerCase();
    if (value.includes("login") && value.includes("fail"))
      return "login_failed";
    if (value.includes("blocked") || value.includes("delete"))
      return "blocked_ip";
    if (value.includes("password")) return "password_reset";
    if (value.includes("role")) return "role_change";
    if (
      value.includes("read") ||
      value.includes("view") ||
      value.includes("get")
    )
      return "data_access";
    return "suspicious_activity";
  };

  const normalizeSeverity = (action?: string): SecurityEvent["severity"] => {
    const value = (action || "").toLowerCase();
    if (value.includes("delete") || value.includes("blocked")) return "high";
    if (value.includes("fail")) return "critical";
    if (
      value.includes("update") ||
      value.includes("put") ||
      value.includes("patch")
    )
      return "medium";
    return "low";
  };

  const fetchSecurityData = async () => {
    setIsLoading(true);
    try {
      const [statsRes, eventsRes] = await Promise.all([
        api.get("/audit/security-stats"),
        api.get("/audit/security-events"),
      ]);

      const statsData = statsRes.data?.data || {};
      setStats({
        total_users: Number(statsData.total_users || 0),
        active_sessions: Number(statsData.active_sessions || 0),
        failed_logins_today: Number(statsData.failed_logins_today || 0),
        suspicious_activities: Number(statsData.suspicious_activities || 0),
        blocked_ips: Number(statsData.blocked_ips || 0),
        security_score: Number(statsData.security_score || 0),
        threats_blocked: Number(statsData.threats_blocked || 0),
        pending_reviews: Number(statsData.pending_reviews || 0),
      });

      const eventsData =
        eventsRes.data?.data?.data || eventsRes.data?.data || eventsRes.data;
      const normalizedEvents: SecurityEvent[] = (
        Array.isArray(eventsData) ? eventsData : []
      ).map((item: any) => ({
        id: String(item?.id || crypto.randomUUID()),
        type: normalizeEventType(
          item?.action || item?.event || item?.raw_action,
        ),
        severity: normalizeSeverity(
          item?.action || item?.event || item?.raw_action,
        ),
        message:
          item?.description ||
          `${item?.action || item?.event || "activity"} on ${item?.model_type || item?.entity_type || "system"}`,
        user_email: item?.user_email,
        ip_address: item?.ip_address || "Unknown",
        user_agent: item?.user_agent,
        created_at: item?.created_at || new Date().toISOString(),
        resolved: false,
      }));
      setEvents(normalizedEvents);

      const trends = Array.isArray(statsData.threat_trends)
        ? statsData.threat_trends
        : [];
      const latestTrend = trends.at(-1)?.failed_logins || 0;
      const prevTrend =
        trends.length > 1 ? trends.at(-2)?.failed_logins || 0 : latestTrend;
      const diff = Number(latestTrend) - Number(prevTrend);
      const pct = prevTrend ? Math.round((diff / prevTrend) * 100) : 0;

      setThreats([
        {
          type: "Failed Login",
          count: Number(statsData.failed_logins_week || 0),
          trend: diff > 0 ? "up" : diff < 0 ? "down" : "stable",
          percentage_change: pct,
        },
        {
          type: "Suspicious Activity",
          count: Number(statsData.suspicious_activities || 0),
          trend: "stable",
          percentage_change: 0,
        },
        {
          type: "Blocked IP",
          count: Number(statsData.blocked_ips || 0),
          trend: "stable",
          percentage_change: 0,
        },
      ]);
    } catch (error) {
      setStats(EMPTY_STATS);
      setEvents([]);
      setThreats([]);
    } finally {
      setIsLoading(false);
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case "critical":
        return "bg-red-500 text-white";
      case "high":
        return "bg-orange-500 text-white";
      case "medium":
        return "bg-yellow-500 text-black";
      case "low":
        return "bg-teal text-teal-foreground";
      default:
        return "bg-gray-500 text-white";
    }
  };

  const getEventIcon = (type: string) => {
    switch (type) {
      case "login_failed":
        return <Lock className="h-4 w-4" />;
      case "suspicious_activity":
        return <AlertTriangle className="h-4 w-4" />;
      case "blocked_ip":
        return <ShieldAlert className="h-4 w-4" />;
      case "password_reset":
        return <Lock className="h-4 w-4" />;
      case "role_change":
        return <Users className="h-4 w-4" />;
      case "data_access":
        return <Eye className="h-4 w-4" />;
      default:
        return <Activity className="h-4 w-4" />;
    }
  };

  const safeEvents = Array.isArray(events) ? events : [];
  const filteredEvents = safeEvents.filter((event) => {
    if (!event || !event.message) return false;
    const matchesSearch =
      event.message.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (event.ip_address || "").includes(searchQuery) ||
      (event.user_email || "")
        .toLowerCase()
        .includes(searchQuery.toLowerCase());
    const matchesSeverity =
      selectedSeverity === "all" || event.severity === selectedSeverity;
    return matchesSearch && matchesSeverity;
  });

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <Shield className="h-8 w-8 text-primary" />
            Security Dashboard
          </h1>
          <p className="text-muted-foreground">
            Monitor keamanan sistem Gurita LMS secara real-time
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchSecurityData}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <Button variant="outline" size="sm">
            <Download className="h-4 w-4 mr-2" />
            Export Report
          </Button>
        </div>
      </div>

      {/* Security Score Card */}
      <Card className="bg-gradient-to-r from-green-500 to-emerald-600 text-white">
        <CardContent className="pt-6">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="p-4 bg-white/20 rounded-full">
                <ShieldCheck className="h-10 w-10" />
              </div>
              <div>
                <p className="text-white/80 text-sm">Security Score</p>
                <p className="text-5xl font-bold">{stats?.security_score}%</p>
                <p className="text-white/80 text-sm">
                  Sistem dalam kondisi aman
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
              <div className="bg-white/10 rounded-lg p-3">
                <p className="text-2xl font-bold font-data">{stats?.threats_blocked}</p>
                <p className="text-xs text-white/80">Threats Blocked</p>
              </div>
              <div className="bg-white/10 rounded-lg p-3">
                <p className="text-2xl font-bold font-data">{stats?.blocked_ips}</p>
                <p className="text-xs text-white/80">Blocked IPs</p>
              </div>
              <div className="bg-white/10 rounded-lg p-3">
                <p className="text-2xl font-bold font-data">{stats?.active_sessions}</p>
                <p className="text-xs text-white/80">Active Sessions</p>
              </div>
              <div className="bg-white/10 rounded-lg p-3">
                <p className="text-2xl font-bold font-data">{stats?.pending_reviews}</p>
                <p className="text-xs text-white/80">Pending Reviews</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Users</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data">
              {stats?.total_users.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">
              {stats?.active_sessions} sesi aktif
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Failed Logins Today
            </CardTitle>
            <Lock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data text-orange-500">
              {stats?.failed_logins_today}
            </div>
            <p className="text-xs text-muted-foreground">
              Perlu perhatian jika meningkat
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Suspicious Activities
            </CardTitle>
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data text-red-500">
              {stats?.suspicious_activities}
            </div>
            <p className="text-xs text-muted-foreground">
              Memerlukan investigasi
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Blocked IPs</CardTitle>
            <Globe className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data">{stats?.blocked_ips}</div>
            <p className="text-xs text-muted-foreground">IP address diblokir</p>
          </CardContent>
        </Card>
      </div>

      {/* Threat Summary */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileWarning className="h-5 w-5" />
            Threat Summary (7 Hari Terakhir)
          </CardTitle>
          <CardDescription>
            Ringkasan ancaman keamanan yang terdeteksi
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-5">
            {threats.map((threat) => (
              <div key={threat.type} className="p-4 border rounded-lg">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium">{threat.type}</span>
                  {threat.trend === "up" && (
                    <TrendingUp className="h-4 w-4 text-red-500" />
                  )}
                  {threat.trend === "down" && (
                    <TrendingDown className="h-4 w-4 text-green-500" />
                  )}
                  {threat.trend === "stable" && (
                    <Activity className="h-4 w-4 text-gray-500" />
                  )}
                </div>
                <p className="text-2xl font-bold font-data">{threat.count}</p>
                <p
                  className={`text-xs ${threat.trend === "up" ? "text-red-500" : threat.trend === "down" ? "text-green-500" : "text-gray-500"}`}
                >
                  {threat.percentage_change > 0 ? "+" : ""}
                  {threat.percentage_change}% dari minggu lalu
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Security Events */}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-5 w-5" />
                Security Events
              </CardTitle>
              <CardDescription>
                Event keamanan terbaru yang memerlukan perhatian
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Cari event..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 w-[200px]"
                />
              </div>
              <select
                value={selectedSeverity}
                onChange={(e) => setSelectedSeverity(e.target.value)}
                className="px-3 py-2 border rounded-md text-sm"
              >
                <option value="all">Semua Severity</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {filteredEvents.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Shield className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Tidak ada event yang ditemukan</p>
              </div>
            ) : (
              filteredEvents.map((event) => (
                <div
                  key={event.id}
                  className={`flex items-start gap-4 p-4 border rounded-lg ${
                    !event.resolved
                      ? "bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900"
                      : ""
                  }`}
                >
                  <div
                    className={`p-2 rounded-full ${getSeverityColor(event.severity)}`}
                  >
                    {getEventIcon(event.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium">{event.message}</p>
                      <Badge className={getSeverityColor(event.severity)}>
                        {event.severity.toUpperCase()}
                      </Badge>
                      {!event.resolved && (
                        <Badge
                          variant="outline"
                          className="border-red-500 text-red-500"
                        >
                          Unresolved
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-4 mt-2 text-sm text-muted-foreground">
                      {event.user_email && (
                        <span className="flex items-center gap-1">
                          <Users className="h-3 w-3" />
                          {event.user_email}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Globe className="h-3 w-3" />
                        {event.ip_address}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {new Date(event.created_at).toLocaleString("id-ID")}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm">
                      <Eye className="h-4 w-4" />
                    </Button>
                    {!event.resolved && (
                      <Button variant="outline" size="sm">
                        Resolve
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
