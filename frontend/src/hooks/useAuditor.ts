import { useState, useEffect, useCallback } from "react";
import { useToast } from "./useToast";
import * as auditorService from "@/lib/auditorService";
import type {
  SecurityStats,
  SecurityLog,
  ActiveSession,
  BlockedIP,
} from "@/lib/auditorService";

/**
 * Hook for security dashboard statistics
 */
export function useSecurityStats() {
  const [stats, setStats] = useState<SecurityStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  const fetchStats = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await auditorService.getSecurityStats();
      setStats(data);
    } catch (err: any) {
      const message =
        err.response?.data?.message || "Failed to fetch security stats";
      setError(message);
      setStats(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return { stats, isLoading, error, refetch: fetchStats };
}

/**
 * Hook for security logs
 */
export function useSecurityLogs(initialParams?: {
  action?: string;
  model?: string;
  search?: string;
}) {
  const [logs, setLogs] = useState<SecurityLog[]>([]);
  const [pagination, setPagination] = useState({
    total: 0,
    per_page: 50,
    current_page: 1,
  });
  const [params, setParams] = useState(initialParams || {});
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const fetchLogs = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await auditorService.getSecurityLogs({
        ...params,
        page: pagination.current_page,
      });
      setLogs(data.data);
      setPagination({
        total: data.total,
        per_page: data.per_page,
        current_page: data.current_page,
      });
    } catch (err: any) {
      toast({
        title: "Error",
        description: err.response?.data?.message || "Failed to fetch logs",
        variant: "destructive",
      });
      setLogs([]);
    } finally {
      setIsLoading(false);
    }
  }, [params, pagination.current_page, toast]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const setFilter = (newParams: typeof params) => {
    setParams(newParams);
    setPagination((prev) => ({ ...prev, current_page: 1 }));
  };

  const setPage = (page: number) => {
    setPagination((prev) => ({ ...prev, current_page: page }));
  };

  return {
    logs,
    pagination,
    isLoading,
    setFilter,
    setPage,
    refetch: fetchLogs,
  };
}

/**
 * Hook for active sessions management
 */
export function useActiveSessions() {
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [stats, setStats] = useState({
    total_active: 0,
    by_role: {} as Record<string, number>,
  });
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const fetchSessions = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await auditorService.getActiveSessions();
      setSessions(data.sessions);
      setStats({
        total_active: data.total_active,
        by_role: data.by_role,
      });
    } catch (err: any) {
      toast({
        title: "Error",
        description: err.response?.data?.message || "Failed to fetch sessions",
        variant: "destructive",
      });
      setSessions([]);
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  const terminateSession = async (sessionId: string) => {
    try {
      await auditorService.terminateSession(sessionId);
      toast({
        title: "Session terminated",
        description: "User session has been terminated successfully.",
      });
      fetchSessions();
    } catch (err: any) {
      toast({
        title: "Error",
        description:
          err.response?.data?.message || "Failed to terminate session",
        variant: "destructive",
      });
    }
  };

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  return {
    sessions,
    stats,
    isLoading,
    terminateSession,
    refetch: fetchSessions,
  };
}

/**
 * Hook for blocked IPs management
 */
export function useBlockedIPs() {
  const [blockedIPs, setBlockedIPs] = useState<BlockedIP[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const fetchBlockedIPs = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await auditorService.getBlockedIPs();
      setBlockedIPs(data);
    } catch (err: any) {
      toast({
        title: "Error",
        description:
          err.response?.data?.message || "Failed to fetch blocked IPs",
        variant: "destructive",
      });
      setBlockedIPs([]);
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  const blockIP = async (data: {
    ip_address: string;
    reason: string;
    duration_hours: number;
  }) => {
    try {
      await auditorService.blockIP(data);
      toast({
        title: "IP blocked",
        description: `${data.ip_address} has been blocked.`,
      });
      fetchBlockedIPs();
    } catch (err: any) {
      toast({
        title: "Error",
        description: err.response?.data?.message || "Failed to block IP",
        variant: "destructive",
      });
    }
  };

  const unblockIP = async (ip: string) => {
    try {
      await auditorService.unblockIP(ip);
      toast({
        title: "IP unblocked",
        description: `${ip} has been unblocked.`,
      });
      fetchBlockedIPs();
    } catch (err: any) {
      toast({
        title: "Error",
        description: err.response?.data?.message || "Failed to unblock IP",
        variant: "destructive",
      });
    }
  };

  useEffect(() => {
    fetchBlockedIPs();
  }, [fetchBlockedIPs]);

  return {
    blockedIPs,
    isLoading,
    blockIP,
    unblockIP,
    refetch: fetchBlockedIPs,
  };
}

export default {
  useSecurityStats,
  useSecurityLogs,
  useActiveSessions,
  useBlockedIPs,
};
