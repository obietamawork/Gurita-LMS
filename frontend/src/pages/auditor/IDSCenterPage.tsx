import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ShieldAlert,
  ShieldCheck,
  Siren,
  Search,
  RefreshCw,
  Ban,
  CheckCircle2,
  Download,
  RotateCcw,
  Activity,
  Brain,
  Clock,
  Info,
  XCircle,
} from "lucide-react";
import {
  exportIDSActionLogsJson,
  exportIDSActionLogsCsv,
  exportIDSActionLogsNdjson,
  getIDSAIInsights,
  getBlockedIPs,
  getIDSActionLogs,
  getIDSAlerts,
  getIDSMetrics,
  getIDSSummary,
  mitigateIDSAlert,
  resolveIDSAlert,
  annotateIDSAlert,
  markFalsePositiveIDSAlert,
  unblockIP,
  type BlockedIP,
  type IDSAIInsight,
  type IDSAlert,
  type IDSActionLog,
  type IDSMetrics,
  type IDSSummary,
} from "@/lib/auditorService";
import { toWIB } from "@/lib/utils";
import { getIdsGuidance } from "@/lib/idsGuidance";

const EMPTY_SUMMARY: IDSSummary = {
  open_alerts: 0,
  critical_open_alerts: 0,
  resolved_today: 0,
  blocked_ips: 0,
  alerts_last_7_days: 0,
  bruteforce_sources: [],
};

const EMPTY_METRICS: IDSMetrics = {
  window_days: 7,
  alerts_last_7_days: 0,
  resolved_last_7_days: 0,
  mttd_minutes: null,
  mttr_minutes: null,
  false_positive_rate: 0,
  false_positive_count: 0,
  reviewed_count: 0,
  actions_last_24_hours: 0,
};

const badgeClassBySeverity: Record<string, string> = {
  critical: "bg-red-600 text-white",
  high: "bg-orange-500 text-white",
  medium: "bg-yellow-500 text-black",
  low: "bg-teal text-teal-foreground",
};

const actionTypeLabels: Record<string, string> = {
  resolve_alert: "Alert Diselesaikan",
  mitigate_alert: "Alert Dimitigasi (IP Diblokir)",
  investigating: "Catatan Investigasi Ditambahkan",
  false_positive: "Ditandai False Positive",
};

const decisionLabels: Record<string, string> = {
  resolved: "Selesai",
  blocked: "IP Diblokir",
  investigating: "Sedang Diselidiki",
  false_positive: "False Positive",
};

export default function IDSCenterPage() {
  const [summary, setSummary] = useState<IDSSummary>(EMPTY_SUMMARY);
  const [metrics, setMetrics] = useState<IDSMetrics>(EMPTY_METRICS);
  const [alerts, setAlerts] = useState<IDSAlert[]>([]);
  const [blockedIps, setBlockedIps] = useState<BlockedIP[]>([]);
  const [actionLogs, setActionLogs] = useState<IDSActionLog[]>([]);
  const [aiInsight, setAiInsight] = useState<IDSAIInsight | null>(null);
  const [loading, setLoading] = useState(true);
  const [aiInsightLoading, setAiInsightLoading] = useState(false);
  const [aiInsightError, setAiInsightError] = useState("");
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [mitigatingId, setMitigatingId] = useState<string | null>(null);
  const [unblockingIp, setUnblockingIp] = useState<string | null>(null);
  const [mitigationDialogOpen, setMitigationDialogOpen] = useState(false);
  const [selectedAlert, setSelectedAlert] = useState<IDSAlert | null>(null);
  const [mitigationDuration, setMitigationDuration] = useState("24");
  const [mitigationNote, setMitigationNote] = useState(
    "Automatic mitigation from IDS Center",
  );
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);
  const [detailAlert, setDetailAlert] = useState<IDSAlert | null>(null);
  const [detailNote, setDetailNote] = useState("");
  const [annotatingId, setAnnotatingId] = useState<string | null>(null);
  const [markingFalsePositiveId, setMarkingFalsePositiveId] = useState<
    string | null
  >(null);
  const [detailActionLogs, setDetailActionLogs] = useState<IDSActionLog[]>([]);
  const [detailActionLogsLoading, setDetailActionLogsLoading] =
    useState(false);
  const [logDetail, setLogDetail] = useState<IDSActionLog | null>(null);
  const [approvalConfirmed, setApprovalConfirmed] = useState(false);
  const [approvalNote, setApprovalNote] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"open" | "resolved" | "all">("open");
  const [severity, setSeverity] = useState<
    "all" | "low" | "medium" | "high" | "critical"
  >("all");
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [logActionType, setLogActionType] = useState("all");
  const [logSeverity, setLogSeverity] = useState<
    "all" | "low" | "medium" | "high" | "critical"
  >("all");
  const [logSearch, setLogSearch] = useState("");
  const [logDateFrom, setLogDateFrom] = useState("");
  const [logDateTo, setLogDateTo] = useState("");
  const [logsPage, setLogsPage] = useState(1);
  const [logsLastPage, setLogsLastPage] = useState(1);
  const [exportingLogs, setExportingLogs] = useState(false);
  const [exportingLogsJson, setExportingLogsJson] = useState(false);
  const [exportingLogsNdjson, setExportingLogsNdjson] = useState(false);
  const [lastExportChecksum, setLastExportChecksum] = useState<string | null>(
    null,
  );
  const [lastExportFileName, setLastExportFileName] = useState<string | null>(
    null,
  );
  const [checksumToVerify, setChecksumToVerify] = useState("");
  const [verifyFile, setVerifyFile] = useState<File | null>(null);
  const [verifyingChecksum, setVerifyingChecksum] = useState(false);
  const [checksumVerifyMessage, setChecksumVerifyMessage] = useState("");
  const [checksumVerifyStatus, setChecksumVerifyStatus] = useState<
    "idle" | "ok" | "fail" | "error"
  >("idle");
  const [checksumCopied, setChecksumCopied] = useState(false);
  const [verifyHistory, setVerifyHistory] = useState<
    Array<{
      ts: string;
      fileName: string;
      expected: string;
      calculated: string;
      status: "ok" | "fail" | "error";
    }>
  >([]);

  const getFilterStorageKey = () => {
    try {
      const rawUser = localStorage.getItem("user");
      const parsedUser = rawUser ? JSON.parse(rawUser) : null;
      const userId = parsedUser?.id || "anonymous";
      return `ids-action-log-filters:${userId}`;
    } catch {
      return "ids-action-log-filters:anonymous";
    }
  };

  const getVerifyHistoryStorageKey = () => {
    try {
      const rawUser = localStorage.getItem("user");
      const parsedUser = rawUser ? JSON.parse(rawUser) : null;
      const userId = parsedUser?.id || "anonymous";
      return `ids-checksum-verify-history:${userId}`;
    } catch {
      return "ids-checksum-verify-history:anonymous";
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [
        summaryData,
        metricsData,
        alertsData,
        actionLogsData,
        blockedData,
      ] = await Promise.all([
        getIDSSummary(),
        getIDSMetrics(),
        getIDSAlerts({
          status,
          severity,
          search: search.trim() || undefined,
          page,
          per_page: 10,
        }),
        getIDSActionLogs({
          per_page: 8,
          page: logsPage,
          action_type: logActionType,
          severity: logSeverity,
          search: logSearch.trim() || undefined,
          date_from: logDateFrom || undefined,
          date_to: logDateTo || undefined,
        }),
        getBlockedIPs(),
      ]);
      setSummary(summaryData);
      setMetrics(metricsData);
      setAlerts(Array.isArray(alertsData.data) ? alertsData.data : []);
      setLastPage(Math.max(1, alertsData.last_page || 1));
      setActionLogs(
        Array.isArray(actionLogsData.data) ? actionLogsData.data : [],
      );
      setLogsLastPage(Math.max(1, actionLogsData.last_page || 1));
      setBlockedIps(Array.isArray(blockedData) ? blockedData.slice(0, 8) : []);
    } catch {
      setSummary(EMPTY_SUMMARY);
      setMetrics(EMPTY_METRICS);
      setAlerts([]);
      setBlockedIps([]);
      setActionLogs([]);
      setLogsLastPage(1);
      setLastPage(1);
    } finally {
      setLoading(false);
    }
  };

  const loadAIInsight = async () => {
    setAiInsightLoading(true);
    setAiInsightError("");
    try {
      const insight = await getIDSAIInsights();
      setAiInsight(insight);
    } catch {
      setAiInsight(null);
      setAiInsightError(
        "AI insight belum tersedia. Data IDS real-time tetap aktif.",
      );
    } finally {
      setAiInsightLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [status, severity, page, logsPage]);

  useEffect(() => {
    loadAIInsight();
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      loadData();
    }, 15000);
    return () => clearInterval(interval);
  }, [
    status,
    severity,
    page,
    search,
    logActionType,
    logSeverity,
    logDateFrom,
    logDateTo,
    logsPage,
  ]);

  useEffect(() => {
    const key = getFilterStorageKey();
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (typeof saved.logActionType === "string") {
        setLogActionType(saved.logActionType);
      }
      if (typeof saved.logSeverity === "string") {
        setLogSeverity(saved.logSeverity);
      }
      if (typeof saved.logSearch === "string") {
        setLogSearch(saved.logSearch);
      }
      if (typeof saved.logDateFrom === "string") {
        setLogDateFrom(saved.logDateFrom);
      }
      if (typeof saved.logDateTo === "string") {
        setLogDateTo(saved.logDateTo);
      }
    } catch {
      // Ignore invalid saved filter payload.
    }
  }, []);

  useEffect(() => {
    const key = getFilterStorageKey();
    const payload = {
      logActionType,
      logSeverity,
      logSearch,
      logDateFrom,
      logDateTo,
    };
    localStorage.setItem(key, JSON.stringify(payload));
  }, [logActionType, logSeverity, logSearch, logDateFrom, logDateTo]);

  useEffect(() => {
    const key = getVerifyHistoryStorageKey();
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        setVerifyHistory(parsed.slice(0, 8));
      }
    } catch {
      // Ignore invalid checksum history.
    }
  }, []);

  const handleResolve = async (alertId: string) => {
    setResolvingId(alertId);
    try {
      await resolveIDSAlert(alertId, "Resolved from IDS Center");
      await loadData();
    } finally {
      setResolvingId(null);
    }
  };

  const handleMitigate = async (alertId: string) => {
    setMitigatingId(alertId);
    try {
      const parsedDuration = Number.parseInt(mitigationDuration, 10);
      const duration = Number.isFinite(parsedDuration)
        ? Math.max(1, Math.min(parsedDuration, 8760))
        : 24;
      await mitigateIDSAlert(alertId, {
        duration_hours: duration,
        mitigation_note:
          mitigationNote || "Automatic mitigation from IDS Center",
        approved: approvalConfirmed,
        approval_note: approvalNote || undefined,
      });
      setMitigationDialogOpen(false);
      setSelectedAlert(null);
      setApprovalConfirmed(false);
      setApprovalNote("");
      await loadData();
    } finally {
      setMitigatingId(null);
    }
  };

  const openMitigationDialog = (alert: IDSAlert) => {
    setSelectedAlert(alert);
    setApprovalConfirmed(false);
    setApprovalNote("");
    setMitigationDialogOpen(true);
  };

  const loadDetailActionLogs = async (alertId: string) => {
    setDetailActionLogsLoading(true);
    try {
      const result = await getIDSActionLogs({ alert_id: alertId, per_page: 50 });
      setDetailActionLogs(Array.isArray(result.data) ? result.data : []);
    } catch {
      setDetailActionLogs([]);
    } finally {
      setDetailActionLogsLoading(false);
    }
  };

  const openDetailDialog = (alert: IDSAlert) => {
    setDetailAlert(alert);
    setDetailNote("");
    setDetailDialogOpen(true);
    void loadDetailActionLogs(alert.id);
  };

  const handleAnnotate = async () => {
    if (!detailAlert || !detailNote.trim()) return;
    setAnnotatingId(detailAlert.id);
    try {
      await annotateIDSAlert(detailAlert.id, detailNote.trim());
      setDetailNote("");
      await loadDetailActionLogs(detailAlert.id);
      await loadData();
    } finally {
      setAnnotatingId(null);
    }
  };

  const handleFalsePositive = async (alertId: string) => {
    setMarkingFalsePositiveId(alertId);
    try {
      await markFalsePositiveIDSAlert(alertId, detailNote.trim() || undefined);
      setDetailDialogOpen(false);
      setDetailAlert(null);
      setDetailNote("");
      await loadData();
    } finally {
      setMarkingFalsePositiveId(null);
    }
  };

  const needsApproval =
    (selectedAlert?.requires_approval ?? false) ||
    selectedAlert?.severity === "high" ||
    selectedAlert?.severity === "critical";

  const handleUnblock = async (ip: string) => {
    setUnblockingIp(ip);
    try {
      await unblockIP(ip);
      await loadData();
    } finally {
      setUnblockingIp(null);
    }
  };

  const handleApplyFilters = () => {
    setPage(1);
    loadData();
  };

  const handleApplyLogFilters = () => {
    setLogsPage(1);
    loadData();
  };

  const handleResetLogFilters = () => {
    setLogActionType("all");
    setLogSeverity("all");
    setLogSearch("");
    setLogDateFrom("");
    setLogDateTo("");
    setLogsPage(1);
    loadData();
  };

  const handleExportLogsCsv = async () => {
    setExportingLogs(true);
    try {
      const result = await exportIDSActionLogsCsv({
        action_type: logActionType,
        severity: logSeverity,
        search: logSearch.trim() || undefined,
        date_from: logDateFrom || undefined,
        date_to: logDateTo || undefined,
      });
      setLastExportChecksum(result.checksum || null);
      const fileName = `ids-action-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      setLastExportFileName(fileName);
      if (result.checksum) {
        setChecksumToVerify(result.checksum);
      }
      const url = URL.createObjectURL(result.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExportingLogs(false);
    }
  };

  const handleExportLogsJson = async () => {
    setExportingLogsJson(true);
    try {
      const payload = await exportIDSActionLogsJson({
        action_type: logActionType,
        severity: logSeverity,
        search: logSearch.trim() || undefined,
        date_from: logDateFrom || undefined,
        date_to: logDateTo || undefined,
      });
      setLastExportChecksum(payload.checksum_sha256 || null);
      const fileName = `ids-action-logs-${new Date().toISOString().slice(0, 10)}.json`;
      setLastExportFileName(fileName);
      if (payload.checksum_sha256) {
        setChecksumToVerify(payload.checksum_sha256);
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExportingLogsJson(false);
    }
  };

  const handleExportLogsNdjson = async () => {
    setExportingLogsNdjson(true);
    try {
      const result = await exportIDSActionLogsNdjson({
        action_type: logActionType,
        severity: logSeverity,
        search: logSearch.trim() || undefined,
        date_from: logDateFrom || undefined,
        date_to: logDateTo || undefined,
      });
      setLastExportChecksum(result.checksum || null);
      const fileName = `ids-action-logs-${new Date().toISOString().slice(0, 10)}.ndjson`;
      setLastExportFileName(fileName);
      if (result.checksum) {
        setChecksumToVerify(result.checksum);
      }
      const url = URL.createObjectURL(result.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } finally {
      setExportingLogsNdjson(false);
    }
  };

  const normalizeChecksum = (value: string) =>
    value.replace(/\s+/g, "").toLowerCase();

  const toHex = (bytes: Uint8Array) =>
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

  const computeSha256ForFile = async (file: File) => {
    const data = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", data);
    return toHex(new Uint8Array(digest));
  };

  const handleCopyChecksum = async () => {
    if (!lastExportChecksum) return;
    try {
      await navigator.clipboard.writeText(lastExportChecksum);
      setChecksumCopied(true);
      setTimeout(() => setChecksumCopied(false), 1500);
    } catch {
      setChecksumCopied(false);
    }
  };

  const handleVerifyChecksum = async () => {
    if (!verifyFile || !checksumToVerify) {
      setChecksumVerifyMessage("Pilih file dan isi checksum terlebih dahulu.");
      setChecksumVerifyStatus("error");
      return;
    }

    setVerifyingChecksum(true);
    setChecksumVerifyMessage("");
    setChecksumVerifyStatus("idle");
    try {
      const calculated = await computeSha256ForFile(verifyFile);
      const expected = normalizeChecksum(checksumToVerify);
      const matches = calculated === expected;
      if (matches) {
        setChecksumVerifyMessage(`Checksum valid (match): ${calculated}`);
        setChecksumVerifyStatus("ok");
      } else {
        setChecksumVerifyMessage(
          `Checksum mismatch. expected=${expected} calculated=${calculated}`,
        );
        setChecksumVerifyStatus("fail");
      }

      const historyEntry = {
        ts: new Date().toISOString(),
        fileName: verifyFile.name,
        expected,
        calculated,
        status: matches ? ("ok" as const) : ("fail" as const),
      };
      const nextHistory = [historyEntry, ...verifyHistory].slice(0, 8);
      setVerifyHistory(nextHistory);
      localStorage.setItem(
        getVerifyHistoryStorageKey(),
        JSON.stringify(nextHistory),
      );
    } catch {
      setChecksumVerifyMessage("Gagal menghitung checksum file.");
      setChecksumVerifyStatus("error");

      const historyEntry = {
        ts: new Date().toISOString(),
        fileName: verifyFile.name,
        expected: normalizeChecksum(checksumToVerify),
        calculated: "",
        status: "error" as const,
      };
      const nextHistory = [historyEntry, ...verifyHistory].slice(0, 8);
      setVerifyHistory(nextHistory);
      localStorage.setItem(
        getVerifyHistoryStorageKey(),
        JSON.stringify(nextHistory),
      );
    } finally {
      setVerifyingChecksum(false);
    }
  };

  const handleDownloadChecksumFile = () => {
    if (!lastExportChecksum) return;
    const refName = lastExportFileName || "ids-action-logs-export";
    const content = `${lastExportChecksum}  ${refName}\n`;
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${refName}.sha256`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleSaveCurrentFilters = () => {
    const key = getFilterStorageKey();
    const payload = {
      logActionType,
      logSeverity,
      logSearch,
      logDateFrom,
      logDateTo,
    };
    localStorage.setItem(key, JSON.stringify(payload));
  };

  const handleLoadSavedFilters = () => {
    const key = getFilterStorageKey();
    const raw = localStorage.getItem(key);
    if (!raw) return;
    try {
      const saved = JSON.parse(raw);
      setLogActionType(saved.logActionType || "all");
      setLogSeverity(saved.logSeverity || "all");
      setLogSearch(saved.logSearch || "");
      setLogDateFrom(saved.logDateFrom || "");
      setLogDateTo(saved.logDateTo || "");
      setLogsPage(1);
    } catch {
      // Ignore invalid saved filter payload.
    }
  };

  const toInputDate = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const handleApplyQuickDatePreset = (preset: "today" | "7d" | "30d") => {
    const now = new Date();
    const end = toInputDate(now);

    if (preset === "today") {
      setLogDateFrom(end);
      setLogDateTo(end);
      setLogsPage(1);
      return;
    }

    const days = preset === "7d" ? 6 : 29;
    const startDate = new Date(now);
    startDate.setDate(now.getDate() - days);
    setLogDateFrom(toInputDate(startDate));
    setLogDateTo(end);
    setLogsPage(1);
  };

  const handleRefreshAll = () => {
    loadData();
    loadAIInsight();
  };

  const aiSummary = aiInsight?.summary?.summary;
  const aiHighPriorityAlerts =
    Number(aiSummary?.severity_counts?.critical || 0) +
    Number(aiSummary?.severity_counts?.high || 0);
  const aiAvgResponse =
    aiSummary?.ai_avg_response_ms_24h === null ||
    aiSummary?.ai_avg_response_ms_24h === undefined
      ? "-"
      : `${Math.round(aiSummary.ai_avg_response_ms_24h)} ms`;
  const aiModeClass =
    aiInsight?.mode === "ai"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : "border-amber-200 bg-amber-50 text-amber-700";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-md border bg-background px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border bg-muted">
            <ShieldAlert className="h-5 w-5 text-primary" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-3xl font-semibold tracking-tight">
              IDS Center
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Badge variant="secondary">Admin / Auditor</Badge>
              <Badge variant="outline">Auto-refresh 15s</Badge>
              <Badge variant="outline">{alerts.length} alerts loaded</Badge>
            </div>
          </div>
        </div>
        <Button
          variant="outline"
          onClick={handleRefreshAll}
          disabled={loading || aiInsightLoading}
        >
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList>
          <TabsTrigger value="overview">Ringkasan</TabsTrigger>
          <TabsTrigger value="triage">Triase Cepat</TabsTrigger>
          <TabsTrigger value="queue">Antrean & Riwayat</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b bg-muted/20 pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Open Alerts
            </CardTitle>
            <ShieldAlert className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="pt-4 text-3xl font-semibold">
              {summary.open_alerts}
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b bg-red-50 pb-3">
            <CardTitle className="text-sm font-medium text-red-700">
              Critical / High
            </CardTitle>
            <Siren className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="pt-4 text-3xl font-semibold text-red-600">
              {summary.critical_open_alerts}
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b bg-emerald-50 pb-3">
            <CardTitle className="text-sm font-medium text-emerald-700">
              Resolved Today
            </CardTitle>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="pt-4 text-3xl font-semibold text-emerald-600">
              {summary.resolved_today}
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b bg-muted/20 pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Blocked IPs
            </CardTitle>
            <Ban className="h-4 w-4 text-slate-600" />
          </CardHeader>
          <CardContent>
            <div className="pt-4 text-3xl font-semibold">
              {summary.blocked_ips}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              MTTD (7d)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold">
              {metrics.mttd_minutes === null
                ? "-"
                : `${metrics.mttd_minutes.toFixed(1)} min`}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              MTTR (7d)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold">
              {metrics.mttr_minutes === null
                ? "-"
                : `${metrics.mttr_minutes.toFixed(1)} min`}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              False Positive Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold text-amber-600">
              {metrics.false_positive_rate.toFixed(2)}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {metrics.false_positive_count}/{metrics.reviewed_count} reviewed
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Actions (24h)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-semibold">
              {metrics.actions_last_24_hours}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden border-slate-200">
        <CardHeader className="border-b bg-muted/30">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
                <Brain className="h-5 w-5 text-primary" />
                AI Security Insight
                {aiInsight && (
                  <Badge variant="outline" className={aiModeClass}>
                    {aiInsight.mode === "ai" ? "AI" : "Fallback"}
                  </Badge>
                )}
              </CardTitle>
              <CardDescription>
                Prioritas risiko berdasarkan alert IDS dan aktivitas AI terbaru.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {aiInsight?.model && (
                <Badge variant="secondary" className="max-w-full truncate">
                  Model: {aiInsight.model}
                </Badge>
              )}
              {aiInsight && (
                <Badge variant="outline" className="gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {aiInsight.processing_time_ms} ms
                </Badge>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={loadAIInsight}
                disabled={aiInsightLoading}
              >
                <RefreshCw
                  className={`h-4 w-4 mr-2 ${
                    aiInsightLoading ? "animate-spin" : ""
                  }`}
                />
                Analisis Ulang
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="grid lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="min-h-[220px] p-5">
              {aiInsightLoading ? (
                <div className="space-y-4">
                  <div className="h-4 w-44 rounded bg-muted animate-pulse" />
                  <div className="space-y-2">
                    <div className="h-3 rounded bg-muted animate-pulse" />
                    <div className="h-3 w-11/12 rounded bg-muted animate-pulse" />
                    <div className="h-3 w-4/5 rounded bg-muted animate-pulse" />
                  </div>
                  <div className="h-20 rounded-md bg-muted animate-pulse" />
                </div>
              ) : aiInsightError ? (
                <div className="rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  {aiInsightError}
                </div>
              ) : aiInsight ? (
                <div className="max-w-none text-sm leading-7 text-foreground">
                  <ReactMarkdown
                    components={{
                    h1: ({ children }) => (
                      <h3 className="mt-0 mb-3 text-base font-semibold">
                        {children}
                      </h3>
                    ),
                    h2: ({ children }) => (
                      <h3 className="mt-5 mb-2 text-base font-semibold">
                        {children}
                      </h3>
                    ),
                    h3: ({ children }) => (
                      <h3 className="mt-5 mb-2 text-sm font-semibold">
                        {children}
                      </h3>
                    ),
                    p: ({ children }) => (
                      <p className="mb-3 last:mb-0">{children}</p>
                    ),
                    ul: ({ children }) => (
                      <ul className="mb-3 list-disc space-y-1 pl-5">
                        {children}
                      </ul>
                    ),
                    ol: ({ children }) => (
                      <ol className="mb-3 list-decimal space-y-1 pl-5">
                        {children}
                      </ol>
                    ),
                    li: ({ children }) => <li>{children}</li>,
                    strong: ({ children }) => (
                      <strong className="font-semibold">{children}</strong>
                    ),
                    }}
                  >
                    {aiInsight.insight}
                  </ReactMarkdown>
                </div>
              ) : (
                <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                  Belum ada insight yang dimuat.
                </div>
              )}
            </div>
            <div className="border-t bg-muted/20 p-5 lg:border-l lg:border-t-0">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <div className="rounded-md border bg-background p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-muted-foreground">
                      Open Alerts
                    </span>
                    <ShieldAlert className="h-4 w-4 text-red-600" />
                  </div>
                  <div className="mt-2 text-2xl font-semibold">
                    {aiSummary?.open_alerts ?? summary.open_alerts}
                  </div>
                </div>
                <div className="rounded-md border bg-background p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-muted-foreground">
                      High Priority
                    </span>
                    <Siren className="h-4 w-4 text-orange-600" />
                  </div>
                  <div className="mt-2 text-2xl font-semibold">
                    {aiInsight
                      ? aiHighPriorityAlerts
                      : summary.critical_open_alerts}
                  </div>
                </div>
                <div className="rounded-md border bg-background p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-muted-foreground">
                      Failed Login 24h
                    </span>
                    <Activity className="h-4 w-4 text-amber-600" />
                  </div>
                  <div className="mt-2 text-2xl font-semibold">
                    {aiSummary?.failed_logins_24h ?? "-"}
                  </div>
                </div>
                <div className="rounded-md border bg-background p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-muted-foreground">
                      AI Avg 24h
                    </span>
                    <Clock className="h-4 w-4 text-emerald-600" />
                  </div>
                  <div className="mt-2 text-2xl font-semibold">
                    {aiAvgResponse}
                  </div>
                </div>
              </div>
              {aiInsight?.cached && (
                <div className="mt-3 rounded-md border border-slate-200 bg-background px-3 py-2 text-xs text-muted-foreground">
                  Cached response aktif.
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {!loading && summary.open_alerts === 0 && (
        <Card className="border-green-200 bg-green-50/50 dark:bg-green-950/20 dark:border-green-900">
          <CardContent className="pt-6 text-sm flex items-center gap-2 text-green-700 dark:text-green-300">
            <ShieldCheck className="h-5 w-5" />
            Tidak ada alert IDS terbuka saat ini.
          </CardContent>
        </Card>
      )}
        </TabsContent>

        <TabsContent value="triage" className="space-y-6">
      <Card className="overflow-hidden">
        <CardHeader className="border-b bg-muted/20">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Siren className="h-5 w-5 text-red-600" />
                Alert Triage
              </CardTitle>
              <CardDescription>
                Alert terbuka terbaru untuk keputusan cepat.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">{alerts.length} loaded</Badge>
              <Badge variant="outline">Filter: {status}</Badge>
              <Badge variant="outline">Severity: {severity}</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {alerts.length === 0 ? (
            <div className="p-5 text-sm text-muted-foreground">
              Tidak ada alert yang cocok dengan filter saat ini.
            </div>
          ) : (
            <div className="divide-y">
              {alerts.slice(0, 4).map((alert) => (
                <div
                  key={`triage-${alert.id}`}
                  className="grid gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_220px] lg:items-center"
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        className={
                          badgeClassBySeverity[alert.severity] ||
                          "bg-gray-500 text-white"
                        }
                      >
                        {alert.severity.toUpperCase()}
                      </Badge>
                      <Badge variant="outline">{alert.type}</Badge>
                      <span className="font-mono text-xs text-muted-foreground">
                        {alert.ip_address || "Unknown IP"}
                      </span>
                      {typeof alert.risk_score === "number" && (
                        <Badge variant="secondary">
                          Risk {alert.risk_score}
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm font-medium leading-6">
                      {alert.message}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {toWIB(alert.created_at)}
                    </p>
                  </div>
                  <div className="flex gap-2 lg:justify-end">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openDetailDialog(alert)}
                    >
                      <Info className="h-4 w-4 mr-2" />
                      Detail
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openMitigationDialog(alert)}
                      disabled={
                        mitigatingId === alert.id || alert.status === "resolved"
                      }
                    >
                      <Ban className="h-4 w-4 mr-2" />
                      Mitigate
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleResolve(alert.id)}
                      disabled={
                        resolvingId === alert.id || alert.status === "resolved"
                      }
                    >
                      <CheckCircle2 className="h-4 w-4 mr-2" />
                      Resolve
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Siren className="h-5 w-5 text-primary" />
            Brute-force Sources (24h)
          </CardTitle>
          <CardDescription>
            IP dengan percobaan login gagal minimal 5 kali dalam 24 jam.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {summary.bruteforce_sources.length === 0 ? (
            <div className="text-sm text-muted-foreground">
              Tidak ada sumber brute-force terdeteksi.
            </div>
          ) : (
            summary.bruteforce_sources.map((source) => (
              <div
                key={source.ip_address}
                className="flex items-center justify-between border rounded-md p-3"
              >
                <div className="font-mono text-sm">{source.ip_address}</div>
                <Badge variant="secondary">{source.attempts} attempts</Badge>
              </div>
            ))
          )}
        </CardContent>
      </Card>
        </TabsContent>

        <TabsContent value="queue" className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>IDS Action Logs (Immutable)</CardTitle>
          <CardDescription>
            Riwayat keputusan IDS terbaru untuk audit trail.
          </CardDescription>
          <div className="flex items-center gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={handleApplyLogFilters}>
              Apply Logs
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleResetLogFilters}
              disabled={loading}
            >
              <RotateCcw className="h-4 w-4 mr-2" />
              Reset
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportLogsCsv}
              disabled={exportingLogs}
            >
              <Download className="h-4 w-4 mr-2" />
              {exportingLogs ? "Exporting..." : "Export CSV"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportLogsJson}
              disabled={exportingLogsJson}
            >
              {exportingLogsJson ? "Exporting..." : "Export JSON"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportLogsNdjson}
              disabled={exportingLogsNdjson}
            >
              {exportingLogsNdjson ? "Exporting..." : "Export NDJSON"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSaveCurrentFilters}
            >
              Save Filters
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleLoadSavedFilters}
            >
              Load Saved
            </Button>
          </div>
          {lastExportChecksum && (
            <div className="pt-1 space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-xs text-muted-foreground break-all">
                  SHA-256: {lastExportChecksum}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCopyChecksum}
                >
                  {checksumCopied ? "Copied" : "Copy checksum"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadChecksumFile}
                >
                  Download .sha256
                </Button>
              </div>
              <div className="grid gap-2 md:grid-cols-3">
                <Input
                  placeholder="Checksum SHA-256 untuk verifikasi"
                  value={checksumToVerify}
                  onChange={(e) => setChecksumToVerify(e.target.value)}
                />
                <Input
                  type="file"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setVerifyFile(file);
                  }}
                />
                <Button
                  variant="outline"
                  onClick={handleVerifyChecksum}
                  disabled={verifyingChecksum}
                >
                  {verifyingChecksum ? "Verifying..." : "Verify file checksum"}
                </Button>
              </div>
              {verifyFile && (
                <p className="text-xs text-muted-foreground">
                  File: {verifyFile.name}
                </p>
              )}
              {checksumVerifyMessage && (
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge
                    variant="outline"
                    className={
                      checksumVerifyStatus === "ok"
                        ? "border-green-500 text-green-700"
                        : checksumVerifyStatus === "fail"
                          ? "border-red-500 text-red-700"
                          : "border-amber-500 text-amber-700"
                    }
                  >
                    {checksumVerifyStatus === "ok"
                      ? "MATCH"
                      : checksumVerifyStatus === "fail"
                        ? "MISMATCH"
                        : "ERROR"}
                  </Badge>
                  <p className="text-xs text-muted-foreground break-all">
                    {checksumVerifyMessage}
                  </p>
                </div>
              )}
              {verifyHistory.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium">Verification History</p>
                  {verifyHistory.map((item, idx) => (
                    <div
                      key={`${item.ts}-${idx}`}
                      className="rounded border p-2 text-xs space-y-1"
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge
                          variant="outline"
                          className={
                            item.status === "ok"
                              ? "border-green-500 text-green-700"
                              : item.status === "fail"
                                ? "border-red-500 text-red-700"
                                : "border-amber-500 text-amber-700"
                          }
                        >
                          {item.status.toUpperCase()}
                        </Badge>
                        <span className="text-muted-foreground">
                          {toWIB(item.ts)}
                        </span>
                      </div>
                      <p className="text-muted-foreground">
                        File: {item.fileName}
                      </p>
                      <p className="break-all text-muted-foreground">
                        Expected: {item.expected}
                      </p>
                      <p className="break-all text-muted-foreground">
                        Calculated: {item.calculated || "-"}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="flex gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleApplyQuickDatePreset("today")}
            >
              Today
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleApplyQuickDatePreset("7d")}
            >
              Last 7d
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleApplyQuickDatePreset("30d")}
            >
              Last 30d
            </Button>
          </div>
          <div className="grid gap-2 md:grid-cols-5 pt-2">
            <select
              className="h-10 rounded-md border bg-background px-3 text-sm"
              value={logActionType}
              onChange={(e) => setLogActionType(e.target.value)}
            >
              <option value="all">All Actions</option>
              <option value="resolve_alert">resolve_alert</option>
              <option value="mitigate_alert">mitigate_alert</option>
              <option value="block_ip">block_ip</option>
              <option value="unblock_ip">unblock_ip</option>
              <option value="terminate_session">terminate_session</option>
            </select>
            <select
              className="h-10 rounded-md border bg-background px-3 text-sm"
              value={logSeverity}
              onChange={(e) =>
                setLogSeverity(
                  e.target.value as
                    | "all"
                    | "low"
                    | "medium"
                    | "high"
                    | "critical",
                )
              }
            >
              <option value="all">All Severity</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <Input
              type="date"
              value={logDateFrom}
              onChange={(e) => setLogDateFrom(e.target.value)}
            />
            <Input
              type="date"
              value={logDateTo}
              onChange={(e) => setLogDateTo(e.target.value)}
            />
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Cari IP, reason, actor..."
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleApplyLogFilters();
                }}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {actionLogs.length === 0 ? (
            <div className="text-sm text-muted-foreground">
              Belum ada action logs IDS.
            </div>
          ) : (
            actionLogs.map((log) => (
              <button
                key={log.id}
                type="button"
                onClick={() => setLogDetail(log)}
                className="w-full text-left border rounded-md p-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 hover:bg-accent transition-colors"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="outline">{log.action_type}</Badge>
                    {log.severity && (
                      <Badge
                        className={
                          badgeClassBySeverity[log.severity] ||
                          "bg-gray-500 text-white"
                        }
                      >
                        {log.severity.toUpperCase()}
                      </Badge>
                    )}
                    <span className="font-mono text-xs text-muted-foreground">
                      {log.target_ip}
                    </span>
                    {typeof log.risk_score === "number" && (
                      <Badge variant="secondary">Risk {log.risk_score}</Badge>
                    )}
                    {log.decision && (
                      <Badge variant="outline">{log.decision}</Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {log.reason || "-"}
                  </p>
                </div>
                <div className="text-right text-xs text-muted-foreground">
                  <p>{log.actor_name || log.actor_email || "System"}</p>
                  <p>{toWIB(log.created_at)}</p>
                </div>
              </button>
            ))
          )}

          <div className="flex items-center justify-between pt-2">
            <p className="text-xs text-muted-foreground">
              Logs page {logsPage} of {logsLastPage}
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={logsPage <= 1 || loading}
                onClick={() => setLogsPage((prev) => Math.max(1, prev - 1))}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={logsPage >= logsLastPage || loading}
                onClick={() =>
                  setLogsPage((prev) => Math.min(logsLastPage, prev + 1))
                }
              >
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Blocked IP Quick Actions</CardTitle>
          <CardDescription>
            Daftar singkat IP yang sedang diblokir untuk tindakan unblock cepat.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {blockedIps.length === 0 ? (
            <div className="text-sm text-muted-foreground">
              Tidak ada IP yang sedang diblokir.
            </div>
          ) : (
            blockedIps.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between border rounded-md p-3"
              >
                <div>
                  <p className="font-mono text-sm">{item.ip_address}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleUnblock(item.ip_address)}
                  disabled={unblockingIp === item.ip_address}
                >
                  {unblockingIp === item.ip_address
                    ? "Unblocking..."
                    : "Unblock"}
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>IDS Alerts Queue</CardTitle>
          <CardDescription>
            Alert aktif yang perlu investigasi atau mitigasi.
          </CardDescription>
          <div className="grid gap-2 md:grid-cols-4 pt-2">
            <div className="relative md:col-span-2">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Cari message, IP, atau type..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleApplyFilters();
                }}
              />
            </div>

            <select
              className="h-10 rounded-md border bg-background px-3 text-sm"
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as "open" | "resolved" | "all")
              }
            >
              <option value="open">Open</option>
              <option value="resolved">Resolved</option>
              <option value="all">All</option>
            </select>

            <div className="flex gap-2">
              <select
                className="h-10 rounded-md border bg-background px-3 text-sm flex-1"
                value={severity}
                onChange={(e) =>
                  setSeverity(
                    e.target.value as
                      | "all"
                      | "low"
                      | "medium"
                      | "high"
                      | "critical",
                  )
                }
              >
                <option value="all">All Severity</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <Button variant="outline" onClick={handleApplyFilters}>
                Apply
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {alerts.length === 0 ? (
            <div className="text-sm text-muted-foreground">
              Tidak ada alert yang cocok.
            </div>
          ) : (
            alerts.map((alert) => (
              <div
                key={alert.id}
                className="border rounded-md p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge
                      className={
                        badgeClassBySeverity[alert.severity] ||
                        "bg-gray-500 text-white"
                      }
                    >
                      {alert.severity.toUpperCase()}
                    </Badge>
                    <Badge variant="outline">{alert.type}</Badge>
                    <span className="text-xs text-muted-foreground font-mono">
                      {alert.ip_address || "Unknown IP"}
                    </span>
                  </div>
                  <p className="text-sm font-medium">{alert.message}</p>
                  <p className="text-xs text-muted-foreground">
                    Risk score: {alert.risk_score ?? "-"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {toWIB(alert.created_at)}
                  </p>
                </div>

                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openDetailDialog(alert)}
                  >
                    <Info className="h-4 w-4 mr-2" />
                    Detail
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openMitigationDialog(alert)}
                    disabled={
                      mitigatingId === alert.id || alert.status === "resolved"
                    }
                  >
                    <Ban className="h-4 w-4 mr-2" />
                    {mitigatingId === alert.id ? "Mitigating..." : "Mitigate"}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => handleResolve(alert.id)}
                    disabled={
                      resolvingId === alert.id || alert.status === "resolved"
                    }
                  >
                    <CheckCircle2 className="h-4 w-4 mr-2" />
                    {resolvingId === alert.id ? "Resolving..." : "Resolve"}
                  </Button>
                </div>
              </div>
            ))
          )}

          <div className="flex items-center justify-between pt-2">
            <p className="text-xs text-muted-foreground">
              Page {page} of {lastPage}
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1 || loading}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= lastPage || loading}
                onClick={() => setPage((prev) => Math.min(lastPage, prev + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
        </TabsContent>
      </Tabs>

      <Dialog
        open={mitigationDialogOpen}
        onOpenChange={setMitigationDialogOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Konfirmasi Mitigasi Alert</DialogTitle>
            <DialogDescription>
              Tindakan ini akan memblokir IP sumber dan menandai alert sebagai
              resolved.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="text-sm rounded-md border p-3 bg-muted/30">
              <p className="font-medium">Alert</p>
              <p className="text-muted-foreground">
                {selectedAlert?.message || "-"}
              </p>
              <p className="text-xs font-mono text-muted-foreground mt-1">
                {selectedAlert?.ip_address || "Unknown IP"}
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium">Durasi blokir (jam)</label>
              <Input
                type="number"
                min={1}
                max={8760}
                value={mitigationDuration}
                onChange={(e) => setMitigationDuration(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium">Catatan mitigasi</label>
              <Input
                value={mitigationNote}
                onChange={(e) => setMitigationNote(e.target.value)}
                placeholder="Catatan mitigasi..."
              />
            </div>

            {needsApproval && (
              <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 dark:bg-amber-950/20 dark:border-amber-900">
                <p className="text-sm font-medium text-amber-700 dark:text-amber-300">
                  Alert high/critical memerlukan approval eksplisit sebelum
                  mitigasi.
                </p>
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="mitigation-approval"
                    checked={approvalConfirmed}
                    onCheckedChange={(v) => setApprovalConfirmed(Boolean(v))}
                  />
                  <label htmlFor="mitigation-approval" className="text-sm">
                    Saya menyetujui tindakan mitigasi untuk alert ini.
                  </label>
                </div>
                <Input
                  value={approvalNote}
                  onChange={(e) => setApprovalNote(e.target.value)}
                  placeholder="Catatan approval (opsional)"
                />
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setMitigationDialogOpen(false)}
            >
              Batal
            </Button>
            <Button
              onClick={() => selectedAlert && handleMitigate(selectedAlert.id)}
              disabled={
                !selectedAlert ||
                mitigatingId === selectedAlert.id ||
                (needsApproval && !approvalConfirmed)
              }
            >
              {selectedAlert && mitigatingId === selectedAlert.id
                ? "Mitigating..."
                : "Konfirmasi Mitigasi"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={detailDialogOpen} onOpenChange={setDetailDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Detail Alert</DialogTitle>
            <DialogDescription>
              {detailAlert?.message || "-"}
            </DialogDescription>
          </DialogHeader>

          {detailAlert && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  className={
                    badgeClassBySeverity[detailAlert.severity] ||
                    "bg-gray-500 text-white"
                  }
                >
                  {detailAlert.severity.toUpperCase()}
                </Badge>
                <Badge variant="outline">{detailAlert.type}</Badge>
                <span className="font-mono text-xs text-muted-foreground">
                  {detailAlert.ip_address || "Unknown IP"}
                </span>
              </div>

              {(() => {
                const guidance = getIdsGuidance(detailAlert.type);
                return (
                  <div className="space-y-3">
                    <div className="rounded-md border border-blue-200 bg-blue-50 p-3 space-y-2 dark:border-blue-900 dark:bg-blue-950/20">
                      <p className="text-sm font-medium">
                        {guidance.label} — Apa yang terjadi?
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {guidance.whatHappened}
                      </p>
                      <p className="text-sm">
                        <span className="font-medium">Seberapa mendesak: </span>
                        <span className="text-muted-foreground">
                          {guidance.urgency}
                        </span>
                      </p>
                    </div>

                    <div className="rounded-md border p-3 bg-muted/30 space-y-2">
                      <p className="text-sm font-medium">
                        Langkah Respons Disarankan (teknis)
                      </p>
                      <ul className="text-sm text-muted-foreground list-disc pl-5 space-y-1">
                        {guidance.steps.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-2">
                <p className="text-sm font-medium">Riwayat Aksi</p>
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {detailActionLogsLoading ? (
                    <p className="text-xs text-muted-foreground">Memuat...</p>
                  ) : detailActionLogs.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Belum ada aksi tercatat untuk alert ini.
                    </p>
                  ) : (
                    detailActionLogs.map((log) => (
                      <div key={log.id} className="text-xs border rounded p-2">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">
                            {log.action_type}
                          </span>
                          <span className="text-muted-foreground">
                            {toWIB(log.created_at)}
                          </span>
                        </div>
                        {log.reason && (
                          <p className="text-muted-foreground mt-1">
                            {log.reason}
                          </p>
                        )}
                        {log.actor_name && (
                          <p className="text-muted-foreground mt-1">
                            oleh {log.actor_name}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {detailAlert.status !== "resolved" && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    Catatan investigasi
                  </label>
                  <Input
                    value={detailNote}
                    onChange={(e) => setDetailNote(e.target.value)}
                    placeholder="Tulis catatan investigasi..."
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleAnnotate}
                      disabled={
                        !detailNote.trim() ||
                        annotatingId === detailAlert.id
                      }
                    >
                      <Activity className="h-4 w-4 mr-2" />
                      {annotatingId === detailAlert.id
                        ? "Menyimpan..."
                        : "Tambah Catatan"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleFalsePositive(detailAlert.id)}
                      disabled={markingFalsePositiveId === detailAlert.id}
                    >
                      <XCircle className="h-4 w-4 mr-2" />
                      {markingFalsePositiveId === detailAlert.id
                        ? "Memproses..."
                        : "Tandai False Positive"}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailDialogOpen(false)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(logDetail)} onOpenChange={(open) => !open && setLogDetail(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Detail Aksi</DialogTitle>
            <DialogDescription>
              {actionTypeLabels[logDetail?.action_type || ""] ||
                logDetail?.action_type}
            </DialogDescription>
          </DialogHeader>

          {logDetail && (
            <div className="space-y-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                {logDetail.severity && (
                  <Badge
                    className={
                      badgeClassBySeverity[logDetail.severity] ||
                      "bg-gray-500 text-white"
                    }
                  >
                    {logDetail.severity.toUpperCase()}
                  </Badge>
                )}
                {typeof logDetail.risk_score === "number" && (
                  <Badge variant="secondary">Risk {logDetail.risk_score}</Badge>
                )}
                {logDetail.decision && (
                  <Badge variant="outline">
                    {decisionLabels[logDetail.decision] || logDetail.decision}
                  </Badge>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-md border p-3">
                <div>
                  <p className="text-xs text-muted-foreground">Dilakukan oleh</p>
                  <p>{logDetail.actor_name || logDetail.actor_email || "Sistem (otomatis)"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Waktu</p>
                  <p>{toWIB(logDetail.created_at)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">IP Terkait</p>
                  <p className="font-mono">{logDetail.target_ip || "-"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Alert Terkait</p>
                  <p className="font-mono text-xs">{logDetail.alert_id || "-"}</p>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">
                  Alasan / Catatan
                </p>
                <p className="rounded-md border p-3 bg-muted/30">
                  {logDetail.reason || "Tidak ada catatan."}
                </p>
              </div>

              {logDetail.metadata && Object.keys(logDetail.metadata).length > 0 && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">
                    Detail Tambahan
                  </p>
                  <pre className="rounded-md border p-3 bg-muted/30 text-xs overflow-x-auto">
                    {JSON.stringify(logDetail.metadata, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setLogDetail(null)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
