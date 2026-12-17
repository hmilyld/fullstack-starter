import { apiClient } from "#lib/api/client.js"
import type {
  ActivityItem,
  DashboardStats,
  DashboardTrend,
} from "#lib/types/dashboard.js"

export async function getDashboardStats() {
  return apiClient.get<DashboardStats>("/dashboard/stats")
}

export async function getDashboardActivity() {
  return apiClient.get<ActivityItem[]>("/dashboard/activity")
}

export async function getDashboardTrend() {
  return apiClient.get<DashboardTrend>("/dashboard/trend")
}
