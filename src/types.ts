export interface User {
  id: string;
  email: string;
  fullName: string;
  role: 'user' | 'admin';
  statusPageSlug: string;
  statusPageTitle: string;
  monitorQuota: number;
  monitorsUsed: number;
  createdAt: number;
  webhookSecret?: string;
  hasPassword?: boolean;
  linkedProviders?: string[];
}

export interface LinkedIdentity {
  id: string;
  provider: string;
  providerEmail: string;
  createdAt: number;
  updatedAt: number;
}

export interface ConnectedAccountsResponse {
  hasPassword: boolean;
  identities: LinkedIdentity[];
}

export interface GoogleAuthConfigResponse {
  configured: boolean;
  clientId: string | null;
}

export type ServiceStatus = 'pending' | 'up' | 'degraded' | 'down';

export interface Monitor {
  id: string;
  name: string;
  url: string;
  serviceType: 'website' | 'api' | 'http' | 'https';
  httpMethod: 'GET' | 'HEAD';
  intervalSec: number;
  timeoutMs: number;
  expectedStatusMin: number;
  expectedStatusMax: number;
  failureThreshold: number;
  enabled: boolean;
  isPublic: boolean;
  currentStatus: ServiceStatus;
  consecutiveFailures: number;
  lastCheckedAt: number | null;
  lastLatencyMs: number | null;
  lastStatusCode: number | null;
  lastError: string | null;
  nextCheckAt: number;
  createdAt: number;
  updatedAt: number;
  uptime24hPct?: number | null;
  avgLatency24hMs?: number | null;
  totalChecks24h?: number;
}

export interface UptimeWindowStats {
  windowHours: number;
  uptimePct: number | null;
  totalChecks: number;
  successfulChecks: number;
  failedChecks: number;
  avgLatencyMs: number | null;
  minLatencyMs: number | null;
  maxLatencyMs: number | null;
  p95LatencyMs: number | null;
}

export interface AvailabilityBucket {
  startMs: number;
  endMs: number;
  status: 'up' | 'degraded' | 'down' | 'no_data';
  totalChecks: number;
  successfulChecks: number;
  uptimePct: number | null;
  avgLatencyMs: number | null;
}

export interface CheckResult {
  id: string;
  checkedAt: number;
  ok: boolean;
  statusCode: number | null;
  latencyMs: number;
  errorType: string | null;
  errorMessage: string | null;
  resolvedIp: string | null;
  redirectCount: number;
  securityBlocked: boolean;
}

export interface Incident {
  id: string;
  monitor_id: string;
  monitor_name?: string;
  monitor_url?: string;
  user_id: string;
  status: 'active' | 'acknowledged' | 'resolved';
  title: string;
  summary: string;
  trigger_failures: number;
  started_at: number;
  acknowledged_at: number | null;
  resolved_at: number | null;
  resolution_duration_sec: number | null;
  resolution_note: string | null;
}

export interface Deployment {
  id: string;
  user_id: string;
  monitor_id: string | null;
  monitor_name?: string | null;
  app_name: string;
  environment: string;
  version: string;
  commit_sha: string;
  result: 'success' | 'failed' | 'in_progress' | 'rolled_back';
  source: 'manual' | 'github_webhook';
  deployed_at: number;
  notes: string | null;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  monitor_id: string | null;
  monitor_name?: string | null;
  incident_id: string | null;
  event_type: 'service_down' | 'service_recovered' | 'test_alert';
  recipient_email: string;
  subject: string;
  body: string;
  delivery_status: 'sent' | 'logged_dev' | 'failed';
  attempts: number;
  error_message: string | null;
  created_at: number;
  last_attempt_at: number;
}

export interface DashboardPayload {
  monitorsCount: number;
  monitorsQuota: number;
  statusBreakdown: {
    up: number;
    degraded: number;
    down: number;
    pending: number;
    paused: number;
  };
  stats24h: UptimeWindowStats;
  stats7d: UptimeWindowStats;
  stats30d: UptimeWindowStats;
  latencyBuckets: AvailabilityBucket[];
  monitors: Monitor[];
  activeIncidentsCount: number;
  recentIncidents: Incident[];
  recentDeployments: Deployment[];
  worker: {
    mode: 'embedded' | 'external';
    running: boolean | null;
    queueProvider: string;
    lastRunAt: number | null;
    lastCycleMs: number;
  };
  smtpConfigured: boolean;
}

export interface PublicStatusPayload {
  slug: string;
  title: string;
  overallStatus: 'operational' | 'degraded' | 'major_outage' | 'pending' | 'no_services';
  updatedAt: number;
  services: Array<{
    id: string;
    name: string;
    serviceType: string;
    status: ServiceStatus;
    lastCheckedAt: number | null;
    avgLatency24hMs: number | null;
    uptime24hPct: number | null;
    uptime7dPct: number | null;
    uptime30dPct: number | null;
    availabilityBuckets: AvailabilityBucket[];
  }>;
  activeIncidents: Array<{
    id: string;
    service_name: string;
    status: string;
    title: string;
    started_at: number;
  }>;
  incidentHistory: Array<{
    id: string;
    service_name: string;
    status: string;
    title: string;
    started_at: number;
    resolved_at: number | null;
    resolution_duration_sec: number | null;
  }>;
}
