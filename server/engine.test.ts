import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Point persistence layer to an isolated temp SQLite file before initializing db
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loop-engine-test-'));
const tmpDbPath = path.join(tmpDir, 'test.sqlite');
process.env.PULSE_DB_PATH = tmpDbPath;
delete process.env.DATABASE_URL;

import {
  claimDueMonitors,
  closeDb,
  convertPlaceholdersToPg,
  generateId,
  generateWebhookSecret,
  getDb,
  initDb,
  isUniqueViolation,
  isValidUuid,
  resolveDatabaseConfig,
  toCheckResultRow,
  toMonitorRow,
  type MonitorRow,
} from './db';
import { assertAuthConfig } from './auth';
import { executeMonitorCheck } from './worker';
import { performSafeHttpProbe } from './ssrf';

test.before(async () => {
  const db = await initDb();
  assert.equal(db.dialect, 'sqlite');
});

test.after(async () => {
  await closeDb();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

async function seedUserAndMonitor(overrides: Partial<MonitorRow> = {}) {
  const db = getDb();
  const now = Date.now();
  const userId = generateId();
  const slug = `test-${userId.slice(0, 8)}`;

  await db.execute(
    `INSERT INTO users
      (id, email, full_name, password_hash, role, status_page_slug, status_page_title,
       webhook_secret, monitor_quota, created_at)
     VALUES (?, ?, 'Test Engineer', 'salt:hash', 'user', ?, 'Test Status', ?, 25, ?)`,
    [userId, `${slug}@example.test`, slug, generateWebhookSecret(), now]
  );

  const monitorId = generateId();
  await db.execute(
    `INSERT INTO monitors
      (id, user_id, name, url, service_type, http_method, interval_sec, timeout_ms,
       expected_status_min, expected_status_max, failure_threshold, enabled, is_public,
       current_status, consecutive_failures, next_check_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'https', 'GET', 60, 4000, 200, 299, ?, ?, ?, 'pending', 0, ?, ?, ?)`,
    [
      monitorId,
      userId,
      overrides.name ?? 'Test Target',
      overrides.url ?? 'http://127.0.0.1/',
      overrides.failure_threshold ?? 2,
      db.bool(true),
      db.bool(false),
      overrides.next_check_at ?? now - 1000,
      now,
      now,
    ]
  );

  const raw = await db.queryOne('SELECT * FROM monitors WHERE id = ?', [monitorId]);
  assert.ok(raw);
  const monitor = toMonitorRow(raw);
  return { userId, monitorId, monitor };
}

test('convertPlaceholdersToPg converts parameter markers safely across quotes and comments', () => {
  const sql = `
    -- ignore ? in line comment
    /* ignore ? in block comment */
    SELECT * FROM monitors
    WHERE user_id = ?
      AND last_error <> 'why?''s this?'
      AND enabled = ?
  `;
  const converted = convertPlaceholdersToPg(sql);
  assert.ok(converted.includes('user_id = $1'));
  assert.ok(converted.includes(`last_error <> 'why?''s this?'`));
  assert.ok(converted.includes('enabled = $2'));
  assert.ok(!converted.includes('$3'));
  assert.ok(converted.includes('-- ignore ? in line comment'));
  assert.ok(converted.includes('/* ignore ? in block comment */'));
});

test('resolveDatabaseConfig enforces PostgreSQL in production with zero silent SQLite fallback', () => {
  assert.throws(
    () => resolveDatabaseConfig({ NODE_ENV: 'production' }),
    /DATABASE_URL/i,
    'production without DATABASE_URL must fail fast'
  );

  assert.throws(
    () => resolveDatabaseConfig({ NODE_ENV: 'production', PULSE_DB_CLIENT: 'sqlite' }),
    /DATABASE_URL|sqlite/i,
    'production must refuse explicit SQLite override'
  );

  assert.throws(
    () => resolveDatabaseConfig({ NODE_ENV: 'development', DATABASE_URL: 'mysql://u:p@host/db' }),
    /postgres/i,
    'invalid protocol in DATABASE_URL must be rejected'
  );

  const pgCfg = resolveDatabaseConfig({
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://loop:secret@db.internal:5432/loop_monitor',
  });
  assert.equal(pgCfg.dialect, 'postgres');

  const devSqlite = resolveDatabaseConfig({ NODE_ENV: 'development' });
  assert.equal(devSqlite.dialect, 'sqlite');
});

test('assertAuthConfig rejects missing or short JWT_SECRET in production', () => {
  assert.throws(() => assertAuthConfig({ NODE_ENV: 'production' }), /JWT_SECRET/i);
  assert.throws(() => assertAuthConfig({ NODE_ENV: 'production', JWT_SECRET: 'too-short' }), /32/);
  assert.doesNotThrow(() =>
    assertAuthConfig({
      NODE_ENV: 'production',
      JWT_SECRET: 'a-very-long-random-production-secret-1234567890',
    })
  );
  assert.doesNotThrow(() => assertAuthConfig({ NODE_ENV: 'development' }));
});

test('row normalizers coerce PostgreSQL BIGINT strings and booleans identically to SQLite shapes', () => {
  const m = toMonitorRow({
    id: '11111111-1111-4111-8111-111111111111',
    user_id: '22222222-2222-4222-8222-222222222222',
    name: 'PG Row',
    url: 'https://example.com/',
    service_type: 'https',
    http_method: 'GET',
    interval_sec: '60',
    timeout_ms: '8000',
    expected_status_min: 200,
    expected_status_max: 299,
    failure_threshold: 2,
    enabled: true,
    is_public: false,
    current_status: 'up',
    consecutive_failures: 0,
    last_checked_at: '1700000000000',
    last_latency_ms: '142',
    last_status_code: '200',
    last_error: null,
    next_check_at: '1700000060000',
    lease_owner: null,
    lease_until: null,
    created_at: '1700000000000',
    updated_at: '1700000000000',
  });
  assert.equal(m.enabled, true);
  assert.equal(m.is_public, false);
  assert.equal(m.last_checked_at, 1700000000000);
  assert.equal(m.last_latency_ms, 142);

  const c = toCheckResultRow({
    id: '33333333-3333-4333-8333-333333333333',
    monitor_id: m.id,
    checked_at: '1700000000000',
    ok: 1,
    status_code: 200,
    latency_ms: '88',
    error_type: null,
    error_message: null,
    resolved_ip: '93.184.216.34',
    redirect_count: 0,
    security_blocked: 0,
  });
  assert.equal(c.ok, true);
  assert.equal(c.security_blocked, false);
  assert.equal(c.checked_at, 1700000000000);
  assert.equal(c.latency_ms, 88);

  assert.equal(isValidUuid('11111111-1111-4111-8111-111111111111'), true);
  assert.equal(isValidUuid('not-a-uuid'), false);
  assert.equal(isUniqueViolation({ code: '23505' }), true);
  assert.equal(isUniqueViolation(new Error('UNIQUE constraint failed: incidents.monitor_id')), true);
  assert.equal(isUniqueViolation(new Error('unrelated error')), false);
});

test('SQLite schema enforces foreign-key cascade deletes', async () => {
  const db = getDb();
  const { userId, monitorId } = await seedUserAndMonitor({ url: 'https://example.com/' });

  await db.execute('DELETE FROM users WHERE id = ?', [userId]);
  const remaining = await db.queryOne('SELECT id FROM monitors WHERE id = ?', [monitorId]);
  assert.equal(remaining, undefined);
});

test('SQLite schema enforces partial unique index preventing duplicate open incidents', async () => {
  const db = getDb();
  const { userId, monitorId } = await seedUserAndMonitor({ url: 'https://example.com/' });
  const now = Date.now();

  await db.execute(
    `INSERT INTO incidents
      (id, monitor_id, user_id, status, title, summary, trigger_failures, started_at)
     VALUES (?, ?, ?, 'active', 'First outage', 'test', 2, ?)`,
    [generateId(), monitorId, userId, now]
  );

  await assert.rejects(
    async () => {
      await db.execute(
        `INSERT INTO incidents
          (id, monitor_id, user_id, status, title, summary, trigger_failures, started_at)
         VALUES (?, ?, ?, 'active', 'Duplicate outage', 'test', 2, ?)`,
        [generateId(), monitorId, userId, now + 1]
      );
    },
    (err: unknown) => isUniqueViolation(err)
  );
});

test('claimDueMonitors prevents duplicate concurrent claims and allows reclaim after lease expiry', async () => {
  const now = Date.now();
  const { monitorId } = await seedUserAndMonitor({
    name: 'Lease Check',
    url: 'https://example.com/',
    next_check_at: now - 5000,
  });

  const first = await claimDueMonitors('worker-a', 10, 30_000, now);
  assert.ok(first.some((m) => m.id === monitorId), 'worker-a should claim due monitor');

  const second = await claimDueMonitors('worker-b', 10, 30_000, now + 5000);
  assert.equal(
    second.some((m) => m.id === monitorId),
    false,
    'worker-b must not double-claim actively leased monitor'
  );

  const afterExpiry = await claimDueMonitors('worker-c', 10, 30_000, now + 31_000);
  assert.ok(
    afterExpiry.some((m) => m.id === monitorId),
    'worker-c should reclaim monitor after lease expiration'
  );
});

test('performSafeHttpProbe blocks loopback and trailing-dot metadata targets at runtime', async () => {
  const loopback = await performSafeHttpProbe('http://127.0.0.1/');
  assert.equal(loopback.ok, false);
  assert.equal(loopback.securityBlocked, true);
  assert.equal(loopback.errorType, 'SSRF_BLOCKED');

  const metadataDot = await performSafeHttpProbe('http://metadata.google.internal./latest/meta-data/');
  assert.equal(metadataDot.ok, false);
  assert.equal(metadataDot.securityBlocked, true);
  assert.equal(metadataDot.errorType, 'SSRF_BLOCKED');
});

test('executeMonitorCheck persists SSRF blocks, opens one incident at threshold, and avoids duplicates', async () => {
  const db = getDb();
  const { monitorId } = await seedUserAndMonitor({
    name: 'SSRF Guarded Monitor',
    url: 'http://169.254.169.254/latest/meta-data/',
    failure_threshold: 2,
  });

  // First failure: degraded, no incident opened yet
  const m1Raw = await db.queryOne('SELECT * FROM monitors WHERE id = ?', [monitorId]);
  assert.ok(m1Raw);
  const r1 = await executeMonitorCheck(toMonitorRow(m1Raw));
  assert.equal(r1.check.ok, false);
  assert.equal(r1.check.security_blocked, true);
  assert.equal(r1.monitor.current_status, 'degraded');
  assert.equal(r1.incidentAction, 'none');

  // Second consecutive failure: crosses threshold, opens incident + notification
  const r2 = await executeMonitorCheck(r1.monitor);
  assert.equal(r2.monitor.current_status, 'down');
  assert.equal(r2.incidentAction, 'opened');

  // Third consecutive failure: must NOT open duplicate incident
  const r3 = await executeMonitorCheck(r2.monitor);
  assert.equal(r3.monitor.current_status, 'down');
  assert.equal(r3.incidentAction, 'none');

  const openIncidents = await db.queryOne<{ count: string | number }>(
    "SELECT COUNT(*) AS count FROM incidents WHERE monitor_id = ? AND status = 'active'",
    [monitorId]
  );
  assert.equal(Number(openIncidents?.count), 1);

  const notifications = await db.queryOne<{ count: string | number }>(
    'SELECT COUNT(*) AS count FROM notifications WHERE monitor_id = ?',
    [monitorId]
  );
  assert.equal(Number(notifications?.count), 1);
});
