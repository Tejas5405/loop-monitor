import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAvailabilityBuckets,
  computeUptimeMetrics,
  evaluateIncidentTransition,
} from './analytics';

test('returns null uptimePct honestly when zero checks exist', () => {
  const stats = computeUptimeMetrics([], 24, Date.now());
  assert.equal(stats.totalChecks, 0);
  assert.equal(stats.uptimePct, null);
  assert.equal(stats.avgLatencyMs, null);
  assert.equal(stats.minLatencyMs, null);
  assert.equal(stats.maxLatencyMs, null);
});

test('calculates uptime percentage and latency stats accurately within time window', () => {
  const now = 1_700_000_000_000;
  const hour = 60 * 60 * 1000;
  const checks = [
    { checkedAtMs: now - 1 * hour, ok: true, latencyMs: 100 },
    { checkedAtMs: now - 2 * hour, ok: true, latencyMs: 200 },
    { checkedAtMs: now - 3 * hour, ok: false, latencyMs: 500 },
    { checkedAtMs: now - 4 * hour, ok: true, latencyMs: 120 },
    // Outside 24h window — must be ignored
    { checkedAtMs: now - 30 * hour, ok: false, latencyMs: 9999 },
  ];

  const stats = computeUptimeMetrics(checks, 24, now);
  assert.equal(stats.totalChecks, 4);
  assert.equal(stats.successfulChecks, 3);
  assert.equal(stats.failedChecks, 1);
  assert.equal(stats.uptimePct, 75);
  assert.equal(stats.minLatencyMs, 100);
  assert.equal(stats.maxLatencyMs, 500);
  assert.equal(stats.avgLatencyMs, 230);
});

test('marks empty availability buckets as no_data rather than up', () => {
  const now = 1_700_000_000_000;
  const windowMs = 10_000;
  const checks = [
    { checkedAtMs: now - 1000, ok: true, latencyMs: 80 },
    { checkedAtMs: now - 9000, ok: false, latencyMs: 400 },
  ];

  const buckets = buildAvailabilityBuckets(checks, 5, windowMs, now);
  assert.equal(buckets.length, 5);
  assert.equal(buckets[0].status, 'down');
  assert.equal(buckets[1].status, 'no_data');
  assert.equal(buckets[2].status, 'no_data');
  assert.equal(buckets[4].status, 'up');
});

test('incident state machine enforces threshold, prevents duplicates, and resolves with duration', () => {
  const t0 = 1_700_000_000_000;

  // First failure with threshold 2 -> degraded, no incident
  const step1 = evaluateIncidentTransition({
    checkOk: false,
    currentConsecutiveFailures: 0,
    failureThreshold: 2,
    hasActiveIncident: false,
    activeIncidentStartedAtMs: null,
    nowMs: t0,
  });
  assert.equal(step1.type, 'none');
  assert.equal(step1.nextStatus, 'degraded');
  assert.equal(step1.nextConsecutiveFailures, 1);

  // Second consecutive failure -> opens incident
  const step2 = evaluateIncidentTransition({
    checkOk: false,
    currentConsecutiveFailures: 1,
    failureThreshold: 2,
    hasActiveIncident: false,
    activeIncidentStartedAtMs: null,
    nowMs: t0 + 60_000,
  });
  assert.equal(step2.type, 'open_incident');
  assert.equal(step2.nextStatus, 'down');
  assert.equal(step2.nextConsecutiveFailures, 2);

  // Third consecutive failure while incident active -> NO duplicate incident
  const step3 = evaluateIncidentTransition({
    checkOk: false,
    currentConsecutiveFailures: 2,
    failureThreshold: 2,
    hasActiveIncident: true,
    activeIncidentStartedAtMs: t0 + 60_000,
    nowMs: t0 + 120_000,
  });
  assert.equal(step3.type, 'none');
  assert.equal(step3.nextStatus, 'down');
  assert.equal(step3.nextConsecutiveFailures, 3);

  // Recovery check -> resolves incident and computes duration (180s)
  const step4 = evaluateIncidentTransition({
    checkOk: true,
    currentConsecutiveFailures: 3,
    failureThreshold: 2,
    hasActiveIncident: true,
    activeIncidentStartedAtMs: t0 + 60_000,
    nowMs: t0 + 240_000,
  });
  assert.equal(step4.type, 'resolve_incident');
  if (step4.type === 'resolve_incident') {
    assert.equal(step4.resolutionDurationSec, 180);
  }
  assert.equal(step4.nextConsecutiveFailures, 0);
  assert.equal(step4.nextStatus, 'up');
});
