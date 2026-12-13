import { apiClient } from "@/api/client"
import type {
  ActivityItem,
  DashboardStats,
  DashboardTrend,
} from "@/types/dashboard"

export async function getDashboardStats() {
  return apiClient.get<DashboardStats>("/dashboard/stats")
}

export async function getDashboardActivity() {
  return apiClient.get<ActivityItem[]>("/dashboard/activity")
}

export async function getDashboardTrend() {
  return apiClient.get<DashboardTrend>("/dashboard/trend")
}
