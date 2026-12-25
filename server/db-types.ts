/**
 * Loop – Shared Database Types, Row Normalizers, and Parameter Conversion Helpers.
 *
 * Ensures PostgreSQL (BOOLEAN, BIGINT as string, UUID) and SQLite (INTEGER 0/1,
 * INTEGER timestamps, TEXT UUIDs) expose identical TypeScript shapes to the API.
 */

export type DbDialect = 'postgres' | 'sqlite';

export interface UserRow {
  id: string;
  email: string;
  full_name: string;
  password_hash: string | null;
  role: 'user' | 'admin';
  status_page_slug: string;
  status_page_title: string;
  webhook_secret: string;
  monitor_quota: number;
  created_at: number;
}

export interface UserIdentityRow {
  id: string;
  user_id: string;
  provider: string;
  provider_subject: string;
  provider_email: string;
  created_at: number;
  updated_at: number;
}

export interface MonitorRow {
  id: string;
  user_id: string;
  name: string;
  url: string;
  service_type: 'website' | 'api' | 'http' | 'https';
  http_method: 'GET' | 'HEAD';
  interval_sec: number;
  timeout_ms: number;
  expected_status_min: number;
  expected_status_max: number;
  failure_threshold: number;
  enabled: boolean;
  is_public: boolean;
  current_status: 'pending' | 'up' | 'degraded' | 'down';
  consecutive_failures: number;
  last_checked_at: number | null;
  last_latency_ms: number | null;
  last_status_code: number | null;
  last_error: string | null;
  next_check_at: number;
  lease_owner: string | null;
  lease_until: number | null;
  created_at: number;
  updated_at: number;
}

export interface CheckResultRow {
  id: string;
  monitor_id: string;
  checked_at: number;
  ok: boolean;
  status_code: number | null;
  latency_ms: number;
  error_type: string | null;
  error_message: string | null;
  resolved_ip: string | null;
  redirect_count: number;
  security_blocked: boolean;
}

export interface IncidentRow {
  id: string;
  monitor_id: string;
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

export interface NotificationRow {
  id: string;
  user_id: string;
  monitor_id: string | null;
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

export interface DeploymentRow {
  id: string;
  user_id: string;
  monitor_id: string | null;
  app_name: string;
  environment: string;
  version: string;
  commit_sha: string;
  result: 'success' | 'failed' | 'in_progress' | 'rolled_back';
  source: 'manual' | 'github_webhook';
  deployed_at: number;
  notes: string | null;
}

export interface DbExecutor {
  readonly dialect: DbDialect;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  execute(sql: string, params?: unknown[]): Promise<{ rowCount: number }>;
  bool(value: boolean): boolean | number;
}

export interface DbAdapter extends DbExecutor {
  withTransaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T>;
  claimDueMonitors(
    workerId: string,
    limit: number,
    leaseDurationMs?: number,
    nowMs?: number
  ): Promise<MonitorRow[]>;
  ping(): Promise<void>;
  close(): Promise<void>;
}

/**
 * Safely converts positional `?` placeholders to PostgreSQL `$1, $2, ...`
 * while ignoring `?` characters inside single-quoted string literals or SQL comments.
 */
export function convertPlaceholdersToPg(sql: string): string {
  let out = '';
  let paramIdx = 0;
  let inSingleQuote = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      out += ch;
      if (ch === '\n') inLineComment = false;
      continue;
    }

    if (inBlockComment) {
      out += ch;
      if (ch === '*' && next === '/') {
        out += '/';
        i += 1;
        inBlockComment = false;
      }
      continue;
    }

    if (inSingleQuote) {
      out += ch;
      if (ch === "'" && next === "'") {
        out += "'";
        i += 1;
      } else if (ch === "'") {
        inSingleQuote = false;
      }
      continue;
    }

    if (ch === '-' && next === '-') {
      out += '--';
      i += 1;
      inLineComment = true;
      continue;
    }

    if (ch === '/' && next === '*') {
      out += '/*';
      i += 1;
      inBlockComment = true;
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
      out += ch;
      continue;
    }

    if (ch === '?') {
      paramIdx += 1;
      out += `$${paramIdx}`;
      continue;
    }

    out += ch;
  }

  return out;
}

export function toNumber(value: unknown): number {
  return Number(value ?? 0);
}

export function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function toBoolean(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || value === 'true' || value === 't';
}

export function toUserRow(raw: Record<string, unknown>): UserRow {
  return {
    id: String(raw.id),
    email: String(raw.email),
    full_name: String(raw.full_name),
    password_hash:
      raw.password_hash === null || raw.password_hash === undefined
        ? null
        : String(raw.password_hash),
    role: raw.role === 'admin' ? 'admin' : 'user',
    status_page_slug: String(raw.status_page_slug),
    status_page_title: String(raw.status_page_title),
    webhook_secret: String(raw.webhook_secret),
    monitor_quota: toNumber(raw.monitor_quota),
    created_at: toNumber(raw.created_at),
  };
}

export function toUserIdentityRow(raw: Record<string, unknown>): UserIdentityRow {
  return {
    id: String(raw.id),
    user_id: String(raw.user_id),
    provider: String(raw.provider),
    provider_subject: String(raw.provider_subject),
    provider_email: String(raw.provider_email),
    created_at: toNumber(raw.created_at),
    updated_at: toNumber(raw.updated_at),
  };
}

export function toMonitorRow(raw: Record<string, unknown>): MonitorRow {
  return {
    id: String(raw.id),
    user_id: String(raw.user_id),
    name: String(raw.name),
    url: String(raw.url),
    service_type: raw.service_type as MonitorRow['service_type'],
    http_method: raw.http_method as MonitorRow['http_method'],
    interval_sec: toNumber(raw.interval_sec),
    timeout_ms: toNumber(raw.timeout_ms),
    expected_status_min: toNumber(raw.expected_status_min),
    expected_status_max: toNumber(raw.expected_status_max),
    failure_threshold: toNumber(raw.failure_threshold),
    enabled: toBoolean(raw.enabled),
    is_public: toBoolean(raw.is_public),
    current_status: raw.current_status as MonitorRow['current_status'],
    consecutive_failures: toNumber(raw.consecutive_failures),
    last_checked_at: toNullableNumber(raw.last_checked_at),
    last_latency_ms: toNullableNumber(raw.last_latency_ms),
    last_status_code: toNullableNumber(raw.last_status_code),
    last_error: raw.last_error === null || raw.last_error === undefined ? null : String(raw.last_error),
    next_check_at: toNumber(raw.next_check_at),
    lease_owner: raw.lease_owner === null || raw.lease_owner === undefined ? null : String(raw.lease_owner),
    lease_until: toNullableNumber(raw.lease_until),
    created_at: toNumber(raw.created_at),
    updated_at: toNumber(raw.updated_at),
  };
}

export function toCheckResultRow(raw: Record<string, unknown>): CheckResultRow {
  return {
    id: String(raw.id),
    monitor_id: String(raw.monitor_id),
    checked_at: toNumber(raw.checked_at),
    ok: toBoolean(raw.ok),
    status_code: toNullableNumber(raw.status_code),
    latency_ms: toNumber(raw.latency_ms),
    error_type: raw.error_type === null || raw.error_type === undefined ? null : String(raw.error_type),
    error_message: raw.error_message === null || raw.error_message === undefined ? null : String(raw.error_message),
    resolved_ip: raw.resolved_ip === null || raw.resolved_ip === undefined ? null : String(raw.resolved_ip),
    redirect_count: toNumber(raw.redirect_count),
    security_blocked: toBoolean(raw.security_blocked),
  };
}

export function toIncidentRow(raw: Record<string, unknown>): IncidentRow {
  return {
    id: String(raw.id),
    monitor_id: String(raw.monitor_id),
    user_id: String(raw.user_id),
    status: raw.status as IncidentRow['status'],
    title: String(raw.title),
    summary: String(raw.summary),
    trigger_failures: toNumber(raw.trigger_failures),
    started_at: toNumber(raw.started_at),
    acknowledged_at: toNullableNumber(raw.acknowledged_at),
    resolved_at: toNullableNumber(raw.resolved_at),
    resolution_duration_sec: toNullableNumber(raw.resolution_duration_sec),
    resolution_note:
      raw.resolution_note === null || raw.resolution_note === undefined ? null : String(raw.resolution_note),
  };
}

export function toNotificationRow(raw: Record<string, unknown>): NotificationRow {
  return {
    id: String(raw.id),
    user_id: String(raw.user_id),
    monitor_id: raw.monitor_id === null || raw.monitor_id === undefined ? null : String(raw.monitor_id),
    incident_id: raw.incident_id === null || raw.incident_id === undefined ? null : String(raw.incident_id),
    event_type: raw.event_type as NotificationRow['event_type'],
    recipient_email: String(raw.recipient_email),
    subject: String(raw.subject),
    body: String(raw.body),
    delivery_status: raw.delivery_status as NotificationRow['delivery_status'],
    attempts: toNumber(raw.attempts),
    error_message: raw.error_message === null || raw.error_message === undefined ? null : String(raw.error_message),
    created_at: toNumber(raw.created_at),
    last_attempt_at: toNumber(raw.last_attempt_at),
  };
}

export function toDeploymentRow(raw: Record<string, unknown>): DeploymentRow {
  return {
    id: String(raw.id),
    user_id: String(raw.user_id),
    monitor_id: raw.monitor_id === null || raw.monitor_id === undefined ? null : String(raw.monitor_id),
    app_name: String(raw.app_name),
    environment: String(raw.environment),
    version: String(raw.version),
    commit_sha: String(raw.commit_sha),
    result: raw.result as DeploymentRow['result'],
    source: raw.source as DeploymentRow['source'],
    deployed_at: toNumber(raw.deployed_at),
    notes: raw.notes === null || raw.notes === undefined ? null : String(raw.notes),
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string | undefined): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: string }).code;
  const message = (err as { message?: string }).message || '';
  return code === '23505' || message.includes('UNIQUE constraint failed');
}
