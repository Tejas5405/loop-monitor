export type User = {
  id: number
  email: string
  full_name: string | null
  is_active: boolean
  is_verified: boolean
  role: string
  created_at: string
}

export type Monitor = {
  id: number
  user_id: number
  name: string
  url: string
  monitor_type: string
  interval_seconds: number
  http_method: string
  timeout_seconds: number
  expected_status_code: number
  enabled: boolean
  consecutive_failures: number
  failure_threshold: number
  next_check_at: string | null
  current_status: string
  last_checked_at: string | null
  created_at: string
  updated_at: string
}

export type CheckResult = {
  id: number
  monitor_id: number
  status_code: number | null
  latency_ms: number | null
  success: boolean
  error_message: string | null
  checked_at: string
  response_size_bytes: number | null
}

export type Incident = {
  id: number
  monitor_id: number
  title: string
  description: string | null
  state: string
  failure_count: number
  started_at: string
  resolved_at: string | null
  resolution_duration_seconds: number | null
  created_at: string
  updated_at: string
}

export type Deployment = {
  id: number
  monitor_id: number | null
  application_name: string
  environment: string
  version: string
  commit_sha: string
  result: string
  deployed_at: string
  created_at: string
}

export type UptimeStats = {
  monitor_id: number
  period_hours: number
  total_checks: number
  successful_checks: number
  failed_checks: number
  uptime_percentage: number
  avg_latency_ms: number | null
  min_latency_ms: number | null
  max_latency_ms: number | null
}

export type LatencyPoint = {
  checked_at: string
  latency_ms: number | null
  success: boolean
}

export type Analytics = {
  uptime: UptimeStats
  latency_history: LatencyPoint[]
}

export type AuthTokens = {
  access_token: string
  token_type: string
}

export type PublicStatusIncident = {
  id: number
  title: string
  state: string
  started_at: string
  resolved_at: string | null
}

export type PublicStatus = {
  monitor_id: number
  name: string
  status: string
  last_checked_at: string | null
  incidents: PublicStatusIncident[]
}
