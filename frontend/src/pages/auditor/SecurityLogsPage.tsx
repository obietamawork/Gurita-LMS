import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Shield,
  Search,
  Download,
  RefreshCw,
  Filter,
  Eye,
  Clock,
  User,
  Globe,
  Activity,
  FileText,
  ChevronLeft,
  ChevronRight,
  Siren,
} from "lucide-react";
import { TableSkeleton } from "@/components/ui/skeleton";
import api from "@/lib/api";
import { toWIB } from "@/lib/utils";

interface AuditLog {
  id: string;
  user_id: string | null;
  user_name: string;
  user_email: string;
  action: string;
  model_type: string;
  model_id: string | null;
  old_values: Record<string, any> | null;
  new_values: Record<string, any> | null;
  ip_address: string;
  user_agent: string;
  created_at: string;
}

interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export default function SecurityLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [actionFilter, setActionFilter] = useState<string>("all");
  const [modelFilter, setModelFilter] = useState<string>("all");
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 20,
    total: 0,
  });

  const safeText = (value: unknown, fallback = "-") => {
    if (typeof value === "string") {
      const trimmed = value.trim();
      return trimmed.length > 0 ? trimmed : fallback;
    }
    return fallback;
  };

  const parseProperties = (value: unknown): Record<string, any> => {
    if (!value) return {};
    if (typeof value === "object") return value as Record<string, any>;
    if (typeof value === "string") {
      try {
        const parsed = JSON.parse(value);
        return typeof parsed === "object" && parsed !== null
          ? (parsed as Record<string, any>)
          : {};
      } catch {
        return {};
      }
    }
    return {};
  };

  const normalizeAuditLog = (raw: any): AuditLog => {
    const properties = parseProperties(raw?.properties);
    const modelType =
      safeText(raw?.model_type, "") || safeText(raw?.subject_type, "System");

    return {
      id: String(raw?.id ?? crypto.randomUUID()),
      user_id: raw?.user_id ?? raw?.causer_id ?? null,
      user_name: safeText(raw?.user_name, "System"),
      user_email: safeText(raw?.user_email, "-"),
      action: safeText(raw?.action ?? raw?.event ?? raw?.log_name, "unknown"),
      model_type: modelType,
      model_id:
        raw?.model_id != null || raw?.subject_id != null
          ? String(raw?.model_id ?? raw?.subject_id)
          : null,
      old_values: (raw?.old_values as Record<string, any> | null) ?? null,
      new_values: (raw?.new_values as Record<string, any> | null) ?? null,
      ip_address: safeText(raw?.ip_address ?? properties.ip_address, "Unknown"),
      user_agent: safeText(raw?.user_agent ?? properties.user_agent, "Unknown"),
      created_at: safeText(raw?.created_at, new Date().toISOString()),
    };
  };

  useEffect(() => {
    fetchLogs();
  }, [currentPage, actionFilter, modelFilter]);

  const fetchLogs = async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        page: currentPage.toString(),
        per_page: "20",
        ...(actionFilter !== "all" && { action: actionFilter }),
        ...(modelFilter !== "all" && { model: modelFilter }),
        ...(searchQuery && { search: searchQuery }),
      });

      const response = await api.get(`/audit/logs?${params}`);
      const responseData = response.data?.data || response.data;
      const logsData = Array.isArray(responseData?.data)
        ? responseData.data
        : Array.isArray(responseData)
          ? responseData
          : [];

      setLogs(logsData.map((log: unknown) => normalizeAuditLog(log)));
      setPagination(
        responseData?.meta ||
          response.data?.meta || {
            current_page: responseData?.current_page || 1,
            last_page: responseData?.last_page || 1,
            per_page: responseData?.per_page || 20,
            total: responseData?.total || 0,
          },
      );
    } catch (error) {
      setLogs([]);
      setPagination({
        current_page: 1,
        last_page: 1,
        per_page: 20,
        total: 0,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const getActionBadgeColor = (action?: string) => {
    switch ((action || "").toLowerCase()) {
      case "created":
        return "bg-green-500 text-white";
      case "updated":
        return "bg-teal text-teal-foreground";
      case "deleted":
        return "bg-red-500 text-white";
      case "login":
        return "bg-purple-500 text-white";
      case "logout":
        return "bg-gray-500 text-white";
      default:
        return "bg-gray-500 text-white";
    }
  };

  const formatActionLabel = (action?: string) => safeText(action, "UNKNOWN");

  const handleSearch = () => {
    setPagination((prev) => ({ ...prev, current_page: 1 }));
    fetchLogs();
  };

  const handleExport = async () => {
    try {
      const response = await api.get("/audit/logs/export", {
        responseType: "blob",
        params: {
          action: actionFilter !== "all" ? actionFilter : undefined,
          model_type: modelFilter !== "all" ? modelFilter : undefined,
          search: searchQuery || undefined,
        },
      });

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `audit-logs-${new Date().toISOString().split("T")[0]}.csv`,
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error("Export failed:", error);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <FileText className="h-8 w-8 text-primary" />
            Security Logs
          </h1>
          <p className="text-muted-foreground">
            Riwayat semua aktivitas sistem untuk audit keamanan
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link to="/auditor/ids">
              <Siren className="h-4 w-4 mr-2" />
              IDS Center
            </Link>
          </Button>
          <Button variant="outline" size="sm" onClick={() => fetchLogs()}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Filter className="h-5 w-5" />
            Filter Logs
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Cari berdasarkan user, email, atau IP..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  className="pl-9"
                />
              </div>
            </div>
            <Select value={actionFilter} onValueChange={setActionFilter}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Action" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Action</SelectItem>
                <SelectItem value="created">Created</SelectItem>
                <SelectItem value="updated">Updated</SelectItem>
                <SelectItem value="deleted">Deleted</SelectItem>
                <SelectItem value="login">Login</SelectItem>
                <SelectItem value="logout">Logout</SelectItem>
              </SelectContent>
            </Select>
            <Select value={modelFilter} onValueChange={setModelFilter}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Konteks" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Konteks</SelectItem>
                <SelectItem value="AI">AI</SelectItem>
                <SelectItem value="Profile">Profile</SelectItem>
                <SelectItem value="User">User</SelectItem>
                <SelectItem value="Course">Course</SelectItem>
                <SelectItem value="Module">Module</SelectItem>
                <SelectItem value="Lesson">Lesson</SelectItem>
                <SelectItem value="Quiz">Quiz</SelectItem>
                <SelectItem value="Assignment">Assignment</SelectItem>
                <SelectItem value="Enrollment">Enrollment</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={handleSearch}>
              <Search className="h-4 w-4 mr-2" />
              Cari
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Logs Table */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Audit Logs</CardTitle>
            <Badge variant="outline">{pagination.total} total records</Badge>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <TableSkeleton rows={10} columns={6} />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Waktu</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Konteks</TableHead>
                    <TableHead>IP Address</TableHead>
                    <TableHead className="text-right">Detail</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="whitespace-nowrap">
                        <div className="flex items-center gap-2 text-sm">
                          <Clock className="h-4 w-4 text-muted-foreground" />
                          {toWIB(log.created_at)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                            <User className="h-4 w-4 text-primary" />
                          </div>
                          <div>
                            <p className="font-medium text-sm">
                              {log.user_name}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {log.user_email}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          className={`${getActionBadgeColor(log.action)} uppercase`}
                        >
                          {formatActionLabel(log.action)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div>
                          <p className="font-medium text-sm">
                            {log.model_type}
                          </p>
                          {log.model_id ? (
                            <p className="max-w-44 break-all font-mono text-[11px] text-muted-foreground">
                              Objek ID: {log.model_id}
                            </p>
                          ) : (
                            <p className="text-xs text-muted-foreground">
                              Aktivitas tingkat layanan
                            </p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2 text-sm">
                          <Globe className="h-4 w-4 text-muted-foreground" />
                          {log.ip_address}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedLog(log)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {/* Pagination */}
              <div className="flex items-center justify-between mt-4">
                <p className="text-sm text-muted-foreground">
                  Showing{" "}
                  {(pagination.current_page - 1) * pagination.per_page + 1} -{" "}
                  {Math.min(
                    pagination.current_page * pagination.per_page,
                    pagination.total,
                  )}{" "}
                  of {pagination.total}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((prev) => prev - 1)}
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage >= pagination.last_page}
                    onClick={() => setCurrentPage((prev) => prev + 1)}
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Log Detail Modal */}
      {selectedLog && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-2xl max-h-[80vh] overflow-auto">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-5 w-5" />
                  Log Detail
                </CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedLog(null)}
                >
                  ✕
                </Button>
              </div>
              <CardDescription>{toWIB(selectedLog.created_at)}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">User</p>
                  <p className="font-medium">{selectedLog.user_name}</p>
                  <p className="text-sm text-muted-foreground">
                    {selectedLog.user_email}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Action</p>
                  <Badge
                    className={`${getActionBadgeColor(selectedLog.action)} uppercase`}
                  >
                    {formatActionLabel(selectedLog.action)}
                  </Badge>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Konteks</p>
                  <p className="font-medium">{selectedLog.model_type}</p>
                  <p className="text-xs text-muted-foreground">
                    {selectedLog.model_id
                      ? `Objek ID: ${selectedLog.model_id}`
                      : "Tidak terkait objek database tertentu"}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">IP Address</p>
                  <p className="font-medium">{selectedLog.ip_address}</p>
                </div>
              </div>

              <div>
                <p className="text-sm text-muted-foreground mb-2">User Agent</p>
                <p className="text-sm bg-muted p-2 rounded">
                  {selectedLog.user_agent}
                </p>
              </div>

              {selectedLog.old_values && (
                <div>
                  <p className="text-sm text-muted-foreground mb-2">
                    Old Values
                  </p>
                  <pre className="text-xs bg-red-50 dark:bg-red-950/20 p-3 rounded overflow-auto">
                    {JSON.stringify(selectedLog.old_values, null, 2)}
                  </pre>
                </div>
              )}

              {selectedLog.new_values && (
                <div>
                  <p className="text-sm text-muted-foreground mb-2">
                    New Values
                  </p>
                  <pre className="text-xs bg-green-50 dark:bg-green-950/20 p-3 rounded overflow-auto">
                    {JSON.stringify(selectedLog.new_values, null, 2)}
                  </pre>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
