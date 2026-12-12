export type DashboardStats = {
  totalUsers: number
  activeNow: number
  revenue: string
  growth: string
}

export type ActivityItem = {
  user: string
  action: string
  time: string
}

export type TrendPoint = {
  label: string
  success: number
  failed: number
  total: number
}
