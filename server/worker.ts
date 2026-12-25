/**
 * Loop – Background Monitoring Worker
 *
 * Uses atomic lease claiming (PostgreSQL `SELECT ... FOR UPDATE SKIP LOCKED`,
 * SQLite `BEGIN IMMEDIATE`) so multiple worker instances cannot double-claim
 * the same monitor check. HTTP probing and SMTP notifications execute outside
 * database transactions.
 */
import crypto from 'node:crypto';
import { evaluateIncidentTransition } from './analytics';
import {
  type CheckResultRow,
  claimDueMonitors,
  generateId,
  getDb,
  isUniqueViolation,
  type MonitorRow,
  toCheckResultRow,
  toIncidentRow,
  toMonitorRow,
} from './db';
import { logStructured, metrics } from './metrics';
import { dispatchNotification } from './notifications';
import { performSafeHttpProbe } from './ssrf';

export interface MonitorQueueProvider {
  readonly name: string;
  claimBatch(workerId: string, maxItems: number): Promise<MonitorRow[]>;
  getDueCount(): Promise<number>;
}

class SqlLeaseQueueProvider implements MonitorQueueProvider {
  public readonly name = 'sql-lease-queue';

  async claimBatch(workerId: string, maxItems: number): Promise<MonitorRow[]> {
    return claimDueMonitors(workerId, maxItems, 30_000, Date.now());
  }

  async getDueCount(): Promise<number> {
    const db = getDb();
    const now = Date.now();
    const row = await db.queryOne<{ count: string | number }>(
      `SELECT COUNT(*) AS count FROM monitors
       WHERE enabled = ? AND next_check_at <= ? AND (lease_until IS NULL OR lease_until < ?)`,
      [db.bool(true), now, now]
    );
    return Number(row?.count ?? 0);
  }
}

const DEFAULT_INTERVAL_MS = Math.max(5000, Number(process.env.PULSE_WORKER_INTERVAL_MS || 10000));
const DEFAULT_CONCURRENCY = Math.max(1, Math.min(20, Number(process.env.PULSE_MAX_CONCURRENT_CHECKS || 5)));

export const queueProvider: MonitorQueueProvider = new SqlLeaseQueueProvider();

export async function executeMonitorCheck(monitor: MonitorRow): Promise<{
  check: CheckResultRow;
  monitor: MonitorRow;
  incidentAction: 'none' | 'opened' | 'resolved';
}> {
  // Perform outbound HTTP probe outside any DB transaction or lock
  const probe = await performSafeHttpProbe(monitor.url, {
    method: monitor.http_method,
    timeoutMs: monitor.timeout_ms,
    expectedStatusMin: monitor.expected_status_min,
    expectedStatusMax: monitor.expected_status_max,
    maxRedirects: 3,
    followRedirects: true,
  });

  const now = Date.now();
  const checkId = generateId();
  const db = getDb();
  const nextCheckAt = now + Math.max(30, monitor.interval_sec) * 1000;

  let txResult: {
    incidentAction: 'none' | 'opened' | 'resolved';
    openedIncidentId: string | null;
    activeIncidentId: string | null;
    nextConsecutiveFailures: number;
    resolutionDurationSec: number;
  };

  try {
    txResult = await db.withTransaction(async (tx) => {
      let incidentAction: 'none' | 'opened' | 'resolved' = 'none';
      let openedIncidentId: string | null = null;
      let resolutionDurationSec = 0;

      const activeRaw = await tx.queryOne(
        `SELECT * FROM incidents
         WHERE monitor_id = ? AND status IN ('active', 'acknowledged')
         ORDER BY started_at DESC LIMIT 1`,
        [monitor.id]
      );
      const activeIncident = activeRaw ? toIncidentRow(activeRaw) : undefined;
      const activeIncidentId = activeIncident?.id ?? null;

      const transition = evaluateIncidentTransition({
        checkOk: probe.ok,
        currentConsecutiveFailures: monitor.consecutive_failures,
        failureThreshold: monitor.failure_threshold,
        hasActiveIncident: Boolean(activeIncident),
        activeIncidentStartedAtMs: activeIncident?.started_at ?? null,
        nowMs: now,
      });

      await tx.execute(
        `INSERT INTO check_results
          (id, monitor_id, checked_at, ok, status_code, latency_ms, error_type, error_message,
           resolved_ip, redirect_count, security_blocked)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          checkId,
          monitor.id,
          now,
          tx.bool(probe.ok),
          probe.statusCode,
          probe.latencyMs,
          probe.errorType,
          probe.errorMessage,
          probe.resolvedIp,
          probe.redirectCount,
          tx.bool(probe.securityBlocked),
        ]
      );

      await tx.execute(
        `UPDATE monitors
         SET current_status = ?,
             consecutive_failures = ?,
             last_checked_at = ?,
             last_latency_ms = ?,
             last_status_code = ?,
             last_error = ?,
             next_check_at = ?,
             lease_owner = NULL,
             lease_until = NULL,
             updated_at = ?
         WHERE id = ?`,
        [
          transition.nextStatus,
          transition.nextConsecutiveFailures,
          now,
          probe.latencyMs,
          probe.statusCode,
          probe.errorMessage,
          nextCheckAt,
          now,
          monitor.id,
        ]
      );

      if (transition.type === 'open_incident') {
        const candidateId = generateId();
        const summary =
          probe.errorMessage || `Service failed ${transition.nextConsecutiveFailures} consecutive checks.`;
        try {
          await tx.execute(
            `INSERT INTO incidents
              (id, monitor_id, user_id, status, title, summary, trigger_failures, started_at)
             VALUES (?, ?, ?, 'active', ?, ?, ?, ?)`,
            [
              candidateId,
              monitor.id,
              monitor.user_id,
              `${monitor.name} is unreachable`,
              summary,
              transition.nextConsecutiveFailures,
              now,
            ]
          );
          openedIncidentId = candidateId;
          incidentAction = 'opened';
          metrics.incidentsOpenedTotal += 1;
        } catch (err) {
          // Guarded by partial unique index idx_incidents_one_open_per_monitor
          if (!isUniqueViolation(err)) {
            throw err;
          }
        }
      } else if (transition.type === 'resolve_incident' && activeIncident) {
        resolutionDurationSec = transition.resolutionDurationSec;
        await tx.execute(
          `UPDATE incidents
           SET status = 'resolved',
               resolved_at = ?,
               resolution_duration_sec = ?
           WHERE id = ?`,
          [now, resolutionDurationSec, activeIncident.id]
        );
        incidentAction = 'resolved';
        metrics.incidentsResolvedTotal += 1;
      }

      return {
        incidentAction,
        openedIncidentId,
        activeIncidentId,
        nextConsecutiveFailures: transition.nextConsecutiveFailures,
        resolutionDurationSec,
      };
    });
  } catch (err) {
    // Release lease so the check can be retried cleanly
    await db
      .execute('UPDATE monitors SET lease_owner = NULL, lease_until = NULL WHERE id = ?', [monitor.id])
      .catch(() => {});
    throw err;
  }

  const {
    incidentAction,
    openedIncidentId,
    activeIncidentId,
    nextConsecutiveFailures,
    resolutionDurationSec,
  } = txResult;

  metrics.recordCheck(probe.ok, probe.latencyMs, probe.securityBlocked);

  if (probe.securityBlocked) {
    logStructured('warn', 'loop-worker', 'ssrf_probe_blocked', {
      monitorId: monitor.id,
      errorType: probe.errorType,
      reason: probe.errorMessage,
    });
  }

  // Dispatch alerts outside transaction
  if (incidentAction === 'opened' || incidentAction === 'resolved') {
    const owner = await db.queryOne<{ email: string }>('SELECT email FROM users WHERE id = ?', [
      monitor.user_id,
    ]);

    if (owner?.email) {
      if (incidentAction === 'opened' && openedIncidentId) {
        await dispatchNotification({
          userId: monitor.user_id,
          monitorId: monitor.id,
          incidentId: openedIncidentId,
          eventType: 'service_down',
          recipientEmail: owner.email,
          subject: `[Loop Alert] ${monitor.name} is DOWN`,
          body: `Monitor "${monitor.name}" failed ${nextConsecutiveFailures} consecutive checks.\nError: ${probe.errorMessage ?? 'Unknown failure'}\nTimestamp: ${new Date(now).toISOString()}`,
        });
      } else if (incidentAction === 'resolved' && activeIncidentId) {
        await dispatchNotification({
          userId: monitor.user_id,
          monitorId: monitor.id,
          incidentId: activeIncidentId,
          eventType: 'service_recovered',
          recipientEmail: owner.email,
          subject: `[Loop Recovery] ${monitor.name} is back UP`,
          body: `Monitor "${monitor.name}" recovered after ${resolutionDurationSec}s.\nLatency: ${probe.latencyMs}ms\nStatus Code: ${probe.statusCode ?? 'N/A'}\nTimestamp: ${new Date(now).toISOString()}`,
        });
      }
    }
  }

  const checkRaw = await db.queryOne('SELECT * FROM check_results WHERE id = ?', [checkId]);
  const updatedRaw = await db.queryOne('SELECT * FROM monitors WHERE id = ?', [monitor.id]);
  if (!checkRaw || !updatedRaw) {
    throw new Error('Failed to reload persisted check or monitor state.');
  }

  return {
    check: toCheckResultRow(checkRaw),
    monitor: toMonitorRow(updatedRaw),
    incidentAction,
  };
}

export class LoopWorker {
  private readonly workerId: string;
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private cycleInFlight = false;

  constructor(workerId = `loop-worker-${crypto.randomBytes(4).toString('hex')}`) {
    this.workerId = workerId;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    logStructured('info', 'loop-worker', 'worker_started', {
      workerId: this.workerId,
      dialect: getDb().dialect,
      queueProvider: queueProvider.name,
      intervalMs: DEFAULT_INTERVAL_MS,
      concurrency: DEFAULT_CONCURRENCY,
    });
    this.timer = setInterval(() => {
      void this.runCycle();
    }, DEFAULT_INTERVAL_MS);
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    logStructured('info', 'loop-worker', 'worker_stopped', { workerId: this.workerId });
  }

  isRunning(): boolean {
    return this.running;
  }

  isBusy(): boolean {
    return this.cycleInFlight;
  }

  async waitForIdle(timeoutMs = 15_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (this.cycleInFlight && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  getWorkerId(): string {
    return this.workerId;
  }

  async runCycle(): Promise<void> {
    if (this.cycleInFlight) return;
    this.cycleInFlight = true;
    const cycleStart = Date.now();

    try {
      const batch = await queueProvider.claimBatch(this.workerId, DEFAULT_CONCURRENCY);
      if (batch.length > 0) {
        logStructured('info', 'loop-worker', 'worker_batch_claimed', {
          workerId: this.workerId,
          count: batch.length,
        });
        await Promise.allSettled(batch.map((m) => executeMonitorCheck(m)));
      }
      metrics.workerLastCycleMs = Date.now() - cycleStart;
      metrics.workerLastRunAt = Date.now();
    } catch (err) {
      logStructured('error', 'loop-worker', 'worker_cycle_error', {
        workerId: this.workerId,
        error: err instanceof Error ? err.message : 'unknown error',
      });
    } finally {
      this.cycleInFlight = false;
    }
  }
}
