import test, { after, before, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { redactLogData, logStructured } from './metrics';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loop-sec-test-'));
const tempDbPath = path.join(tempDir, 'loop-security-test.sqlite');

process.env.NODE_ENV = 'test';
delete process.env.DATABASE_URL;
process.env.PULSE_DB_CLIENT = 'sqlite';
process.env.PULSE_DB_PATH = tempDbPath;
process.env.ENABLE_EMBEDDED_WORKER = 'false';
process.env.JWT_SECRET = 'loop-security-test-signing-secret-32chars';

let server: http.Server;
let baseUrl = '';
let closeDbFn: () => Promise<void>;

async function requestJson(
  urlPath: string,
  init: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  } = {}
): Promise<{ status: number; headers: http.IncomingHttpHeaders; text: string; json: Record<string, unknown> | null }> {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: init.method ?? 'GET',
    headers: init.headers,
    body: init.body,
  });
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    json = null;
  }
  const headers: http.IncomingHttpHeaders = {};
  res.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });
  return { status: res.status, headers, text, json };
}

before(async () => {
  const dbMod = await import('./db');
  closeDbFn = dbMod.closeDb;
  await dbMod.initDb();

  const serverMod = await import('../server');
  const { app } = serverMod.createApp({
    enableEmbeddedWorker: false,
    registerTestRoutes: (expressApp) => {
      expressApp.get(
        '/api/_test/throw-async',
        serverMod.asyncHandler(async () => {
          throw new Error(
            'SQLITE_ERROR: near "/app/applet/server/db-sqlite.ts": syntax error\n    at Object.<anonymous> (/app/applet/server.ts:999:12)'
          );
        })
      );
      expressApp.get('/api/_test/throw-sync', () => {
        throw new Error('PG_CONN postgres://admin:supersecret@10.0.1.4:5432/loopdb failed');
      });
    },
  });

  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (closeDbFn) {
    await closeDbFn();
  }
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('Phase 8B security & information disclosure hardening', () => {
  test('centralized 500 error handler strips SQL, file paths, credentials, and stack traces', async () => {
    for (const route of ['/api/_test/throw-async', '/api/_test/throw-sync']) {
      const res = await requestJson(route);
      assert.equal(res.status, 500);
      assert.ok(res.json);
      assert.equal(res.json.error, 'Something went wrong. Please try again.');
      assert.equal(typeof res.json.requestId, 'string');
      assert.ok((res.json.requestId as string).length >= 8);
      assert.equal(res.json.requestId, res.headers['x-request-id']);
      assert.doesNotMatch(res.text, /SQLITE_ERROR|db-sqlite|server\.ts|supersecret|postgres:\/\/|at Object/i);
    }
  });

  test('malformed JSON body returns safe 400 payload without SyntaxError details', async () => {
    const res = await requestJson('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"email": "broken',
    });
    assert.equal(res.status, 400);
    assert.ok(res.json);
    assert.equal(res.json.error, 'Malformed JSON request body.');
    assert.equal(typeof res.json.requestId, 'string');
    assert.doesNotMatch(res.text, /SyntaxError|Unexpected end|JSON\.parse/i);
  });

  test('health readiness and unknown API endpoints do not disclose dialect, workerId, or queueProvider', async () => {
    const ready = await requestJson('/api/health/ready');
    assert.equal(ready.status, 200);
    assert.ok(ready.json);
    assert.equal(ready.json.status, 'ready');
    assert.equal(ready.json.database, 'connected');
    assert.equal('dialect' in ready.json, false);
    assert.doesNotMatch(ready.text, /sql-lease-queue|sqlite|postgres|workerId/i);

    const missing = await requestJson('/api/does-not-exist');
    assert.equal(missing.status, 404);
    assert.equal(missing.json?.error, 'API endpoint not found.');
    assert.equal(typeof missing.json?.requestId, 'string');
    assert.equal(ready.headers['x-powered-by'], undefined);
    assert.equal(ready.headers['x-content-type-options'], 'nosniff');
  });

  test('enforces authentication, strict account isolation (IDOR), Cache-Control, SSRF blocks, and public status scrubbing', async () => {
    // Unauthenticated access denied
    for (const protectedPath of ['/api/monitors', '/api/incidents', '/api/notifications', '/api/auth/me']) {
      const unauth = await requestJson(protectedPath);
      assert.equal(unauth.status, 401);
    }

    // Register User A with an active monitor and public status slug
    const regA = await requestJson('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Owner Alpha',
        email: 'owner-alpha@example.com',
        password: 'StrongPassword123!',
        statusPageTitle: 'Alpha Status',
        statusPageSlug: 'alpha-status',
      }),
    });
    assert.equal(regA.status, 201);
    assert.match(String(regA.headers['cache-control'] ?? ''), /no-store/i);
    const tokenA = String(regA.json?.token);
    const authA = { Authorization: `Bearer ${tokenA}`, 'Content-Type': 'application/json' };

    const meRes = await requestJson('/api/auth/me', { headers: { Authorization: `Bearer ${tokenA}` } });
    assert.equal(meRes.status, 200);
    assert.match(String(meRes.headers['cache-control'] ?? ''), /no-store/i);

    // Register User B
    const regB = await requestJson('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Owner Beta',
        email: 'owner-beta@example.com',
        password: 'StrongPassword456!',
        statusPageTitle: 'Beta Status',
        statusPageSlug: 'beta-status',
      }),
    });
    assert.equal(regB.status, 201);
    const tokenB = String(regB.json?.token);
    const authB = { Authorization: `Bearer ${tokenB}`, 'Content-Type': 'application/json' };

    // Insert a monitor & incident directly into DB for User A so no external network probe is needed
    const { generateId, getDb } = await import('./db');
    const db = getDb();
    const userARow = await db.queryOne<{ id: string }>('SELECT id FROM users WHERE email = ?', [
      'owner-alpha@example.com',
    ]);
    assert.ok(userARow);

    const monitorId = generateId();
    const incidentId = generateId();
    const notificationId = generateId();
    const now = Date.now();

    await db.execute(
      `INSERT INTO monitors (id, user_id, name, url, service_type, http_method, interval_sec, timeout_ms, expected_status_min, expected_status_max, failure_threshold, enabled, is_public, current_status, last_checked_at, last_status_code, last_latency_ms, last_error, consecutive_failures, next_check_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        monitorId,
        userARow.id,
        'Secret Target API',
        'https://internal-secret-target.example.com/private-health?token=topsecret',
        'api',
        'GET',
        60,
        5000,
        200,
        299,
        2,
        1,
        1,
        'down',
        now,
        502,
        420,
        'Upstream socket detail should not leak publicly',
        2,
        now + 60_000,
        now,
        now,
      ]
    );

    await db.execute(
      `INSERT INTO incidents (id, user_id, monitor_id, status, title, summary, trigger_failures, started_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        incidentId,
        userARow.id,
        monitorId,
        'active',
        'Secret Target API outage',
        'Consecutive failures exceeded threshold',
        2,
        now,
      ]
    );

    await db.execute(
      `INSERT INTO notifications (id, user_id, monitor_id, incident_id, event_type, recipient_email, subject, body, delivery_status, attempts, error_message, created_at, last_attempt_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        notificationId,
        userARow.id,
        monitorId,
        incidentId,
        'incident_opened',
        'owner-alpha@example.com',
        'Alert',
        'Alert body',
        'failed',
        1,
        'Email delivery failed. Please retry shortly.',
        now,
        now,
      ]
    );

    // Cross-tenant IDOR checks: User B gets 404 on all User A resources
    assert.equal((await requestJson(`/api/monitors/${monitorId}`, { headers: authB })).status, 404);
    assert.equal(
      (
        await requestJson(`/api/monitors/${monitorId}`, {
          method: 'PATCH',
          headers: authB,
          body: JSON.stringify({ name: 'Hijacked' }),
        })
      ).status,
      404
    );
    assert.equal((await requestJson(`/api/monitors/${monitorId}`, { method: 'DELETE', headers: authB })).status, 404);
    assert.equal((await requestJson(`/api/monitors/${monitorId}/check`, { method: 'POST', headers: authB })).status, 404);
    assert.equal((await requestJson(`/api/incidents/${incidentId}`, { headers: authB })).status, 404);
    assert.equal(
      (
        await requestJson(`/api/incidents/${incidentId}`, {
          method: 'PATCH',
          headers: authB,
          body: JSON.stringify({ action: 'resolve' }),
        })
      ).status,
      404
    );
    assert.equal(
      (await requestJson(`/api/notifications/${notificationId}/retry`, { method: 'POST', headers: authB })).status,
      404
    );
    assert.equal((await requestJson('/api/monitors/not-a-uuid', { headers: authA })).status, 404);

    // SSRF target blocking
    for (const ssrfUrl of [
      'http://127.0.0.1:8080/health',
      'http://169.254.169.254/latest/meta-data/',
      'file:///etc/passwd',
    ]) {
      const validateRes = await requestJson('/api/monitors/validate-url', {
        method: 'POST',
        headers: authA,
        body: JSON.stringify({ url: ssrfUrl }),
      });
      assert.ok(validateRes.status === 200 || validateRes.status === 400);
      if (validateRes.status === 200) {
        assert.equal(validateRes.json?.valid, false);
      }

      const createRes = await requestJson('/api/monitors', {
        method: 'POST',
        headers: authA,
        body: JSON.stringify({ name: 'SSRF Attempt', url: ssrfUrl }),
      });
      assert.equal(createRes.status, 400);
    }

    // Public status page strictly scrubs URLs, errors, emails, and secrets
    const pubRes = await requestJson('/api/status/alpha-status');
    assert.equal(pubRes.status, 200);
    assert.doesNotMatch(
      pubRes.text,
      /internal-secret-target|topsecret|owner-alpha@example\.com|Upstream socket detail|webhookSecret|password_hash|resolvedIp/i
    );
    assert.match(pubRes.text, /Secret Target API/);

    // Unknown webhook slug must not disclose whether global secret env var is set
    const hookRes = await requestJson('/api/webhooks/github', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: 'missing-workspace', appName: 'api', version: 'v1' }),
    });
    assert.equal(hookRes.status, 401);
    assert.equal(hookRes.json?.error, 'Webhook verification failed.');
    assert.doesNotMatch(hookRes.text, /not configured on the server|GITHUB_WEBHOOK_SECRET/i);
  });

  test('structured logger redacts passwords, Bearer JWTs, secrets, cookies, and database URI passwords', () => {
    const scrubbed = redactLogData({
      password: 'plain-password',
      webhookSecret: 'whsec_12345',
      headers: {
        authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig',
        cookie: 'session=abc',
      },
      note: 'Authorization Bearer abc.def.ghi failed on postgres://loopuser:p@ssw0rd@db.internal:5432/loop',
    }) as Record<string, unknown>;

    assert.equal(scrubbed.password, '[REDACTED]');
    assert.equal(scrubbed.webhookSecret, '[REDACTED]');
    assert.deepEqual(scrubbed.headers, { authorization: '[REDACTED]', cookie: '[REDACTED]' });
    assert.doesNotMatch(String(scrubbed.note), /abc\.def\.ghi|p@ssw0rd/);

    const loggedLines: string[] = [];
    const origLog = console.log;
    console.log = (msg: string) => loggedLines.push(msg);
    try {
      logStructured('info', 'loop-api', 'test_redaction', {
        token: 'jwt-secret-value',
        safeField: 'visible',
      });
    } finally {
      console.log = origLog;
    }
    assert.equal(loggedLines.length, 1);
    assert.doesNotMatch(loggedLines[0], /jwt-secret-value/);
    assert.match(loggedLines[0], /\[REDACTED\]/);
  });

  test('customer-facing UI source contains zero internal filenames, env var names, or infra details', () => {
    const srcRoot = path.resolve(process.cwd(), 'src');
    const forbiddenPatterns = [
      /server\/auth\.ts|server\/ssrf\.ts|server\/worker-main\.ts/,
      /\bmigrations\/|\binfrastructure\//,
      /(?<!VITE_)GOOGLE_CLIENT_ID|GITHUB_WEBHOOK_SECRET|SMTP_HOST|POSTGRES_PASSWORD/,
      /sql-lease-queue|PostgreSQL 16|Nodemailer|ECS Fargate|npm run doctor|\/api\/openapi\.json/,
    ];

    function walk(dir: string): string[] {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      const files: string[] = [];
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          files.push(...walk(full));
        } else if (
          /\.(ts|tsx)$/.test(entry.name) &&
          !entry.name.endsWith('.test.ts') &&
          !entry.name.endsWith('.test.tsx')
        ) {
          files.push(full);
        }
      }
      return files;
    }

    for (const filePath of walk(srcRoot)) {
      const content = fs.readFileSync(filePath, 'utf8');
      for (const re of forbiddenPatterns) {
        assert.equal(
          re.test(content),
          false,
          `Disclosed internal reference matching ${re} found in ${path.relative(process.cwd(), filePath)}`
        );
      }
    }
  });
});
