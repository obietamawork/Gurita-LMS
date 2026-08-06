import api from "./api";

// =====================
// Types
// =====================

export interface SecurityStats {
  security_score: number;
  total_users: number;
  active_users: number;
  failed_logins_week: number;
  blocked_attempts: number;
  suspicious_activities: number;
  blocked_ips: number;
  today_logins: number;
  recent_threats: SecurityThreat[];
  threat_trends: ThreatTrend[];
}

export interface SecurityThreat {
  id: string;
  activity_type: string;
  description: string;
  severity: "low" | "medium" | "high" | "critical";
  ip_address: string;
  created_at: string;
}

export interface ThreatTrend {
  date: string;
  failed_logins: number;
}

export interface SecurityLog {
  id: string;
  log_name: string;
  description: string;
  subject_type: string;
  subject_id: string;
  event: string;
  properties: Record<string, any>;
  created_at: string;
  user_name: string;
  user_email: string;
}

export interface ActiveSession {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  ip_address: string;
  user_agent: string;
  last_activity: string;
  created_at: string;
  is_active: boolean;
}

export interface BlockedIP {
  id: string;
  ip_address: string;
  reason: string;
  blocked_by: string;
  blocked_by_name: string;
  blocked_until: string;
  created_at: string;
}

export interface IDSBruteForceSource {
  ip_address: string;
  attempts: number;
}

export interface IDSSummary {
  open_alerts: number;
  critical_open_alerts: number;
  resolved_today: number;
  blocked_ips: number;
  alerts_last_7_days: number;
  bruteforce_sources: IDSBruteForceSource[];
}

export interface IDSAlert {
  id: string;
  type: string;
  severity: "low" | "medium" | "high" | "critical";
  ip_address: string;
  message: string;
  details: Record<string, any>;
  risk_score?: number;
  requires_approval?: boolean;
  status: "open" | "resolved";
  resolved_at?: string | null;
  resolved_by_name?: string | null;
  created_at: string;
}

export interface IDSMetrics {
  window_days: number;
  alerts_last_7_days: number;
  resolved_last_7_days: number;
  mttd_minutes: number | null;
  mttr_minutes: number | null;
  false_positive_rate: number;
  false_positive_count: number;
  reviewed_count: number;
  actions_last_24_hours: number;
}

export interface IDSActionLog {
  id: string;
  alert_id: string | null;
  actor_user_id: string | null;
  actor_name: string | null;
  actor_email: string | null;
  action_type: string;
  target_ip: string;
  severity: "low" | "medium" | "high" | "critical" | null;
  risk_score: number | null;
  decision: string | null;
  reason: string | null;
  metadata: Record<string, any>;
  created_at: string;
}

export interface IDSExportFile {
  blob: Blob;
  checksum?: string;
}

export interface IDSAIInsightAlert {
  type: string;
  severity: "low" | "medium" | "high" | "critical" | string;
  ip_address: string | null;
  details: Record<string, any> | null;
  created_at: string;
}

export interface IDSAIInsight {
  mode: "ai" | "fallback";
  summary: {
    summary: {
      open_alerts: number;
      severity_counts: Record<string, number>;
      failed_logins_24h: number;
      top_source_ips_24h: Array<{
        ip_address: string;
        total: number;
      }>;
      ai_requests_24h: number;
      ai_success_24h: number;
      ai_avg_response_ms_24h: number | null;
    };
    recent_alerts: IDSAIInsightAlert[];
  };
  insight: string;
  model: string;
  cached: boolean;
  processing_time_ms: number;
}

// =====================
// API Functions
// =====================

/**
 * Get security dashboard statistics
 */
export async function getSecurityStats(): Promise<SecurityStats> {
  const response = await api.get("/auditor/dashboard-stats");
  return response.data.data;
}

/**
 * Get security logs with filtering
 */
export async function getSecurityLogs(params?: {
  action?: string;
  model?: string;
  date_from?: string;
  date_to?: string;
  search?: string;
  page?: number;
}): Promise<{
  data: SecurityLog[];
  total: number;
  per_page: number;
  current_page: number;
}> {
  const response = await api.get("/auditor/security-logs", { params });
  return response.data.data;
}

/**
 * Get active sessions
 */
export async function getActiveSessions(): Promise<{
  sessions: ActiveSession[];
  total_active: number;
  by_role: Record<string, number>;
}> {
  const response = await api.get("/auditor/active-sessions");
  return response.data.data;
}

/**
 * Terminate a user session
 */
export async function terminateSession(sessionId: string): Promise<void> {
  await api.post(`/auditor/sessions/${sessionId}/terminate`);
}

/**
 * Get blocked IPs
 */
export async function getBlockedIPs(): Promise<BlockedIP[]> {
  const response = await api.get("/auditor/blocked-ips");
  return response.data.data;
}

/**
 * Block an IP address
 */
export async function blockIP(data: {
  ip_address: string;
  reason: string;
  duration_hours: number;
}): Promise<void> {
  await api.post("/auditor/block-ip", data);
}

/**
 * Unblock an IP address
 */
export async function unblockIP(ip: string): Promise<void> {
  await api.delete(`/auditor/unblock-ip/${ip}`);
}

/**
 * Export security logs
 */
export async function exportSecurityLogs(params: {
  date_from: string;
  date_to: string;
  format?: "csv" | "json";
}): Promise<{ logs: SecurityLog[]; total: number }> {
  const response = await api.get("/auditor/export-logs", { params });
  return response.data.data;
}

export async function getIDSSummary(): Promise<IDSSummary> {
  const response = await api.get("/audit/ids/summary");
  return response.data.data;
}

export async function getIDSMetrics(): Promise<IDSMetrics> {
  const response = await api.get("/audit/ids/metrics");
  return response.data.data;
}

export async function getIDSAlerts(params?: {
  status?: "open" | "resolved" | "all";
  severity?: "low" | "medium" | "high" | "critical" | "all";
  search?: string;
  page?: number;
  per_page?: number;
}): Promise<{
  data: IDSAlert[];
  total: number;
  per_page: number;
  current_page: number;
  last_page: number;
}> {
  const response = await api.get("/audit/ids/alerts", { params });
  return response.data.data;
}

export async function getIDSAIInsights(): Promise<IDSAIInsight> {
  const response = await api.get("/auditor/ids/ai-insights", {
    timeout: 145000,
  });
  return response.data.data;
}

export async function resolveIDSAlert(
  id: string,
  resolution_note?: string,
): Promise<void> {
  await api.post(`/audit/ids/alerts/${id}/resolve`, { resolution_note });
}

export async function mitigateIDSAlert(
  id: string,
  payload?: {
    duration_hours?: number;
    mitigation_note?: string;
    approved?: boolean;
    approval_note?: string;
  },
): Promise<void> {
  await api.post(`/audit/ids/alerts/${id}/mitigate`, payload || {});
}

export async function annotateIDSAlert(id: string, note: string): Promise<void> {
  await api.post(`/audit/ids/alerts/${id}/annotate`, { note });
}

export async function markFalsePositiveIDSAlert(
  id: string,
  note?: string,
): Promise<void> {
  await api.post(`/audit/ids/alerts/${id}/false-positive`, { note });
}

export async function getIDSActionLogs(params?: {
  action_type?: string;
  severity?: "all" | "low" | "medium" | "high" | "critical";
  search?: string;
  date_from?: string;
  date_to?: string;
  alert_id?: string;
  page?: number;
  per_page?: number;
}): Promise<{
  data: IDSActionLog[];
  total: number;
  per_page: number;
  current_page: number;
  last_page: number;
}> {
  const response = await api.get("/audit/ids/action-logs", { params });
  return response.data.data;
}

export async function exportIDSActionLogsCsv(params?: {
  action_type?: string;
  severity?: "all" | "low" | "medium" | "high" | "critical";
  search?: string;
  date_from?: string;
  date_to?: string;
}): Promise<IDSExportFile> {
  const response = await api.get("/audit/ids/action-logs/export", {
    params,
    responseType: "blob",
  });
  return {
    blob: response.data as Blob,
    checksum: response.headers?.["x-checksum-sha256"],
  };
}

export async function exportIDSActionLogsNdjson(params?: {
  action_type?: string;
  severity?: "all" | "low" | "medium" | "high" | "critical";
  search?: string;
  date_from?: string;
  date_to?: string;
}): Promise<IDSExportFile> {
  const response = await api.get("/audit/ids/action-logs/export", {
    params: {
      ...params,
      format: "ndjson",
    },
    responseType: "blob",
  });
  return {
    blob: response.data as Blob,
    checksum: response.headers?.["x-checksum-sha256"],
  };
}

export async function exportIDSActionLogsJson(params?: {
  action_type?: string;
  severity?: "all" | "low" | "medium" | "high" | "critical";
  search?: string;
  date_from?: string;
  date_to?: string;
}): Promise<{ logs: IDSActionLog[]; total: number; checksum_sha256?: string }> {
  const response = await api.get("/audit/ids/action-logs/export", {
    params: {
      ...params,
      format: "json",
    },
  });
  return response.data.data;
}

// =====================
// Utility Functions
// =====================

/**
 * Get severity color for UI
 */
export function getSeverityColor(severity: string): string {
  switch (severity) {
    case "critical":
      return "text-red-600 bg-red-100 dark:bg-red-900/30";
    case "high":
      return "text-orange-600 bg-orange-100 dark:bg-orange-900/30";
    case "medium":
      return "text-yellow-600 bg-yellow-100 dark:bg-yellow-900/30";
    case "low":
      return "text-blue-600 bg-blue-100 dark:bg-blue-900/30";
    default:
      return "text-gray-600 bg-gray-100 dark:bg-gray-900/30";
  }
}

/**
 * Get security score color
 */
export function getScoreColor(score: number): string {
  if (score >= 90) return "text-green-600";
  if (score >= 70) return "text-yellow-600";
  if (score >= 50) return "text-orange-600";
  return "text-red-600";
}

/**
 * Format IP address for display
 */
export function formatIP(ip: string): string {
  // Mask last octet for privacy in logs
  const parts = ip.split(".");
  if (parts.length === 4) {
    return `${parts[0]}.${parts[1]}.${parts[2]}.***`;
  }
  return ip;
}

/**
 * Parse user agent string
 */
export function parseUserAgent(ua: string): {
  browser: string;
  os: string;
  device: string;
} {
  let browser = "Unknown";
  let os = "Unknown";
  let device = "Desktop";

  // Browser detection
  if (ua.includes("Chrome") && !ua.includes("Edg")) {
    browser = "Chrome";
  } else if (ua.includes("Firefox")) {
    browser = "Firefox";
  } else if (ua.includes("Safari") && !ua.includes("Chrome")) {
    browser = "Safari";
  } else if (ua.includes("Edg")) {
    browser = "Edge";
  } else if (ua.includes("Opera") || ua.includes("OPR")) {
    browser = "Opera";
  }

  // OS detection
  if (ua.includes("Windows")) {
    os = "Windows";
  } else if (ua.includes("Mac OS")) {
    os = "macOS";
  } else if (ua.includes("Linux")) {
    os = "Linux";
  } else if (ua.includes("Android")) {
    os = "Android";
    device = "Mobile";
  } else if (
    ua.includes("iOS") ||
    ua.includes("iPhone") ||
    ua.includes("iPad")
  ) {
    os = "iOS";
    device = ua.includes("iPad") ? "Tablet" : "Mobile";
  }

  return { browser, os, device };
}

export default {
  getSecurityStats,
  getSecurityLogs,
  getActiveSessions,
  terminateSession,
  getBlockedIPs,
  blockIP,
  unblockIP,
  exportSecurityLogs,
  getIDSSummary,
  getIDSMetrics,
  getIDSAlerts,
  getIDSAIInsights,
  getIDSActionLogs,
  exportIDSActionLogsCsv,
  exportIDSActionLogsNdjson,
  exportIDSActionLogsJson,
  resolveIDSAlert,
  mitigateIDSAlert,
  annotateIDSAlert,
  markFalsePositiveIDSAlert,
  getSeverityColor,
  getScoreColor,
  formatIP,
  parseUserAgent,
};
