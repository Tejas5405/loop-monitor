/**
 * Loop – Prometheus Metrics Registry & Structured Logger
 * Exposes real runtime counters, histograms, and gauges at GET /metrics.
 */

export interface LogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  service: 'loop-api' | 'loop-worker' | 'loop-notifications' | 'loop-db' | 'loop-migrate';
  event: string;
  traceId?: string;
  [key: string]: unknown;
}

const SENSITIVE_KEY_PATTERN =
  /pass(word)?|token|secret|authorization|cookie|credential|apikey|api_key|signature|private_key/i;

function scrubStringValue(value: string): string {
  return value
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/(postgres(?:ql)?:\/\/[^:\s/@]+:)[^@\s/]+@/gi, '$1[REDACTED]@');
}

export function redactLogData(value: unknown, depth = 0): unknown {
  if (depth > 6) return '[TRUNCATED]';
  if (typeof value === 'string') {
    return scrubStringValue(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactLogData(item, depth + 1));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactLogData(val, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export function logStructured(
  level: LogEntry['level'],
  service: LogEntry['service'],
  event: string,
  meta: Record<string, unknown> = {}
): void {
  const sanitizedMeta = redactLogData(meta) as Record<string, unknown>;
  const entry: LogEntry = {
    timestamp: new Date().toISOString(),
    level,
    service,
    event,
    ...sanitizedMeta,
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else {
    console.log(line);
  }
}

class LoopMetricsRegistry {
  public httpRequestsTotal = 0;
  public httpErrorsTotal = 0;
  public monitorChecksTotal = 0;
  public monitorChecksSuccess = 0;
  public monitorChecksFailed = 0;
  public monitorChecksSsrfBlocked = 0;
  public incidentsOpenedTotal = 0;
  public incidentsResolvedTotal = 0;
  public notificationsSentTotal = 0;
  public webhookEventsAccepted = 0;
  public webhookEventsRejected = 0;
  public workerLastCycleMs = 0;
  public workerLastRunAt = 0;

  private latencySumMs = 0;
  private latencyCount = 0;
  private readonly startTimeMs = Date.now();

  recordCheck(ok: boolean, latencyMs: number, securityBlocked: boolean): void {
    this.monitorChecksTotal += 1;
    if (ok) {
      this.monitorChecksSuccess += 1;
    } else {
      this.monitorChecksFailed += 1;
    }
    if (securityBlocked) {
      this.monitorChecksSsrfBlocked += 1;
    }
    if (Number.isFinite(latencyMs) && latencyMs >= 0) {
      this.latencySumMs += latencyMs;
      this.latencyCount += 1;
    }
  }

  toPrometheusText(activeGauges: {
    monitorsTotal: number;
    monitorsEnabled: number;
    activeIncidents: number;
    dueMonitorsQueueDepth: number;
  }): string {
    const uptimeSeconds = Math.floor((Date.now() - this.startTimeMs) / 1000);
    const lines = [
      '# HELP loop_uptime_seconds Process uptime in seconds.',
      '# TYPE loop_uptime_seconds gauge',
      `loop_uptime_seconds ${uptimeSeconds}`,
      '# HELP loop_http_requests_total Total API HTTP requests handled.',
      '# TYPE loop_http_requests_total counter',
      `loop_http_requests_total ${this.httpRequestsTotal}`,
      '# HELP loop_http_errors_total Total HTTP 4xx/5xx API responses.',
      '# TYPE loop_http_errors_total counter',
      `loop_http_errors_total ${this.httpErrorsTotal}`,
      '# HELP loop_monitor_checks_total Total outbound HTTP checks executed.',
      '# TYPE loop_monitor_checks_total counter',
      `loop_monitor_checks_total ${this.monitorChecksTotal}`,
      '# HELP loop_monitor_checks_by_result Outbound checks broken down by outcome.',
      '# TYPE loop_monitor_checks_by_result counter',
      `loop_monitor_checks_by_result{result="success"} ${this.monitorChecksSuccess}`,
      `loop_monitor_checks_by_result{result="failure"} ${this.monitorChecksFailed}`,
      `loop_monitor_checks_by_result{result="ssrf_blocked"} ${this.monitorChecksSsrfBlocked}`,
      '# HELP loop_monitor_latency_ms_sum Sum of recorded check latencies in ms.',
      '# TYPE loop_monitor_latency_ms_sum counter',
      `loop_monitor_latency_ms_sum ${Math.round(this.latencySumMs)}`,
      '# HELP loop_monitor_latency_ms_count Count of recorded check latency samples.',
      '# TYPE loop_monitor_latency_ms_count counter',
      `loop_monitor_latency_ms_count ${this.latencyCount}`,
      '# HELP loop_monitors_total Registered monitors count.',
      '# TYPE loop_monitors_total gauge',
      `loop_monitors_total ${activeGauges.monitorsTotal}`,
      '# HELP loop_monitors_enabled Enabled monitors count.',
      '# TYPE loop_monitors_enabled gauge',
      `loop_monitors_enabled ${activeGauges.monitorsEnabled}`,
      '# HELP loop_active_incidents Current unresolved incidents.',
      '# TYPE loop_active_incidents gauge',
      `loop_active_incidents ${activeGauges.activeIncidents}`,
      '# HELP loop_worker_queue_depth Monitors currently due for check.',
      '# TYPE loop_worker_queue_depth gauge',
      `loop_worker_queue_depth ${activeGauges.dueMonitorsQueueDepth}`,
      '# HELP loop_worker_last_cycle_ms Duration of last worker scheduling cycle in ms.',
      '# TYPE loop_worker_last_cycle_ms gauge',
      `loop_worker_last_cycle_ms ${this.workerLastCycleMs}`,
      '# HELP loop_incidents_opened_total Total incidents opened since process start.',
      '# TYPE loop_incidents_opened_total counter',
      `loop_incidents_opened_total ${this.incidentsOpenedTotal}`,
      '# HELP loop_incidents_resolved_total Total incidents resolved since process start.',
      '# TYPE loop_incidents_resolved_total counter',
      `loop_incidents_resolved_total ${this.incidentsResolvedTotal}`,
      '# HELP loop_notifications_dispatched_total Total alerts processed.',
      '# TYPE loop_notifications_dispatched_total counter',
      `loop_notifications_dispatched_total ${this.notificationsSentTotal}`,
      '# HELP loop_webhook_events_total GitHub deployment webhook events processed.',
      '# TYPE loop_webhook_events_total counter',
      `loop_webhook_events_total{status="accepted"} ${this.webhookEventsAccepted}`,
      `loop_webhook_events_total{status="rejected"} ${this.webhookEventsRejected}`,
      '',
    ];
    return lines.join('\n');
  }
}

export const metrics = new LoopMetricsRegistry();
