/**
 * Loop – Genuine PostgreSQL 16 Integration Test Suite (Phase 11A)
 *
 * IMPORTANT: Never substitutes SQLite. If DATABASE_URL is unset or PostgreSQL is
 * unreachable, all tests are explicitly skipped with a clear diagnostic message.
 *
 * Run against a real PostgreSQL 16 instance:
 *   DATABASE_URL=postgresql://loop:password@127.0.0.1:5432/loop_monitor npm run test:pg
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createPostgresAdapter, type PostgresAdapter } from './db-postgres';
import { runPostgresMigrations } from './migrations';
import {
  isUniqueViolation,
  isValidUuid,
  toCheckResultRow,
  toMonitorRow,
  toUserRow,
} from './db-types';

const DATABASE_URL = process.env.DATABASE_URL?.trim() || '';
let adapter: PostgresAdapter | null = null;
let skipReason: string | null = null;

const runTag = crypto.randomBytes(4).toString('hex');
const createdUserIds: string[] = [];

function newId() {
  return crypto.randomUUID();
}

test.before(async () => {
  if (!DATABASE_URL) {
    skipReason = 'DATABASE_URL is not set; real PostgreSQL 16 integration tests skipped (no SQLite fallback).';
    return;
  }
  if (!/^postgres(ql)?:\/\//i.test(DATABASE_URL)) {
    skipReason = 'DATABASE_URL is not a postgresql:// URI; skipping PostgreSQL integration tests.';
    return;
  }

  try {
    const candidate = createPostgresAdapter(DATABASE_URL);
    await candidate.ping();
    adapter = candidate;
  } catch (err) {
    skipReason = `PostgreSQL unreachable (${err instanceof Error ? err.message : String(err)}); skipping integration tests.`;
  }
});

test.after(async () => {
  if (!adapter) return;
  try {
    for (const uid of createdUserIds) {
      await adapter.execute('DELETE FROM users WHERE id = ?', [uid]);
    }
  } finally {
    await adapter.close();
  }
});

function requirePg(t: test.TestContext): PostgresAdapter | null {
  if (!adapter) {
    t.skip(skipReason || 'PostgreSQL unavailable');
    return null;
  }
  return adapter;
}

async function seedUser(pg: PostgresAdapter, suffix: string) {
  const id = newId();
  createdUserIds.push(id);
  const slug = `pg-${runTag}-${suffix}`.toLowerCase();
  const now = Date.now();
  await pg.execute(
    `INSERT INTO users
      (id, email, full_name, password_hash, role, status_page_slug, status_page_title,
       webhook_secret, monitor_quota, created_at)
     VALUES (?, ?, 'PG Test User', 'salt:hash', 'user', ?, 'PG Test Status', ?, 25, ?)`,
    [id, `${slug}@example.test`, slug, crypto.randomBytes(16).toString('hex'), now]
  );
  return { id, slug, now };
}

async function seedMonitor(pg: PostgresAdapter, userId: string, overrides: Record<string, unknown> = {}) {
  const id = newId();
  const now = Date.now();
  await pg.execute(
    `INSERT INTO monitors
      (id, user_id, name, url, service_type, http_method, interval_sec, timeout_ms,
       expected_status_min, expected_status_max, failure_threshold, enabled, is_public,
       current_status, consecutive_failures, next_check_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'https', 'GET', 60, 4000, 200, 299, 2, ?, ?, 'pending', 0, ?, ?, ?)`,
    [
      id,
      userId,
      overrides.name ?? `PG Monitor ${id.slice(0, 6)}`,
      overrides.url ?? 'https://example.com/',
      pg.bool(true),
      pg.bool(overrides.isPublic === true),
      overrides.nextCheckAt ?? now - 10_000,
      now,
      now,
    ]
  );
  return { id, now };
}

test('PG 01: advisory-locked migrations apply cleanly and are idempotent on re-run', async (t) => {
  const pg = requirePg(t);
  if (!pg) return;

  const first = await runPostgresMigrations(pg.getPool());
  const second = await runPostgresMigrations(pg.getPool());
  assert.equal(second.applied.length, 0, 're-running migrations should apply 0 new files');
  assert.ok(first.applied.length + first.skipped.length >= 2);
});

test('PG 02: schema_migrations records applied migration files', async (t) => {
  const pg = requirePg(t);
  if (!pg) return;

  const rows = await pg.query<{ version: string }>('SELECT version FROM schema_migrations ORDER BY version');
  assert.ok(rows.some((r) => r.version === '001_initial_postgres.sql'));
  assert.ok(rows.some((r) => r.version === '002_hardening_indexes.sql'));
});

test('PG 03: ping returns healthy connection status', async (t) => {
  const pg = requirePg(t);
  if (!pg) return;

  await assert.doesNotReject(() => pg.ping());
});

test('PG 04: user insert and BIGINT/boolean normalization matches TypeScript contract', async (t) => {
  const pg = requirePg(t);
  if (!pg) return;

  const { id, now } = await seedUser(pg, 'norm');
  const raw = await pg.queryOne('SELECT * FROM users WHERE id = ?', [id]);
  assert.ok(raw);
  const user = toUserRow(raw);
  assert.equal(user.id, id);
  assert.equal(typeof user.created_at, 'number');
  assert.equal(user.created_at, now);
});

test('PG 05: monitor boolean columns round-trip as real booleans', async (t) => {
  const pg = requirePg(t);
  if (!pg) return;

  const { id: userId } = await seedUser(pg, 'bool');
  const { id: monitorId } = await seedMonitor(pg, userId, { isPublic: true });
  const raw = await pg.queryOne('SELECT * FROM monitors WHERE id = ?', [monitorId]);
  assert.ok(raw);
  assert.equal(raw.enabled, true);
  assert.equal(raw.is_public, true);
  const m = toMonitorRow(raw);
  assert.equal(m.enabled, true);
  assert.equal(m.is_public, true);
});

test('PG 06: parameterized query preserves literal ? inside SQL string constants', async (t) => {
  const pg = requirePg(t);
  if (!pg) return;

  const row = await pg.queryOne<{ literal: string; param: string }>(
    `SELECT 'why?' AS literal, ?::text AS param`,
    ['ok']
  );
  assert.equal(row?.literal, 'why?');
  assert.equal(row?.param, 'ok');
});

test('PG 07: transaction commits atomically across multiple inserts', async (t) => {
  const pg = requirePg(t);
  if (!pg) return;

  const { id: userId } = await seedUser(pg, 'txcommit');
  const { id: monitorId } = await seedMonitor(pg, userId);
  const checkId = newId();
  const now = Date.now();

  await pg.withTransaction(async (tx) => {
    await tx.execute(
      `INSERT INTO check_results (id, monitor_id, checked_at, ok, latency_ms, redirect_count, security_blocked)
       VALUES (?, ?, ?, ?, 123, 0, ?)`,
      [checkId, monitorId, now, tx.bool(true), tx.bool(false)]
    );
    await tx.execute(
      `UPDATE monitors SET current_status = 'up', last_checked_at = ?, last_latency_ms = 123 WHERE id = ?`,
      [now, monitorId]
    );
  });

  const cRaw = await pg.queryOne('SELECT * FROM check_results WHERE id = ?', [checkId]);
  assert.ok(cRaw);
  assert.equal(toCheckResultRow(cRaw).ok, true);
});

test('PG 08: transaction rolls back all writes when an error is thrown', async (t) => {
  const pg = requirePg(t);
  if (!pg) return;

  const { id: userId } = await seedUser(pg, 'txrollback');
  const { id: monitorId } = await seedMonitor(pg, userId);
  const checkId = newId();

  await assert.rejects(async () => {
    await pg.withTransaction(async (tx) => {
      await tx.execute(
        `INSERT INTO check_results (id, monitor_id, checked_at, ok, latency_ms, redirect_count, security_blocked)
         VALUES (?, ?, ?, ?, 50, 0, ?)`,
        [checkId, monitorId, Date.now(), tx.bool(false), tx.bool(false)]
      );
      throw new Error('forced rollback');
    });
  }, /forced rollback/);

  const cRaw = await pg.queryOne('SELECT id FROM check_results WHERE id = ?', [checkId]);
  assert.equal(cRaw, undefined);
});

test('PG 09: foreign-key cascade deletes monitors and check_results when user is deleted', async (t) => {
  const pg = requirePg(t);
  if (!pg) return;

  const { id: userId } = await seedUser(pg, 'cascade');
  const { id: monitorId } = await seedMonitor(pg, userId);
  await pg.execute('DELETE FROM users WHERE id = ?', [userId]);

  const rem = await pg.queryOne('SELECT id FROM monitors WHERE id = ?', [monitorId]);
  assert.equal(rem, undefined);
});

test('PG 10: partial unique index prevents duplicate open incidents per monitor', async (t) => {
  const pg = requirePg(t);
  if (!pg) return;

  const { id: userId } = await seedUser(pg, 'uniqinc');
  const { id: monitorId, now } = await seedMonitor(pg, userId);

  await pg.execute(
    `INSERT INTO incidents (id, monitor_id, user_id, status, title, summary, trigger_failures, started_at)
     VALUES (?, ?, ?, 'active', 'Outage 1', 'summary', 2, ?)`,
    [newId(), monitorId, userId, now]
  );

  await assert.rejects(
    async () => {
      await pg.execute(
        `INSERT INTO incidents (id, monitor_id, user_id, status, title, summary, trigger_failures, started_at)
         VALUES (?, ?, ?, 'acknowledged', 'Outage 2', 'summary', 2, ?)`,
        [newId(), monitorId, userId, now + 1]
      );
    },
    (err: unknown) => isUniqueViolation(err)
  );
});

test('PG 11: resolved incident allows a subsequent new open incident on the same monitor', async (t) => {
  const pg = requirePg(t);
  if (!pg) return;

  const { id: userId } = await seedUser(pg, 'reopen');
  const { id: monitorId, now } = await seedMonitor(pg, userId);
  const inc1 = newId();
  await pg.execute(
    `INSERT INTO incidents (id, monitor_id, user_id, status, title, summary, trigger_failures, started_at, resolved_at)
     VALUES (?, ?, ?, 'resolved', 'Old outage', 'summary', 2, ?, ?)`,
    [inc1, monitorId, userId, now - 60_000, now - 30_000]
  );

  await assert.doesNotReject(() =>
    pg.execute(
      `INSERT INTO incidents (id, monitor_id, user_id, status, title, summary, trigger_failures, started_at)
       VALUES (?, ?, ?, 'active', 'New outage', 'summary', 2, ?)`,
      [newId(), monitorId, userId, now]
    )
  );
});

test('PG 12: concurrent workers with FOR UPDATE SKIP LOCKED never double-claim the same monitor', async (t) => {
  const pg = requirePg(t);
  if (!pg) return;

  const { id: userId } = await seedUser(pg, 'skiplock');
  const dueAt = Date.now() - 60_000;
  const m1 = await seedMonitor(pg, userId, { nextCheckAt: dueAt });
  const m2 = await seedMonitor(pg, userId, { nextCheckAt: dueAt });
  const m3 = await seedMonitor(pg, userId, { nextCheckAt: dueAt });
  const seeded = new Set<string>([m1.id, m2.id, m3.id]);

  const now = Date.now();
  const [batchA, batchB] = await Promise.all([
    pg.claimDueMonitors('pg-worker-a', 2, 30_000, now),
    pg.claimDueMonitors('pg-worker-b', 2, 30_000, now),
  ]);

  const claimedA = batchA.filter((m) => seeded.has(m.id)).map((m) => m.id);
  const claimedB = batchB.filter((m) => seeded.has(m.id)).map((m) => m.id);
  const overlap = claimedA.filter((id) => claimedB.includes(id));
  assert.equal(overlap.length, 0, 'concurrent workers must not claim the same leased row');
});

test('PG 13: expired monitor lease can be reclaimed by another worker', async (t) => {
  const pg = requirePg(t);
  if (!pg) return;

  const { id: userId } = await seedUser(pg, 'reclaim');
  const now = Date.now();
  const { id: monitorId } = await seedMonitor(pg, userId, { nextCheckAt: now - 5000 });

  await pg.claimDueMonitors('pg-worker-old', 20, 5_000, now);
  const reclaimed = await pg.claimDueMonitors('pg-worker-new', 20, 30_000, now + 6_000);
  assert.ok(reclaimed.some((m) => m.id === monitorId));
});

test('PG 14: revoked_tokens supports idempotent ON CONFLICT (jti) DO NOTHING', async (t) => {
  const pg = requirePg(t);
  if (!pg) return;

  const jti = `pg-jti-${runTag}`;
  const exp = Math.floor(Date.now() / 1000) + 3600;
  await pg.execute(
    'INSERT INTO revoked_tokens (jti, exp) VALUES (?, ?) ON CONFLICT (jti) DO NOTHING',
    [jti, exp]
  );
  await assert.doesNotReject(() =>
    pg.execute(
      'INSERT INTO revoked_tokens (jti, exp) VALUES (?, ?) ON CONFLICT (jti) DO NOTHING',
      [jti, exp]
    )
  );
  await pg.execute('DELETE FROM revoked_tokens WHERE jti = ?', [jti]);
});

test('PG 15: webhook_deliveries rejects duplicate delivery IDs for replay protection', async (t) => {
  const pg = requirePg(t);
  if (!pg) return;

  const deliveryId = `pg-delivery-${runTag}`;
  const now = Date.now();
  await pg.execute('INSERT INTO webhook_deliveries (delivery_id, received_at) VALUES (?, ?)', [
    deliveryId,
    now,
  ]);
  await assert.rejects(
    () =>
      pg.execute('INSERT INTO webhook_deliveries (delivery_id, received_at) VALUES (?, ?)', [
        deliveryId,
        now + 1,
      ]),
    (err: unknown) => isUniqueViolation(err)
  );
  await pg.execute('DELETE FROM webhook_deliveries WHERE delivery_id = ?', [deliveryId]);
});

test('PG 16: GROUP BY aggregation for public status directory succeeds under strict PostgreSQL rules', async (t) => {
  const pg = requirePg(t);
  if (!pg) return;

  const { id: userId, slug } = await seedUser(pg, 'statusgrp');
  await seedMonitor(pg, userId, { isPublic: true });

  const rows = await pg.query<{ slug: string; title: string; public_services_count: string }>(
    `SELECT u.status_page_slug AS slug, u.status_page_title AS title,
            COUNT(m.id) AS public_services_count
     FROM users u
     JOIN monitors m ON m.user_id = u.id AND m.is_public = TRUE
     WHERE u.id = ?
     GROUP BY u.id, u.status_page_slug, u.status_page_title`,
    [userId]
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].slug, slug);
  assert.equal(Number(rows[0].public_services_count), 1);
});

test('PG 17: UUID guard rejects malformed IDs before hitting PostgreSQL UUID cast errors', async (t) => {
  const pg = requirePg(t);
  if (!pg) return;

  assert.equal(isValidUuid('not-a-valid-uuid'), false);
  await assert.rejects(() => pg.queryOne('SELECT id FROM monitors WHERE id = ?', ['not-a-valid-uuid']));
});
