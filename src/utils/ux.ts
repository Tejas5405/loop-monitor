import type { Monitor, ServiceStatus } from '../types';

export interface ClassifiedApiError {
  code: number | 'NETWORK' | 'UNKNOWN';
  title: string;
  message: string;
  retryable: boolean;
  retryAfterSec: number | null;
  shouldRedirectLogin: boolean;
  isOffline: boolean;
}

/**
 * Parse an HTTP Retry-After header value (delta-seconds or HTTP-date).
 * Returns a positive integer number of seconds or null when missing/invalid.
 */
export function parseRetryAfterSeconds(
  headerValue: string | null | undefined,
  nowMs: number = Date.now()
): number | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (!trimmed) return null;

  if (/^\d+$/.test(trimmed)) {
    const secs = Number.parseInt(trimmed, 10);
    return Number.isFinite(secs) && secs >= 0 ? secs : null;
  }

  const parsedMs = Date.parse(trimmed);
  if (Number.isFinite(parsedMs)) {
    const diffSec = Math.ceil((parsedMs - nowMs) / 1000);
    return diffSec >= 0 ? diffSec : 0;
  }

  return null;
}

export function isSafeToRetryMethod(method?: string): boolean {
  const upper = (method ?? 'GET').toUpperCase();
  return upper === 'GET' || upper === 'HEAD' || upper === 'OPTIONS';
}

interface ApiErrorLike {
  status?: number;
  message?: string;
  retryAfterSec?: number | null;
  isNetworkError?: boolean;
}

function sanitizeServerMessage(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  // Never surface raw HTML pages or multiline stack traces to end users.
  if (trimmed.startsWith('<!') || trimmed.startsWith('<html') || /\n\s*at\s+/.test(trimmed)) {
    return fallback;
  }
  return trimmed.length > 260 ? `${trimmed.slice(0, 257)}…` : trimmed;
}

/**
 * Maps HTTP/network errors into consistent, actionable, user-safe UX messages.
 */
export function classifyApiError(
  error: unknown,
  options?: { isOnline?: boolean; fallbackMessage?: string }
): ClassifiedApiError {
  const fallback = options?.fallbackMessage ?? 'Something went wrong while communicating with Loop.';
  const isOnline =
    options?.isOnline ?? (typeof navigator !== 'undefined' ? navigator.onLine !== false : true);

  const errObj = (error && typeof error === 'object' ? error : null) as ApiErrorLike | null;
  const status = typeof errObj?.status === 'number' ? errObj.status : undefined;
  const retryAfterSec =
    typeof errObj?.retryAfterSec === 'number' && Number.isFinite(errObj.retryAfterSec)
      ? errObj.retryAfterSec
      : null;
  const rawMessage = error instanceof Error ? error.message : typeof errObj?.message === 'string' ? errObj.message : undefined;
  const isNetwork =
    Boolean(errObj?.isNetworkError) ||
    status === 0 ||
    !isOnline ||
    (error instanceof TypeError && /fetch|network/i.test(error.message));

  if (isNetwork && (status === undefined || status === 0 || !isOnline)) {
    return {
      code: 'NETWORK',
      title: !isOnline ? 'You appear to be offline' : 'Connection lost',
      message: !isOnline
        ? 'No internet connection detected. Check your network and try again when reconnected.'
        : 'Could not reach the Loop API server. Verify your connection or retry in a moment.',
      retryable: true,
      retryAfterSec: null,
      shouldRedirectLogin: false,
      isOffline: !isOnline,
    };
  }

  switch (status) {
    case 400:
      return {
        code: 400,
        title: 'Invalid request',
        message: sanitizeServerMessage(rawMessage, 'Review the highlighted fields and try again.'),
        retryable: false,
        retryAfterSec: null,
        shouldRedirectLogin: false,
        isOffline: false,
      };
    case 401:
      return {
        code: 401,
        title: 'Session expired',
        message: sanitizeServerMessage(
          rawMessage,
          'Your session is no longer valid. Please sign in again to continue.'
        ),
        retryable: false,
        retryAfterSec: null,
        shouldRedirectLogin: true,
        isOffline: false,
      };
    case 403:
      return {
        code: 403,
        title: 'Permission denied',
        message: sanitizeServerMessage(
          rawMessage,
          'You do not have permission to perform this action on this resource.'
        ),
        retryable: false,
        retryAfterSec: null,
        shouldRedirectLogin: false,
        isOffline: false,
      };
    case 404:
      return {
        code: 404,
        title: 'Not found',
        message: sanitizeServerMessage(
          rawMessage,
          'The requested resource could not be found or may have been deleted.'
        ),
        retryable: false,
        retryAfterSec: null,
        shouldRedirectLogin: false,
        isOffline: false,
      };
    case 409:
      return {
        code: 409,
        title: 'Resource conflict',
        message: sanitizeServerMessage(
          rawMessage,
          'This change conflicts with existing data. Refresh and try again.'
        ),
        retryable: false,
        retryAfterSec: null,
        shouldRedirectLogin: false,
        isOffline: false,
      };
    case 429: {
      const waitNote =
        retryAfterSec !== null && retryAfterSec > 0
          ? ` Please wait ${retryAfterSec} second${retryAfterSec === 1 ? '' : 's'} before retrying.`
          : ' Please pause briefly before sending more requests.';
      const baseMsg = sanitizeServerMessage(rawMessage, 'Rate limit reached.');
      const punctuated = /[.!?]$/.test(baseMsg) ? baseMsg : `${baseMsg}.`;
      return {
        code: 429,
        title: 'Too many requests',
        message: `${punctuated}${waitNote}`,
        retryable: false,
        retryAfterSec,
        shouldRedirectLogin: false,
        isOffline: false,
      };
    }
    case 500:
      return {
        code: 500,
        title: 'Server error',
        message:
          'Something went wrong on our side while processing your request. Please try again shortly.',
        retryable: true,
        retryAfterSec: null,
        shouldRedirectLogin: false,
        isOffline: false,
      };
    case 502:
    case 503:
    case 504: {
      const waitNote =
        retryAfterSec !== null && retryAfterSec > 0
          ? ` Retry suggested in ${retryAfterSec}s.`
          : '';
      return {
        code: status,
        title: 'Service temporarily unavailable',
        message: `Loop services are temporarily unavailable (HTTP ${status}).${waitNote}`,
        retryable: true,
        retryAfterSec,
        shouldRedirectLogin: false,
        isOffline: false,
      };
    }
    default:
      return {
        code: status ?? 'UNKNOWN',
        title: 'Request failed',
        message: sanitizeServerMessage(rawMessage, fallback),
        retryable: status !== undefined ? status >= 500 : true,
        retryAfterSec,
        shouldRedirectLogin: false,
        isOffline: false,
      };
  }
}

export type HealthDisplayStatus =
  | 'operational'
  | 'degraded'
  | 'down'
  | 'paused'
  | 'pending'
  | 'unknown';

export interface MonitorHealthState {
  status: HealthDisplayStatus;
  label: string;
  tooltip: string;
  hasCoverageWarning: boolean;
  coverageNote: string | null;
}

/**
 * Produces semantic status metadata + explanatory tooltip for a monitor.
 * Never fabricates uptime figures or treats missing checks as operational.
 */
export function getMonitorHealthState(
  monitor: Pick<
    Monitor,
    | 'enabled'
    | 'currentStatus'
    | 'lastCheckedAt'
    | 'lastStatusCode'
    | 'lastError'
    | 'consecutiveFailures'
    | 'totalChecks24h'
    | 'failureThreshold'
  >
): MonitorHealthState {
  if (!monitor.enabled) {
    return {
      status: 'paused',
      label: 'Paused',
      tooltip: 'Monitoring is paused. No scheduled checks are running until resumed.',
      hasCoverageWarning: false,
      coverageNote: 'Paused — no new checks collected',
    };
  }

  const total24h = monitor.totalChecks24h ?? 0;
  const hasCoverageWarning = monitor.lastCheckedAt !== null && total24h > 0 && total24h < 3;
  const coverageNote = hasCoverageWarning
    ? `Limited 24h coverage (${total24h} check${total24h === 1 ? '' : 's'} recorded)`
    : null;

  if (monitor.lastCheckedAt === null) {
    return {
      status: 'pending',
      label: 'Pending',
      tooltip: 'No check result yet. Waiting for the first scheduled check.',
      hasCoverageWarning: true,
      coverageNote: 'No previous check',
    };
  }

  const statusValue: ServiceStatus | string = monitor.currentStatus;
  switch (statusValue) {
    case 'up':
      return {
        status: 'operational',
        label: 'Operational',
        tooltip: monitor.lastStatusCode
          ? `Last check passed (HTTP ${monitor.lastStatusCode}).${coverageNote ? ` ${coverageNote}.` : ''}`
          : `Last check succeeded.${coverageNote ? ` ${coverageNote}.` : ''}`,
        hasCoverageWarning,
        coverageNote,
      };
    case 'degraded':
      return {
        status: 'degraded',
        label: 'Degraded',
        tooltip: monitor.lastError
          ? `Last check degraded: ${monitor.lastError} (${monitor.consecutiveFailures}/${monitor.failureThreshold} failures before incident).`
          : `Elevated failure or latency detected (${monitor.consecutiveFailures}/${monitor.failureThreshold} failures before incident).`,
        hasCoverageWarning,
        coverageNote,
      };
    case 'down':
      return {
        status: 'down',
        label: 'Down',
        tooltip: monitor.lastError
          ? `Last check failed: ${monitor.lastError}`
          : `Service failed consecutive checks (${monitor.consecutiveFailures} failures).`,
        hasCoverageWarning,
        coverageNote,
      };
    case 'pending':
      return {
        status: 'pending',
        label: 'Pending',
        tooltip: 'Awaiting a conclusive monitoring check result.',
        hasCoverageWarning: true,
        coverageNote: 'Insufficient check data',
      };
    default:
      return {
        status: 'unknown',
        label: 'Unknown',
        tooltip: 'Current status could not be determined from the latest monitoring payload.',
        hasCoverageWarning: true,
        coverageNote: 'Status unavailable',
      };
  }
}

export interface OnboardingStateInput {
  monitorsCount: number;
  hasCheckResult: boolean;
  hasAnalyticsData: boolean;
  hasIncidentOrRecovery: boolean;
  smtpConfigured: boolean;
  notificationsCount: number;
  hasPublicMonitor: boolean;
  statusPageSlug: string;
}

export interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  statusText: string;
  actionLabel: string;
  actionPath: string;
}

/**
 * Computes onboarding checklist progress strictly from persisted application data.
 * Never marks a step complete from a click alone.
 */
export function computeOnboardingSteps(input: OnboardingStateInput): OnboardingStep[] {
  const statusSlugPath = input.statusPageSlug ? `/status/${input.statusPageSlug}` : '/status';
  const hasNotifications = input.smtpConfigured || input.notificationsCount > 0;

  return [
    {
      id: 'create_monitor',
      title: 'Create your first monitor',
      description: 'Add a public website or API endpoint to start scheduled HTTP checks.',
      completed: input.monitorsCount > 0,
      statusText: input.monitorsCount > 0 ? `${input.monitorsCount} configured` : 'Not started',
      actionLabel: input.monitorsCount > 0 ? 'View monitors' : 'Create monitor',
      actionPath: input.monitorsCount > 0 ? '/monitors' : '/monitors/new',
    },
    {
      id: 'first_check',
      title: 'Receive your first monitoring result',
      description: 'Wait for a scheduled check or trigger a manual check to record your first result.',
      completed: input.hasCheckResult,
      statusText: input.hasCheckResult ? 'Result recorded' : 'Waiting for check',
      actionLabel: 'Open monitors',
      actionPath: '/monitors',
    },
    {
      id: 'uptime_analytics',
      title: 'Explore uptime analytics',
      description: 'Review latency buckets and 24h, 7d, and 30d reliability windows once checks arrive.',
      completed: input.hasAnalyticsData,
      statusText: input.hasAnalyticsData ? 'Analytics active' : 'Needs check data',
      actionLabel: 'View dashboard',
      actionPath: '/dashboard',
    },
    {
      id: 'incident_review',
      title: 'Review an incident or recovery event',
      description: 'Triggered automatically when a monitor crosses its consecutive failure threshold.',
      completed: input.hasIncidentOrRecovery,
      statusText: input.hasIncidentOrRecovery ? 'Event recorded' : 'No events yet',
      actionLabel: 'View incidents',
      actionPath: '/incidents',
    },
    {
      id: 'notifications',
      title: 'Configure notifications',
      description: input.smtpConfigured
        ? 'Email alert delivery is active for your workspace.'
        : 'Send a test alert to preview notifications in your workspace history.',
      completed: hasNotifications,
      statusText: input.smtpConfigured
        ? 'Email alerts active'
        : input.notificationsCount > 0
          ? `${input.notificationsCount} logged`
          : 'Not tested yet',
      actionLabel: 'Open notifications',
      actionPath: '/notifications',
    },
    {
      id: 'public_status',
      title: 'Publish a public status page',
      description: 'Mark at least one monitor as public to expose a scrubbed availability page.',
      completed: input.hasPublicMonitor,
      statusText: input.hasPublicMonitor ? 'Published' : 'No public service',
      actionLabel: input.hasPublicMonitor ? 'View status page' : 'Configure visibility',
      actionPath: input.hasPublicMonitor ? statusSlugPath : '/monitors',
    },
  ];
}

/**
 * Deduplication helper for toast notifications so concurrent identical failures do not spam.
 */
export function buildToastDedupeKey(variant: string, title: string, description?: string): string {
  return `${variant}::${title.trim().toLowerCase()}::${(description ?? '').trim().toLowerCase()}`;
}

export function shouldSuppressToast(
  seenTimestamps: Map<string, number>,
  key: string,
  nowMs: number = Date.now(),
  cooldownMs: number = 3000
): boolean {
  const prev = seenTimestamps.get(key);
  if (prev !== undefined && nowMs - prev < cooldownMs) {
    return true;
  }
  seenTimestamps.set(key, nowMs);
  // Prune stale entries so the map stays bounded.
  if (seenTimestamps.size > 50) {
    for (const [k, ts] of seenTimestamps.entries()) {
      if (nowMs - ts >= cooldownMs) seenTimestamps.delete(k);
    }
  }
  return false;
}

export function validateMonitorFields(fields: {
  name: string;
  url: string;
  intervalSec: number;
  timeoutMs: number;
  failureThreshold: number;
  expectedMin: number;
  expectedMax: number;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (fields.name.trim().length < 2) {
    errors.name = 'Enter a monitor name of at least 2 characters.';
  } else if (fields.name.trim().length > 100) {
    errors.name = 'Monitor name must be 100 characters or fewer.';
  }

  const trimmedUrl = fields.url.trim();
  if (!trimmedUrl) {
    errors.url = 'Enter a target URL starting with http:// or https://.';
  } else if (!/^https?:\/\/.+/i.test(trimmedUrl)) {
    errors.url = 'URL must start with http:// or https://.';
  } else {
    try {
      const parsed = new URL(trimmedUrl);
      if (parsed.username || parsed.password) {
        errors.url = 'Target URL must not contain embedded credentials.';
      }
    } catch {
      errors.url = 'Enter a valid URL (for example, https://example.com/health).';
    }
  }

  if (!Number.isFinite(fields.intervalSec) || fields.intervalSec < 30 || fields.intervalSec > 3600) {
    errors.intervalSec = 'Interval must be between 30 and 3600 seconds.';
  }
  if (!Number.isFinite(fields.timeoutMs) || fields.timeoutMs < 1000 || fields.timeoutMs > 15000) {
    errors.timeoutMs = 'Timeout must be between 1000 and 15000 ms.';
  }
  if (
    !Number.isFinite(fields.failureThreshold) ||
    fields.failureThreshold < 1 ||
    fields.failureThreshold > 10
  ) {
    errors.failureThreshold = 'Threshold must be between 1 and 10 checks.';
  }
  if (!Number.isFinite(fields.expectedMin) || fields.expectedMin < 100 || fields.expectedMin > 599) {
    errors.expectedMin = 'Status code must be between 100 and 599.';
  }
  if (!Number.isFinite(fields.expectedMax) || fields.expectedMax < 100 || fields.expectedMax > 599) {
    errors.expectedMax = 'Status code must be between 100 and 599.';
  } else if (fields.expectedMin > fields.expectedMax) {
    errors.expectedMax = 'Maximum status code cannot be less than minimum.';
  }
  return errors;
}

export function validateDeploymentFields(fields: {
  appName: string;
  environment: string;
  version: string;
  commitSha: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (fields.appName.trim().length < 2) {
    errors.appName = 'Enter an application name (at least 2 characters).';
  }
  if (fields.environment.trim().length < 2) {
    errors.environment = 'Enter an environment name (for example, production).';
  }
  if (!fields.version.trim()) {
    errors.version = 'Enter a release version (for example, v1.2.0).';
  }
  if (!/^[0-9a-fA-F]{7,40}$/.test(fields.commitSha.trim())) {
    errors.commitSha = 'Commit SHA must be 7–40 hexadecimal characters.';
  }
  return errors;
}

export function validateAccountFields(fields: {
  fullName: string;
  statusPageTitle: string;
  statusPageSlug: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (fields.fullName.trim().length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  }
  if (fields.statusPageTitle.trim().length < 2) {
    errors.statusPageTitle = 'Status page title must be at least 2 characters.';
  }
  const slug = fields.statusPageSlug.trim();
  if (slug.length < 3 || slug.length > 48) {
    errors.statusPageSlug = 'Slug must be between 3 and 48 characters.';
  } else if (!/^[a-z0-9-]+$/i.test(slug)) {
    errors.statusPageSlug = 'Use only letters, numbers, and hyphens.';
  }
  return errors;
}

export function validatePasswordChangeFields(fields: {
  currentPassword: string;
  newPassword: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!fields.currentPassword) {
    errors.currentPassword = 'Enter your current password.';
  }
  if (fields.newPassword.length < 8) {
    errors.newPassword = 'New password must be at least 8 characters.';
  } else if (fields.newPassword.length > 128) {
    errors.newPassword = 'New password must be 128 characters or fewer.';
  } else if (fields.currentPassword && fields.newPassword === fields.currentPassword) {
    errors.newPassword = 'New password must be different from your current password.';
  }
  return errors;
}

export function validateAuthFields(
  mode: 'login' | 'register',
  fields: {
    fullName?: string;
    email: string;
    password: string;
    confirmPassword?: string;
    statusPageSlug?: string;
  }
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (mode === 'register' && (fields.fullName ?? '').trim().length < 2) {
    errors.fullName = 'Enter your full name (at least 2 characters).';
  }
  const email = fields.email.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid email address.';
  }
  if (!fields.password) {
    errors.password = 'Enter your password.';
  } else if (mode === 'register' && fields.password.length < 8) {
    errors.password = 'Password must be at least 8 characters long.';
  } else if (fields.password.length > 128) {
    errors.password = 'Password must be 128 characters or fewer.';
  }
  if (mode === 'register') {
    if (!fields.confirmPassword) {
      errors.confirmPassword = 'Re-enter your password to confirm.';
    } else if (fields.confirmPassword !== fields.password) {
      errors.confirmPassword = 'Passwords do not match.';
    }
    const slug = (fields.statusPageSlug ?? '').trim();
    if (slug && (slug.length < 3 || !/^[a-z0-9-]+$/i.test(slug))) {
      errors.statusPageSlug = 'Slug must be at least 3 characters using letters, numbers, or hyphens.';
    }
  }
  return errors;
}

export interface ListFilterState<S extends string, O extends string = string> {
  q: string;
  status: S;
  sort?: O;
}

/**
 * Reads list search, status, and optional sort values from a URL query string,
 * enforcing explicit allow-lists so invalid or tampered query values fall back safely.
 */
export function parseListFilterParams<S extends string, O extends string = string>(
  search: string,
  config: {
    allowedStatuses: readonly S[];
    defaultStatus: S;
    allowedSorts?: readonly O[];
    defaultSort?: O;
  }
): ListFilterState<S, O> {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const rawQ = params.get('q') ?? '';
  const q = rawQ.slice(0, 120);

  const rawStatus = params.get('status') ?? '';
  const status = (config.allowedStatuses as readonly string[]).includes(rawStatus)
    ? (rawStatus as S)
    : config.defaultStatus;

  if (config.allowedSorts && config.defaultSort !== undefined) {
    const rawSort = params.get('sort') ?? '';
    const sort = (config.allowedSorts as readonly string[]).includes(rawSort)
      ? (rawSort as O)
      : config.defaultSort;
    return { q, status, sort };
  }

  return { q, status };
}

/**
 * Serializes active list filters into a clean query string (omitting defaults).
 */
export function buildListFilterSearch<S extends string, O extends string = string>(
  state: ListFilterState<S, O>,
  defaults: { status: S; sort?: O }
): string {
  const params = new URLSearchParams();
  const trimmedQ = state.q.trim().slice(0, 120);
  if (trimmedQ) params.set('q', trimmedQ);
  if (state.status !== defaults.status) params.set('status', state.status);
  if (state.sort !== undefined && defaults.sort !== undefined && state.sort !== defaults.sort) {
    params.set('sort', state.sort);
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

