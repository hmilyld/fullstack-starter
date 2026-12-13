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

/** 服务端聚合的近 N 天趋势（date 为 YYYY-MM-DD） */
export type TrendPointDto = {
  date: string
  success: number
  failed: number
}

export type DashboardTrend = {
  points: TrendPointDto[]
}
