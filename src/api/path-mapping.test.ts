import test from 'node:test';
import assert from 'node:assert/strict';

test('maps frontend check endpoints to the actual /api/v1/checks routes', async () => {
  (globalThis as any).sessionStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  };

  const { normalizePath } = await import('../api');

  assert.equal(normalizePath('/api/monitors/123/check'), '/api/v1/checks/123/run');
  assert.equal(normalizePath('/api/monitors/123/checks'), '/api/v1/checks/123/results');
  assert.equal(normalizePath('/api/analytics/monitors/123/uptime'), '/api/v1/analytics/123/uptime');
  assert.equal(normalizePath('/api/monitors/123'), '/api/v1/monitors/123');
  assert.equal(normalizePath('/api/incidents/45'), '/api/v1/incidents/45');
});
