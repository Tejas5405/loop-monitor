/**
 * Loop – Uptime Analytics & Incident State Machine
 *
 * Uptime formula:
 *   uptime_pct = (successful_checks / total_recorded_checks) * 100
 *
 * Missing-data honesty rule:
 *   When total_recorded_checks === 0, uptimePct is null (never fabricated as 100%).
 *   Missing intervals are marked 'no_data' rather than 'up'.
 */

export interface CheckRecordInput {
  checkedAtMs: number;
  ok: boolean;
  latencyMs: number;
  statusCode?: number | null;
  errorType?: string | null;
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

export type IncidentTransitionAction =
  | { type: 'none'; nextConsecutiveFailures: number; nextStatus: 'up' | 'down' | 'degraded' | 'pending' }
  | { type: 'open_incident'; nextConsecutiveFailures: number; nextStatus: 'down' }
  | {
      type: 'resolve_incident';
      nextConsecutiveFailures: number;
      nextStatus: 'up';
      resolutionDurationSec: number;
    };

export function computeUptimeMetrics(
  checks: CheckRecordInput[],
  windowHours: number,
  nowMs: number = Date.now()
): UptimeWindowStats {
  const cutoffMs = nowMs - windowHours * 60 * 60 * 1000;
  const filtered = checks.filter((c) => c.checkedAtMs >= cutoffMs && c.checkedAtMs <= nowMs);
  const totalChecks = filtered.length;

  if (totalChecks === 0) {
    return {
      windowHours,
      uptimePct: null,
      totalChecks: 0,
      successfulChecks: 0,
      failedChecks: 0,
      avgLatencyMs: null,
      minLatencyMs: null,
      maxLatencyMs: null,
      p95LatencyMs: null,
    };
  }

  const successfulChecks = filtered.filter((c) => c.ok).length;
  const failedChecks = totalChecks - successfulChecks;
  const uptimePct = Number(((successfulChecks / totalChecks) * 100).toFixed(2));

  const latencies = filtered.map((c) => c.latencyMs).filter((n) => Number.isFinite(n) && n >= 0);
  if (latencies.length === 0) {
    return {
      windowHours,
      uptimePct,
      totalChecks,
      successfulChecks,
      failedChecks,
      avgLatencyMs: null,
      minLatencyMs: null,
      maxLatencyMs: null,
      p95LatencyMs: null,
    };
  }

  const sorted = [...latencies].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const p95Index = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);

  return {
    windowHours,
    uptimePct,
    totalChecks,
    successfulChecks,
    failedChecks,
    avgLatencyMs: Math.round(sum / sorted.length),
    minLatencyMs: Math.round(sorted[0]),
    maxLatencyMs: Math.round(sorted[sorted.length - 1]),
    p95LatencyMs: Math.round(sorted[p95Index]),
  };
}

export function buildAvailabilityBuckets(
  checks: CheckRecordInput[],
  bucketCount: number,
  windowMs: number,
  nowMs: number = Date.now()
): AvailabilityBucket[] {
  const safeCount = Math.max(1, Math.min(bucketCount, 90));
  const bucketWidth = windowMs / safeCount;
  const startOfWindow = nowMs - windowMs;
  const buckets: AvailabilityBucket[] = [];

  for (let i = 0; i < safeCount; i++) {
    const startMs = startOfWindow + i * bucketWidth;
    const endMs = i === safeCount - 1 ? nowMs : startMs + bucketWidth;
    const inBucket = checks.filter((c) =>
      i === safeCount - 1
        ? c.checkedAtMs >= startMs && c.checkedAtMs <= endMs
        : c.checkedAtMs >= startMs && c.checkedAtMs < endMs
    );

    if (inBucket.length === 0) {
      buckets.push({
        startMs,
        endMs,
        status: 'no_data',
        totalChecks: 0,
        successfulChecks: 0,
        uptimePct: null,
        avgLatencyMs: null,
      });
      continue;
    }

    const successfulChecks = inBucket.filter((c) => c.ok).length;
    const uptimePct = Number(((successfulChecks / inBucket.length) * 100).toFixed(2));
    const avgLatencyMs = Math.round(
      inBucket.reduce((acc, c) => acc + c.latencyMs, 0) / inBucket.length
    );
    const status: AvailabilityBucket['status'] =
      successfulChecks === inBucket.length
        ? 'up'
        : successfulChecks === 0
          ? 'down'
          : 'degraded';

    buckets.push({
      startMs,
      endMs,
      status,
      totalChecks: inBucket.length,
      successfulChecks,
      uptimePct,
      avgLatencyMs,
    });
  }

  return buckets;
}

export function evaluateIncidentTransition(params: {
  checkOk: boolean;
  currentConsecutiveFailures: number;
  failureThreshold: number;
  hasActiveIncident: boolean;
  activeIncidentStartedAtMs: number | null;
  nowMs: number;
}): IncidentTransitionAction {
  const threshold = Math.max(1, params.failureThreshold);

  if (params.checkOk) {
    if (params.hasActiveIncident) {
      const started = params.activeIncidentStartedAtMs ?? params.nowMs;
      const resolutionDurationSec = Math.max(0, Math.round((params.nowMs - started) / 1000));
      return {
        type: 'resolve_incident',
        nextConsecutiveFailures: 0,
        nextStatus: 'up',
        resolutionDurationSec,
      };
    }
    return {
      type: 'none',
      nextConsecutiveFailures: 0,
      nextStatus: 'up',
    };
  }

  const nextFailures = params.currentConsecutiveFailures + 1;

  // Duplicate incident prevention: if an active incident already exists, stay down without opening another
  if (params.hasActiveIncident) {
    return {
      type: 'none',
      nextConsecutiveFailures: nextFailures,
      nextStatus: 'down',
    };
  }

  if (nextFailures >= threshold) {
    return {
      type: 'open_incident',
      nextConsecutiveFailures: nextFailures,
      nextStatus: 'down',
    };
  }

  return {
    type: 'none',
    nextConsecutiveFailures: nextFailures,
    nextStatus: 'degraded',
  };
}
