/**
 * Loop API client.
 *
 * The canonical frontend keeps all backend access behind this module. During
 * Stage 5 the donor UI continues to use its existing call sites while this
 * adapter translates them to the FastAPI `/api/v1` contract.
 */
import { parseRetryAfterSeconds } from './utils/ux';

function resolveApiBase(): string {
  const env = (import.meta as any)?.env;
  const raw = (env?.VITE_API_URL as string | undefined)?.trim() || '';
  if (!raw) return '';
  let end = raw.length;
  while (end > 0 && raw.codePointAt(end - 1) === 47) {
    end -= 1;
  }
  return raw.slice(0, end);
}

const API_BASE = resolveApiBase();

function toAbsoluteUrl(path: string): string {
  if (!API_BASE) return path;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${normalized}`;
}

let accessToken: string | null = sessionStorage.getItem('loop_access_token');
let onUnauthorizedHandler: ((reason?: string) => void) | null = null;
let unauthorizedDispatched = false;

export function setAccessToken(token: string | null): void {
  accessToken = token;
  if (token) {
    sessionStorage.setItem('loop_access_token', token);
    unauthorizedDispatched = false;
  } else {
    sessionStorage.removeItem('loop_access_token');
  }
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setOnUnauthorized(handler: (reason?: string) => void): void {
  onUnauthorizedHandler = handler;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly retryAfterSec: number | null;
  public readonly isNetworkError: boolean;

  constructor(
    message: string,
    status: number,
    options?: { retryAfterSec?: number | null; isNetworkError?: boolean }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryAfterSec = options?.retryAfterSec ?? null;
    this.isNetworkError = Boolean(options?.isNetworkError);
  }
}

function sanitizeResponseMessage(data: unknown, status: number): string {
  if (typeof data === 'object' && data !== null && 'detail' in data) {
    const detail = (data as { detail: unknown }).detail;
    if (Array.isArray(detail)) {
      const messages = detail
        .map((item) => (typeof item === 'object' && item !== null && 'msg' in item ? String((item as { msg: unknown }).msg) : ''))
        .filter(Boolean);
      if (messages.length > 0) return messages.join(' ');
    }
    const raw = String(detail ?? '').trim();
    if (raw && !raw.startsWith('<!') && !/\n\s*at\s+/.test(raw)) {
      return raw;
    }
  }
  if (typeof data === 'object' && data !== null && 'error' in data) {
    const raw = String((data as { error: unknown }).error ?? '').trim();
    if (raw && !raw.startsWith('<!') && !/\n\s*at\s+/.test(raw)) {
      return raw;
    }
  }
  if (status === 429) return 'Rate limit exceeded.';
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return 'You do not have permission to perform this action.';
  if (status === 404) return 'The requested resource was not found.';
  if (status === 409) return 'This request conflicts with existing data.';
  if (status === 422) return 'The submitted data is invalid.';
  if (status >= 500) return 'The server encountered an error while processing your request.';
  return `Request failed (${status})`;
}

function toMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

function unavailable(feature: string): ApiError {
  return new ApiError(`${feature} is not available until the FastAPI implementation is integrated in Stage 6.`, 501);
}

function mapMonitor(raw: any): any {
  return {
    id: String(raw.id),
    name: raw.name,
    url: raw.url,
    serviceType: raw.monitor_type ?? 'website',
    httpMethod: String(raw.http_method ?? 'GET').toUpperCase() === 'HEAD' ? 'HEAD' : 'GET',
    intervalSec: Number(raw.interval_seconds ?? 60),
    timeoutMs: Number(raw.timeout_seconds ?? 10) * 1000,
    expectedStatusMin: Number(raw.expected_status_code ?? 200),
    expectedStatusMax: Number(raw.expected_status_code ?? 200),
    failureThreshold: Number(raw.failure_threshold ?? 3),
    enabled: Boolean(raw.enabled),
    isPublic: Boolean(raw.is_public),
    currentStatus: raw.current_status === 'up' ? 'up' : raw.current_status === 'down' ? 'down' : raw.current_status === 'degraded' ? 'degraded' : 'pending',
    consecutiveFailures: Number(raw.consecutive_failures ?? 0),
    lastCheckedAt: toMs(raw.last_checked_at),
    lastLatencyMs: null,
    lastStatusCode: null,
    lastError: null,
    nextCheckAt: toMs(raw.next_check_at) ?? Date.now(),
    createdAt: toMs(raw.created_at) ?? Date.now(),
    updatedAt: toMs(raw.updated_at) ?? Date.now(),
  };
}

function mapIncident(raw: any): any {
  return {
    id: String(raw.id),
    monitor_id: String(raw.monitor_id),
    monitor_name: undefined,
    monitor_url: undefined,
    user_id: '',
    status: raw.state === 'resolved' ? 'resolved' : raw.state === 'resolving' ? 'acknowledged' : 'active',
    title: raw.title,
    summary: raw.description || raw.title,
    trigger_failures: Number(raw.failure_count ?? 0),
    started_at: toMs(raw.started_at) ?? Date.now(),
    acknowledged_at: toMs(raw.acknowledged_at),
    resolved_at: toMs(raw.resolved_at),
    resolution_duration_sec: raw.resolution_duration_seconds ?? null,
    resolution_note: raw.resolution_note ?? null,
  };
}

function mapDeployment(raw: any): any {
  return {
    id: String(raw.id),
    user_id: '',
    monitor_id: raw.monitor_id === null || raw.monitor_id === undefined ? null : String(raw.monitor_id),
    monitor_name: null,
    app_name: raw.application_name,
    environment: raw.environment,
    version: raw.version,
    commit_sha: raw.commit_sha,
    result: raw.result === 'failure' ? 'failed' : raw.result,
    source: 'manual',
    deployed_at: toMs(raw.deployed_at) ?? Date.now(),
    notes: null,
  };
}

function mapCheck(raw: any): any {
  return {
    id: String(raw.id),
    checkedAt: toMs(raw.checked_at) ?? Date.now(),
    ok: Boolean(raw.success),
    statusCode: raw.status_code ?? null,
    latencyMs: Number(raw.latency_ms ?? 0),
    errorType: null,
    errorMessage: raw.error_message ?? null,
    resolvedIp: null,
    redirectCount: 0,
    securityBlocked: false,
  };
}

function mapUser(raw: any): any {
  return {
    id: String(raw.id),
    email: raw.email,
    fullName: raw.full_name || raw.email,
    role: raw.role ?? 'user',
    statusPageSlug: '',
    statusPageTitle: '',
    monitorQuota: 0,
    monitorsUsed: 0,
    createdAt: toMs(raw.created_at) ?? Date.now(),
    hasPassword: true,
    linkedProviders: [],
  };
}

function mapPublicStatus(raw: any): any {
  const services = (raw.services || []).map((service: any) => ({
    id: String(service.id),
    name: service.name,
    serviceType: service.service_type,
    status: service.status,
    lastCheckedAt: toMs(service.last_checked_at),
    avgLatency24hMs: service.avg_latency_24h_ms ?? null,
    uptime24hPct: service.uptime_24h_pct ?? null,
    uptime7dPct: service.uptime_7d_pct ?? null,
    uptime30dPct: service.uptime_30d_pct ?? null,
    availabilityBuckets: (service.availability_buckets || []).map((bucket: any) => ({
      period: bucket.period,
      checks: bucket.checks,
      successful: bucket.successful,
      uptimePercentage: bucket.uptime_percentage,
    })),
  }));
  const serviceName = (monitorId: number | string) =>
    services.find((service: any) => String(service.id) === String(monitorId))?.name ?? '';

  return {
    slug: String(raw.slug),
    title: raw.title,
    overallStatus: raw.overall_status,
    updatedAt: toMs(raw.updated_at) ?? Date.now(),
    services,
    activeIncidents: (raw.active_incidents || []).map((incident: any) => ({
      id: String(incident.id),
      service_name: serviceName(incident.monitor_id),
      status: incident.state,
      title: incident.title,
      started_at: toMs(incident.started_at) ?? Date.now(),
    })),
    incidentHistory: (raw.incident_history || []).map((incident: any) => ({
      id: String(incident.id),
      service_name: serviceName(incident.monitor_id),
      status: incident.state,
      title: incident.title,
      started_at: toMs(incident.started_at) ?? Date.now(),
      resolved_at: toMs(incident.resolved_at),
      resolution_duration_sec: incident.resolution_duration_seconds ?? null,
    })),
  };
}

export function normalizePath(path: string): string {
  if (path.startsWith('/api/auth/google') || path === '/api/webhooks/github/sign-preview') {
    return path;
  }

  const monitorMatch = path.match(/^\/api\/monitors\/([^/]+)(?:\/(check|checks))?$/);
  if (monitorMatch) {
    const id = monitorMatch[1];
    const suffix = monitorMatch[2];
    if (suffix === 'check') return `/api/v1/checks/${encodeURIComponent(id)}/run`;
    if (suffix === 'checks') return `/api/v1/checks/${encodeURIComponent(id)}/results`;
    return `/api/v1/monitors/${encodeURIComponent(id)}`;
  }

  const analyticsMatch = path.match(/^\/api\/analytics\/monitors\/([^/]+)\/uptime$/);
  if (analyticsMatch) return `/api/v1/analytics/${encodeURIComponent(analyticsMatch[1])}/uptime`;

  return path.replace(/^\/api\//, '/api/v1/');
}

function normalizeRequestBody(path: string, method: string, body: any): any {
  const upper = method.toUpperCase();
  if (path === '/api/monitors' && upper === 'POST') {
    return {
      name: body.name,
      url: body.url,
      monitor_type: body.serviceType ?? body.monitor_type ?? 'website',
      interval_seconds: body.intervalSec ?? body.interval_seconds ?? 60,
      http_method: body.httpMethod ?? body.http_method ?? 'GET',
      timeout_seconds: Math.max(1, Math.round((body.timeoutMs ?? 10000) / 1000)),
      expected_status_code: body.expectedStatusMin ?? body.expected_status_code ?? 200,
      enabled: body.enabled ?? true,
      is_public: Boolean(body.isPublic ?? body.is_public ?? false),
      failure_threshold: body.failureThreshold ?? body.failure_threshold ?? 3,
    };
  }
  const monitorMatch = path.match(/^\/api\/monitors\/([^/]+)$/);
  if (monitorMatch && upper === 'PATCH') {
    const out: any = {};
    if (body.name !== undefined) out.name = body.name;
    if (body.url !== undefined) out.url = body.url;
    if (body.serviceType !== undefined || body.monitor_type !== undefined) out.monitor_type = body.serviceType ?? body.monitor_type;
    if (body.intervalSec !== undefined || body.interval_seconds !== undefined) out.interval_seconds = body.intervalSec ?? body.interval_seconds;
    if (body.httpMethod !== undefined || body.http_method !== undefined) out.http_method = body.httpMethod ?? body.http_method;
    if (body.timeoutMs !== undefined || body.timeout_seconds !== undefined) out.timeout_seconds = Math.max(1, Math.round((body.timeoutMs ?? body.timeout_seconds * 1000) / 1000));
    if (body.expectedStatusMin !== undefined || body.expected_status_code !== undefined) out.expected_status_code = body.expectedStatusMin ?? body.expected_status_code;
    if (body.enabled !== undefined) out.enabled = body.enabled;
    if (body.failureThreshold !== undefined || body.failure_threshold !== undefined) out.failure_threshold = body.failureThreshold ?? body.failure_threshold;
    if (body.isPublic !== undefined || body.is_public !== undefined) out.is_public = Boolean(body.isPublic ?? body.is_public);
    return out;
  }
  if (path === '/api/incidents' && false) return body;
  const incidentMatch = path.match(/^\/api\/incidents\/([^/]+)$/);
  if (incidentMatch && upper === 'PATCH') {
    const state = body?.action === 'acknowledge' ? 'resolving' : body?.action === 'resolve' || body?.action === 'dismiss' ? 'resolved' : body?.state;
    const out: any = { state };
    if (body?.note !== undefined) out.note = body.note;
    return out;
  }
  if (path === '/api/deployments' && upper === 'POST') {
    return {
      application_name: body.appName ?? body.application_name,
      environment: body.environment ?? 'production',
      version: body.version,
      commit_sha: body.commitSha ?? body.commit_sha,
      result: body.result === 'failed' ? 'failure' : body.result ?? 'pending',
      monitor_id: body.monitorId ?? body.monitor_id ?? null,
    };
  }
  return body;
}

function mapNotification(raw: any): any {
  return {
    id: String(raw.id),
    user_id: '',
    monitor_id: raw.monitor_id === null || raw.monitor_id === undefined ? null : String(raw.monitor_id),
    monitor_name: null,
    incident_id: raw.incident_id === null || raw.incident_id === undefined ? null : String(raw.incident_id),
    event_type: 'test_alert',
    recipient_email: raw.recipient,
    subject: raw.subject,
    body: raw.subject,
    delivery_status: raw.status === 'sent' ? 'sent' : raw.status === 'failed' ? 'failed' : 'logged_dev',
    attempts: Number(raw.attempts ?? 0),
    error_message: raw.error_message ?? null,
    created_at: toMs(raw.created_at),
    last_attempt_at: toMs(raw.last_attempt_at),
  };
}

function mapAccount(raw: any): any {
  return {
    id: String(raw.id),
    email: raw.email,
    fullName: raw.full_name || raw.email,
    role: raw.role ?? 'user',
    statusPageSlug: raw.status_page_slug ?? null,
    statusPageTitle: raw.status_page_title ?? null,
    statusPageEnabled: Boolean(raw.status_page_enabled),
    hasWebhookSecret: Boolean(raw.has_webhook_secret),
    createdAt: toMs(raw.created_at),
  };
}

function normalizeResponse(path: string, method: string, data: any): any {
  const upper = method.toUpperCase();
  if (path === '/api/auth/register') return data; // handled specially
  if (path === '/api/auth/login') return data; // handled specially
  if (path === '/api/auth/me') return { user: mapUser(data) };
  if (path === '/api/auth/logout') return {};
  if (path === '/api/monitors' && upper === 'GET') return { monitors: (data.items || []).map(mapMonitor), total: data.total };
  if (path === '/api/monitors' && upper === 'POST') return { monitor: mapMonitor(data) };
  const monitorMatch = path.match(/^\/api\/monitors\/([^/]+)$/);
  if (monitorMatch && (upper === 'GET' || upper === 'PATCH')) return mapMonitor(data);
  if (monitorMatch && upper === 'DELETE') return {};
  const checkRunMatch = path.match(/^\/api\/checks\/([^/]+)\/run$/);
  if (checkRunMatch && upper === 'POST') return { status: data.status ?? 'scheduled', monitor_id: String(data.monitor_id), scheduled_at: data.scheduled_at };
  const checksMatch = path.match(/^\/api\/checks\/([^/]+)\/results$/);
  if (checksMatch && upper === 'GET') return { checks: (data.items || []).map(mapCheck), total: data.total };
  if (path === '/api/incidents' && upper === 'GET') return { incidents: (data.items || []).map(mapIncident), total: data.total };
  const incidentMatch = path.match(/^\/api\/incidents\/([^/]+)$/);
  if (incidentMatch && upper === 'GET') return mapIncident(data);
  const incidentPatchMatch = path.match(/^\/api\/incidents\/([^/]+)$/);
  if (incidentPatchMatch && upper === 'PATCH') return mapIncident(data);
  if (path === '/api/deployments' && upper === 'GET') return { deployments: (data.items || []).map(mapDeployment), total: data.total };
  if (path === '/api/deployments' && upper === 'POST') return mapDeployment(data);
  const analyticsMatch = path.match(/^\/api\/analytics\/monitors\/([^/]+)\/uptime$/);
  if (analyticsMatch && upper === 'GET') return data;
  if (path === '/api/dashboard' && upper === 'GET') {
    const worker = data.worker || {};
    return {
      monitorsCount: data.monitors?.total ?? 0,
      monitorsQuota: typeof worker.monitor_quota === 'number' ? worker.monitor_quota : 0,
      statusBreakdown: {
        up: data.monitors?.up ?? 0,
        degraded: data.monitors?.degraded ?? 0,
        down: data.monitors?.down ?? 0,
        pending: data.monitors?.pending ?? 0,
        paused: 0,
      },
      stats24h: {
        windowHours: 24,
        uptimePct: data.stats?.uptime_24h ?? null,
        totalChecks: data.stats?.total_checks_24h ?? 0,
        successfulChecks: data.stats?.successful_checks_24h ?? 0,
        failedChecks: data.stats?.failed_checks_24h ?? 0,
        avgLatencyMs: data.stats?.avg_latency_ms ?? null,
        minLatencyMs: data.stats?.min_latency_ms ?? null,
        maxLatencyMs: data.stats?.max_latency_ms ?? null,
        p95LatencyMs: data.stats?.p95_latency_ms ?? null,
      },
      stats7d: {
        windowHours: 168,
        uptimePct: data.stats?.uptime_7d ?? null,
        totalChecks: 0,
        successfulChecks: 0,
        failedChecks: 0,
        avgLatencyMs: null,
        minLatencyMs: null,
        maxLatencyMs: null,
        p95LatencyMs: null,
      },
      stats30d: {
        windowHours: 720,
        uptimePct: data.stats?.uptime_30d ?? null,
        totalChecks: 0,
        successfulChecks: 0,
        failedChecks: 0,
        avgLatencyMs: null,
        minLatencyMs: null,
        maxLatencyMs: null,
        p95LatencyMs: null,
      },
      latencyBuckets: data.availability_buckets || [],
      monitors: (data.monitors?.items || []).map(mapMonitor),
      activeIncidentsCount: (data.recent_incidents || []).filter((i: any) => i.state !== 'resolved').length,
      recentIncidents: (data.recent_incidents || []).map(mapIncident),
      recentDeployments: (data.recent_deployments || []).map(mapDeployment),
      worker: {
        mode: 'external',
        running: Boolean(worker.running),
        queueProvider: 'worker_leases',
        lastRunAt: worker.last_seen_at ? toMs(String(worker.last_seen_at)) : null,
        lastCycleMs: 0,
      },
      smtpConfigured: Boolean(data.smtp_configured),
    };
  }

  if (path === '/api/notifications/test' && upper === 'POST') {
    return { notification: mapNotification(data.notification) };
  }
  if (path === '/api/notifications' && upper === 'GET') {
    return {
      notifications: (data.items || []).map((n: any) => ({
        ...mapNotification(n),
        event_type: n.channel === 'email' ? 'test_alert' : 'service_down',
        recipient_email: n.recipient,
        delivery_status: n.status === 'sent' ? 'sent' : n.status === 'failed' ? 'failed' : 'logged_dev',
        created_at: toMs(n.created_at),
        last_attempt_at: toMs(n.last_attempt_at),
      })),
      total: data.total,
      smtpConfigured: Boolean(data.smtp_configured),
    };
  }

  const accountMatch = path.match(/^\/api\/account$/);
  if (accountMatch && (upper === 'GET' || upper === 'PATCH')) {
    return { user: mapAccount(data) };
  }
  if (path === '/api/account/password' && upper === 'POST') {
    return {};
  }
  if (path === '/api/account/rotate-webhook-secret' && upper === 'POST') {
    return { webhook_secret: data.webhook_secret };
  }
  if (path === '/api/account/identities' && upper === 'GET') {
    return { has_password: true, identities: [] };
  }

  if (path === '/api/monitors/validate-url' && upper === 'POST') {
    return { valid: Boolean(data.valid), reason: data.reason ?? null, normalizedUrl: data.normalized_url ?? null };
  }
  if (path === '/api/monitors/starter' && upper === 'POST') {
    return { created: Number(data.created ?? 0), monitorIds: (data.monitor_ids || []).map(String) };
  }

  if (path === '/api/status' && upper === 'GET') {
    return {
      pages: (data.items || []).map((entry: any) => ({
        slug: entry.slug,
        title: entry.title,
        public_services_count: entry.monitor_count,
      })),
    };
  }

  const statusMatch = path.match(/^\/api\/status\/(.+)$/);
  if (statusMatch && upper === 'GET') return mapPublicStatus(data);
  return data;
}

function isUnsupported(path: string): string | null {
  if (path.startsWith('/api/auth/google')) return 'Google authentication API';
  if (path === '/api/webhooks/github/sign-preview') return 'Webhook preview API';
  if (path === '/api/account/identities/google') return 'Google identity linking API';
  return null;
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const unsupported = isUnsupported(path);
  if (unsupported) {
    throw new ApiError(`${unsupported} is not available until the FastAPI implementation is integrated in Stage 6.`, 501);
  }

  const method = (options.method || 'GET').toUpperCase();
  const fastPath = normalizePath(path);

  // Auth registration is a two-step FastAPI flow: create account, login, then load user.
  if (path === '/api/auth/register' && method === 'POST') {
    const body = options.body ? JSON.parse(String(options.body)) : {};
    const registerResponse = await fetch(toAbsoluteUrl(normalizePath('/api/auth/register')), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: body.email, password: body.password }),
    });
    const registerData = await registerResponse.json().catch(() => null);
    if (!registerResponse.ok) {
      throw new ApiError(sanitizeResponseMessage(registerData, registerResponse.status), registerResponse.status, {
        retryAfterSec: parseRetryAfterSeconds(registerResponse.headers.get('retry-after')),
      });
    }
    const loginResponse = await fetch(toAbsoluteUrl(normalizePath('/api/auth/login')), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: body.email, password: body.password }),
    });
    const loginData = await loginResponse.json().catch(() => null);
    if (!loginResponse.ok) {
      throw new ApiError(sanitizeResponseMessage(loginData, loginResponse.status), loginResponse.status, {
        retryAfterSec: parseRetryAfterSeconds(loginResponse.headers.get('retry-after')),
      });
    }
    const meResponse = await fetch(toAbsoluteUrl(normalizePath('/api/auth/me')), {
      headers: { Authorization: `Bearer ${loginData.access_token}` },
    });
    const meData = await meResponse.json().catch(() => null);
    if (!meResponse.ok) {
      throw new ApiError(sanitizeResponseMessage(meData, meResponse.status), meResponse.status);
    }
    setAccessToken(loginData.access_token);
    return { token: loginData.access_token, user: mapUser(meData) } as T;
  }

  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  const normalizedBody = options.body ? normalizeRequestBody(path, method, JSON.parse(String(options.body))) : undefined;

  let res: Response;
  try {
    res = await fetch(toAbsoluteUrl(fastPath), {
      ...options,
      method,
      headers,
      body: normalizedBody === undefined ? undefined : JSON.stringify(normalizedBody),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    throw new ApiError(
      isOffline ? 'You appear to be offline. Check your connection and try again.' : 'Unable to reach Loop right now. Please check your connection.',
      0,
      { isNetworkError: true }
    );
  }

  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  let data: unknown = null;
  try {
    data = isJson ? await res.json() : await res.text();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const retryAfterSec = parseRetryAfterSeconds(res.headers.get('retry-after'));
    const msg = sanitizeResponseMessage(data, res.status);

    if (res.status === 401 && accessToken && !path.startsWith('/api/auth/') && !unauthorizedDispatched) {
      unauthorizedDispatched = true;
      accessToken = null;
      sessionStorage.removeItem('loop_access_token');
      onUnauthorizedHandler?.(msg);
    }

    throw new ApiError(msg, res.status, { retryAfterSec });
  }

  if (path === '/api/auth/login') {
    const loginData = data as { access_token: string; token_type: string };
    const meResponse = await fetch(toAbsoluteUrl(normalizePath('/api/auth/me')), {
      headers: { Authorization: `Bearer ${loginData.access_token}` },
    });
    const meData = await meResponse.json().catch(() => null);
    if (!meResponse.ok) {
      throw new ApiError(sanitizeResponseMessage(meData, meResponse.status), meResponse.status);
    }
    setAccessToken(loginData.access_token);
    return { token: loginData.access_token, user: mapUser(meData) } as T;
  }

  if (path === '/api/auth/logout') {
    setAccessToken(null);
    return {} as T;
  }

  const normalized = normalizeResponse(path, method, data);
  return normalized as T;
}
