#!/usr/bin/env node
/**
 * Loop – Live Stack Smoke Verification (`npm run smoke`)
 *
 * Verifies a running Loop instance (default http://localhost:3000):
 * 1. Frontend SPA returns HTML 200
 * 2. /api/health and /api/health/ready report healthy & connected database
 * 3. /api/openapi.json returns valid OpenAPI JSON
 * 4. /metrics is blocked on the public proxy when SMOKE_EXPECT_METRICS_PRIVATE !== 'false'
 * 5. Auth register -> create monitor -> list monitors -> SSRF block check -> logout revocation
 *
 * Never prints bearer tokens, passwords, or secrets.
 */
import crypto from 'node:crypto';

const BASE_URL = (process.env.SMOKE_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
const EXPECT_METRICS_PRIVATE = process.env.SMOKE_EXPECT_METRICS_PRIVATE !== 'false';

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function main() {
  console.log(`Running Loop smoke checks against ${BASE_URL}`);

  // 1. Frontend HTML
  const home = await fetch(`${BASE_URL}/`);
  assert(home.ok, `GET / returned HTTP ${home.status}`);
  const html = await home.text();
  assert(html.includes('<div id="root">'), 'Frontend HTML missing React #root mount node');
  console.log('[PASS] Frontend SPA served');

  // 2. Health & Readiness
  const health = await fetch(`${BASE_URL}/api/health`);
  assert(health.ok, `GET /api/health returned HTTP ${health.status}`);
  const healthJson = await health.json();
  assert(healthJson.status === 'ok', 'Unexpected /api/health payload');
  console.log('[PASS] GET /api/health OK');

  const ready = await fetch(`${BASE_URL}/api/health/ready`);
  assert(ready.ok, `GET /api/health/ready returned HTTP ${ready.status}`);
  const readyJson = await ready.json();
  assert(readyJson.status === 'ready' && readyJson.database === 'connected', 'API readiness check failed');
  console.log(`[PASS] GET /api/health/ready OK (database=${readyJson.database}, workerMode=${readyJson.worker?.mode ?? 'unknown'})`);

  // 3. OpenAPI
  const openapi = await fetch(`${BASE_URL}/api/openapi.json`);
  assert(openapi.ok, `GET /api/openapi.json returned HTTP ${openapi.status}`);
  const spec = await openapi.json();
  assert(Boolean(spec.openapi), 'OpenAPI response missing version field');
  console.log('[PASS] GET /api/openapi.json OK');

  // 4. Internal /metrics exposure check
  const metricsRes = await fetch(`${BASE_URL}/metrics`);
  if (EXPECT_METRICS_PRIVATE) {
    assert(
      metricsRes.status === 404 || metricsRes.status === 403,
      `Expected /metrics to be blocked publicly (404/403), got ${metricsRes.status}`
    );
    console.log(`[PASS] Public /metrics blocked (HTTP ${metricsRes.status})`);
  } else {
    assert(metricsRes.ok, `Expected /metrics 200 in direct API mode, got ${metricsRes.status}`);
    console.log('[PASS] Direct /metrics accessible');
  }

  // 5. Auth + Monitor lifecycle + SSRF protection
  const runTag = crypto.randomBytes(4).toString('hex');
  const email = `smoke-${runTag}@example.test`;
  const tempPassword = `Smk!${crypto.randomBytes(8).toString('hex')}`;
  let token = '';
  let monitorId = '';

  try {
    const reg = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: tempPassword,
        fullName: 'Smoke Check User',
      }),
    });
    assert(reg.status === 201, `POST /api/auth/register returned HTTP ${reg.status}`);
    const regJson = await reg.json();
    token = regJson.token || '';
    assert(Boolean(token), 'Registration did not return a bearer token');
    console.log('[PASS] Account registration OK');

    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    // Confirm SSRF blocks loopback metadata address
    const ssrfRes = await fetch(`${BASE_URL}/api/monitors/validate-url`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ url: 'http://169.254.169.254/latest/meta-data/' }),
    });
    const ssrfJson = await ssrfRes.json().catch(() => ({}));
    assert(ssrfRes.ok === false || ssrfJson.valid === false, 'SSRF validator unexpectedly allowed metadata IP');
    console.log('[PASS] SSRF protection blocked cloud metadata IP');

    // Create and clean up a real HTTPS monitor
    const createRes = await fetch(`${BASE_URL}/api/monitors`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: `Smoke Monitor ${runTag}`,
        url: 'https://example.com/',
        serviceType: 'https',
        httpMethod: 'GET',
        intervalSec: 60,
        timeoutMs: 5000,
        expectedStatusMin: 200,
        expectedStatusMax: 299,
        failureThreshold: 2,
        isPublic: false,
      }),
    });
    assert(createRes.status === 201, `POST /api/monitors returned HTTP ${createRes.status}`);
    const createJson = await createRes.json();
    monitorId = createJson.monitor?.id || createJson.id || '';
    assert(Boolean(monitorId), 'Created monitor response missing id');
    console.log('[PASS] Monitor creation & persistence OK');

    const listRes = await fetch(`${BASE_URL}/api/monitors`, { headers: authHeaders });
    assert(listRes.ok, `GET /api/monitors returned HTTP ${listRes.status}`);
    const listJson = await listRes.json();
    const monitors = Array.isArray(listJson) ? listJson : listJson.monitors || [];
    assert(monitors.some((m) => m.id === monitorId), 'Created monitor missing from GET /api/monitors');
    console.log('[PASS] Monitor read-back verified');

    // Delete temporary monitor before exiting
    await fetch(`${BASE_URL}/api/monitors/${monitorId}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    monitorId = '';

    // Logout & verify token revocation
    const logoutRes = await fetch(`${BASE_URL}/api/auth/logout`, {
      method: 'POST',
      headers: authHeaders,
    });
    assert(logoutRes.ok, `POST /api/auth/logout returned HTTP ${logoutRes.status}`);
    const meAfter = await fetch(`${BASE_URL}/api/auth/me`, { headers: authHeaders });
    assert(meAfter.status === 401, `Expected revoked token to return 401, got ${meAfter.status}`);
    console.log('[PASS] Logout & token revocation verified');
  } finally {
    if (token && monitorId) {
      await fetch(`${BASE_URL}/api/monitors/${monitorId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  }

  console.log('\nAll Loop smoke checks passed.');
}

main().catch((err) => {
  console.error(`[FAIL] Smoke check failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
