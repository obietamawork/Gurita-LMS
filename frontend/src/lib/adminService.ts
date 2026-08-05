import api from "./api";

export interface DashboardStats {
  totalUsers: number;
  totalStudents: number;
  totalTeachers: number;
  totalCourses: number;
  activeEnrollments: number;
  aiRequestsToday: number;
  securityAlerts: number;
  recentLogins: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  avatar?: string;
  roles: string[];
  status: "active" | "inactive" | "banned";
  created_at: string;
  last_login_at?: string;
}

export interface AuditLog {
  id: string;
  user_name: string;
  user_email: string;
  action: string;
  description: string;
  ip_address: string;
  user_agent: string;
  created_at: string;
  properties?: Record<string, unknown>;
}

export interface AILog {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  prompt_type: string;
  prompt_text: string;
  response_text?: string;
  tokens_used: number;
  response_time_ms: number;
  created_at: string;
}

export interface BlockedAttempt {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  prompt_text: string;
  block_reason: string;
  reviewed: boolean;
  created_at: string;
}

export const adminService = {
  // Dashboard
  getDashboardStats: async (): Promise<DashboardStats> => {
    const response = await api.get("/admin/dashboard-stats");
    return response.data.data;
  },

  // Users
  getUsers: async (params?: {
    search?: string;
    role?: string;
  }): Promise<User[]> => {
    const response = await api.get("/admin/users", { params });
    return response.data.data;
  },

  getUser: async (id: string): Promise<User> => {
    const response = await api.get(`/admin/users/${id}`);
    return response.data.data;
  },

  createUser: async (data: {
    name: string;
    email: string;
    password: string;
    role: string;
  }): Promise<User> => {
    const response = await api.post("/admin/users", data);
    return response.data.data;
  },

  updateUser: async (
    id: string,
    data: Partial<User & { role?: string }>,
  ): Promise<User> => {
    const response = await api.put(`/admin/users/${id}`, data);
    return response.data.data;
  },

  updateUserStatus: async (
    id: string,
    status: "active" | "inactive" | "banned",
  ): Promise<void> => {
    await api.patch(`/admin/users/${id}/status`, { status });
  },

  deleteUser: async (id: string): Promise<void> => {
    await api.delete(`/admin/users/${id}`);
  },

  // Audit Logs
  getAuditLogs: async (params?: {
    date?: string;
    action?: string;
  }): Promise<AuditLog[]> => {
    const response = await api.get("/admin/audit-logs", { params });
    return response.data.data;
  },

  // AI Logs
  getAILogs: async (): Promise<{
    usage_logs: AILog[];
    blocked_attempts: BlockedAttempt[];
  }> => {
    const response = await api.get("/admin/ai-logs");
    return response.data.data;
  },

  // Analytics
  getAnalytics: async () => {
    const response = await api.get("/admin/analytics");
    return response.data.data;
  },
};

export default adminService;
