import type { AvailabilityBucket } from '../../types';
import type { StatusLabelValue } from '../ui';

/**
 * ILLUSTRATIVE SAMPLE DATA ONLY.
 * Used strictly inside clearly labeled preview widgets on the public landing page.
 * Never represents live Loop customer telemetry or guaranteed production uptime.
 */

export interface SampleMonitorRow {
  id: string;
  name: string;
  endpointLabel: string;
  method: 'GET' | 'HEAD';
  intervalSec: number;
  status: StatusLabelValue;
  uptime24h: number;
  avgLatencyMs: number;
  lastChecked: string;
}

export interface SampleLatencyPoint {
  time: string;
  latencyMs: number;
  baselineMs: number;
}

export interface SampleIncident {
  id: string;
  service: string;
  status: 'active' | 'acknowledged' | 'resolved';
  summary: string;
  startedAt: string;
  duration: string;
  consecutiveFailures: number;
  notification: string;
}

export interface SampleDeployment {
  id: string;
  service: string;
  version: string;
  branch: string;
  commit: string;
  status: 'success' | 'failed' | 'rolled_back';
  timestamp: string;
  author: string;
}

export const SAMPLE_MONITORS: SampleMonitorRow[] = [
  {
    id: 'sample-api',
    name: 'Public API',
    endpointLabel: 'HTTPS health endpoint',
    method: 'GET',
    intervalSec: 60,
    status: 'up',
    uptime24h: 99.94,
    avgLatencyMs: 118,
    lastChecked: '18s ago',
  },
  {
    id: 'sample-web',
    name: 'Marketing Site',
    endpointLabel: 'HTTPS root check',
    method: 'HEAD',
    intervalSec: 60,
    status: 'up',
    uptime24h: 100.0,
    avgLatencyMs: 74,
    lastChecked: '24s ago',
  },
  {
    id: 'sample-checkout',
    name: 'Checkout Worker',
    endpointLabel: 'HTTPS status endpoint',
    method: 'GET',
    intervalSec: 30,
    status: 'degraded',
    uptime24h: 98.42,
    avgLatencyMs: 412,
    lastChecked: '9s ago',
  },
  {
    id: 'sample-webhooks',
    name: 'Webhook Ingest',
    endpointLabel: 'HTTPS readiness endpoint',
    method: 'GET',
    intervalSec: 60,
    status: 'up',
    uptime24h: 99.86,
    avgLatencyMs: 146,
    lastChecked: '31s ago',
  },
  {
    id: 'sample-docs',
    name: 'Docs Portal',
    endpointLabel: 'HTTPS page check',
    method: 'HEAD',
    intervalSec: 300,
    status: 'paused',
    uptime24h: 99.5,
    avgLatencyMs: 92,
    lastChecked: 'Paused',
  },
];

export const SAMPLE_LATENCY_SERIES: SampleLatencyPoint[] = [
  { time: '00:00', latencyMs: 112, baselineMs: 130 },
  { time: '02:00', latencyMs: 106, baselineMs: 130 },
  { time: '04:00', latencyMs: 118, baselineMs: 130 },
  { time: '06:00', latencyMs: 129, baselineMs: 130 },
  { time: '08:00', latencyMs: 144, baselineMs: 130 },
  { time: '10:00', latencyMs: 168, baselineMs: 130 },
  { time: '12:00', latencyMs: 286, baselineMs: 130 },
  { time: '14:00', latencyMs: 194, baselineMs: 130 },
  { time: '16:00', latencyMs: 138, baselineMs: 130 },
  { time: '18:00', latencyMs: 124, baselineMs: 130 },
  { time: '20:00', latencyMs: 119, baselineMs: 130 },
  { time: '22:00', latencyMs: 114, baselineMs: 130 },
];

export const SAMPLE_LATENCY_WEB_SERIES: SampleLatencyPoint[] = [
  { time: '00:00', latencyMs: 71, baselineMs: 150 },
  { time: '02:00', latencyMs: 68, baselineMs: 150 },
  { time: '04:00', latencyMs: 72, baselineMs: 150 },
  { time: '06:00', latencyMs: 74, baselineMs: 150 },
  { time: '08:00', latencyMs: 79, baselineMs: 150 },
  { time: '10:00', latencyMs: 82, baselineMs: 150 },
  { time: '12:00', latencyMs: 88, baselineMs: 150 },
  { time: '14:00', latencyMs: 77, baselineMs: 150 },
  { time: '16:00', latencyMs: 73, baselineMs: 150 },
  { time: '18:00', latencyMs: 75, baselineMs: 150 },
  { time: '20:00', latencyMs: 70, baselineMs: 150 },
  { time: '22:00', latencyMs: 74, baselineMs: 150 },
];

export const SAMPLE_LATENCY_CHECKOUT_SERIES: SampleLatencyPoint[] = [
  { time: '00:00', latencyMs: 132, baselineMs: 150 },
  { time: '02:00', latencyMs: 141, baselineMs: 150 },
  { time: '04:00', latencyMs: 138, baselineMs: 150 },
  { time: '06:00', latencyMs: 156, baselineMs: 150 },
  { time: '08:00', latencyMs: 192, baselineMs: 150 },
  { time: '10:00', latencyMs: 264, baselineMs: 150 },
  { time: '12:00', latencyMs: 412, baselineMs: 150 },
  { time: '14:00', latencyMs: 368, baselineMs: 150 },
  { time: '16:00', latencyMs: 294, baselineMs: 150 },
  { time: '18:00', latencyMs: 332, baselineMs: 150 },
  { time: '20:00', latencyMs: 396, baselineMs: 150 },
  { time: '22:00', latencyMs: 412, baselineMs: 150 },
];

export const SAMPLE_CHECK_BREAKDOWN = [
  { label: 'Window', value: '24 hours' },
  { label: 'Recorded checks', value: '1,432' },
  { label: 'Successful', value: '1,426' },
  { label: 'Failed', value: '6' },
  { label: 'Average latency', value: '134 ms' },
  { label: 'p95 latency', value: '286 ms' },
];

export const SAMPLE_INCIDENTS: SampleIncident[] = [
  {
    id: 'inc-sample-1',
    service: 'Checkout Worker',
    status: 'acknowledged',
    summary: 'Elevated response latency exceeding expected timeout threshold',
    startedAt: 'Today, 11:48 UTC',
    duration: '14m',
    consecutiveFailures: 2,
    notification: 'Email alert sent',
  },
  {
    id: 'inc-sample-2',
    service: 'Public API',
    status: 'resolved',
    summary: 'HTTP 503 returned across 3 consecutive checks after release rollout',
    startedAt: 'Yesterday, 19:22 UTC',
    duration: '6m 40s',
    consecutiveFailures: 3,
    notification: 'Recovery email sent',
  },
  {
    id: 'inc-sample-3',
    service: 'Webhook Ingest',
    status: 'resolved',
    summary: 'Transient connection timeout resolved automatically on next healthy check',
    startedAt: '3 days ago, 04:15 UTC',
    duration: '3m 10s',
    consecutiveFailures: 2,
    notification: 'Recovery email sent',
  },
];

export const SAMPLE_DEPLOYMENTS: SampleDeployment[] = [
  {
    id: 'dep-1',
    service: 'Public API',
    version: 'v2.4.1',
    branch: 'main',
    commit: '9f3c2a1',
    status: 'success',
    timestamp: '22m ago',
    author: 'ci-bot',
  },
  {
    id: 'dep-2',
    service: 'Checkout Worker',
    version: 'v1.18.0',
    branch: 'main',
    commit: '4b8e110',
    status: 'rolled_back',
    timestamp: '3h ago',
    author: 'release-workflow',
  },
  {
    id: 'dep-3',
    service: 'Marketing Site',
    version: 'v3.2.0',
    branch: 'main',
    commit: '71a9d4f',
    status: 'success',
    timestamp: 'Yesterday',
    author: 'ci-bot',
  },
];

export const SAMPLE_ACTIVITY = [
  { time: '12:04', service: 'Public API', event: 'Check passed · HTTP 200 · 114 ms' },
  { time: '12:03', service: 'Checkout Worker', event: 'Latency spike · HTTP 200 · 412 ms' },
  { time: '11:48', service: 'Checkout Worker', event: 'Incident opened after 2 failed checks' },
  { time: '11:42', service: 'Public API', event: 'Deployment v2.4.1 verified via HMAC webhook' },
];

function createBuckets(
  count: number,
  overrides: Record<number, AvailabilityBucket['status']> = {}
): AvailabilityBucket[] {
  const baseMs = Date.UTC(2026, 0, 1, 0, 0, 0);
  const stepMs = 3_600_000;
  return Array.from({ length: count }, (_, idx) => {
    const status = overrides[idx] ?? 'up';
    const isNoData = status === 'no_data';
    return {
      startMs: baseMs + idx * stepMs,
      endMs: baseMs + (idx + 1) * stepMs,
      status,
      totalChecks: isNoData ? 0 : 60,
      successfulChecks: isNoData ? 0 : status === 'up' ? 60 : status === 'degraded' ? 56 : 42,
      uptimePct: isNoData ? null : status === 'up' ? 100 : status === 'degraded' ? 93.3 : 70,
      avgLatencyMs: isNoData ? null : status === 'up' ? 116 : status === 'degraded' ? 380 : 940,
    };
  });
}

export const SAMPLE_BUCKETS_API = createBuckets(36, { 11: 'no_data', 22: 'down', 23: 'degraded' });
export const SAMPLE_BUCKETS_WEB = createBuckets(36, { 11: 'no_data' });
export const SAMPLE_BUCKETS_CHECKOUT = createBuckets(36, { 14: 'degraded', 28: 'degraded', 34: 'degraded', 35: 'degraded' });
