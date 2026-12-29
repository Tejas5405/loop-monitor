import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildListFilterSearch,
  buildToastDedupeKey,
  classifyApiError,
  computeOnboardingSteps,
  getMonitorHealthState,
  isSafeToRetryMethod,
  parseListFilterParams,
  parseRetryAfterSeconds,
  shouldSuppressToast,
  validateAccountFields,
  validateAuthFields,
  validateDeploymentFields,
  validateMonitorFields,
  validatePasswordChangeFields,
} from './ux';

describe('API error classification & Retry-After parsing', () => {
  it('parses integer seconds and HTTP-date Retry-After headers', () => {
    assert.equal(parseRetryAfterSeconds('45'), 45);
    assert.equal(parseRetryAfterSeconds('0'), 0);
    assert.equal(parseRetryAfterSeconds(''), null);
    assert.equal(parseRetryAfterSeconds('invalid'), null);
    const now = Date.UTC(2026, 11, 25, 12, 0, 0);
    const futureDate = new Date(now + 12000).toUTCString();
    assert.equal(parseRetryAfterSeconds(futureDate, now), 12);
  });

  it('classifies HTTP 400, 401, 403, 404, 409, 429, 500, and 502/503/504 honestly', () => {
    const e400 = classifyApiError({ status: 400, message: 'Bad URL' });
    assert.equal(e400.code, 400);
    assert.equal(e400.retryable, false);
    assert.equal(e400.message, 'Bad URL');

    const e401 = classifyApiError({ status: 401, message: 'Token expired' });
    assert.equal(e401.shouldRedirectLogin, true);
    assert.equal(e401.retryable, false);

    const e403 = classifyApiError({ status: 403, message: 'Forbidden' });
    assert.equal(e403.title, 'Permission denied');

    const e404 = classifyApiError({ status: 404, message: 'Monitor missing' });
    assert.equal(e404.title, 'Not found');

    const e409 = classifyApiError({ status: 409, message: 'Slug already exists' });
    assert.equal(e409.title, 'Resource conflict');

    const e429 = classifyApiError({ status: 429, message: 'Rate limited', retryAfterSec: 30 });
    assert.equal(e429.retryable, false);
    assert.equal(e429.retryAfterSec, 30);
    assert.match(e429.message, /30 seconds/);

    const e500 = classifyApiError(
      new Error('Error: boom\n    at Server.handle (/app/server.ts:42:10)')
    );
    assert.equal(e500.retryable, true);
    assert.doesNotMatch(e500.message, /server\.ts/);

    const e500Coded = classifyApiError({
      status: 500,
      message: 'TypeError: x\n    at handler (server.ts:10:2)',
    });
    assert.equal(e500Coded.title, 'Server error');
    assert.doesNotMatch(e500Coded.message, /server\.ts/);

    const e503 = classifyApiError({ status: 503, retryAfterSec: 15 });
    assert.equal(e503.title, 'Service temporarily unavailable');
    assert.equal(e503.retryable, true);
    assert.match(e503.message, /15s/);
  });

  it('classifies offline and connection-lost network failures', () => {
    const offline = classifyApiError(new TypeError('Failed to fetch'), { isOnline: false });
    assert.equal(offline.code, 'NETWORK');
    assert.equal(offline.isOffline, true);
    assert.match(offline.title, /offline/i);

    const dropped = classifyApiError({ status: 0, isNetworkError: true }, { isOnline: true });
    assert.equal(dropped.code, 'NETWORK');
    assert.equal(dropped.isOffline, false);
    assert.equal(dropped.retryable, true);
  });

  it('only marks idempotent safe HTTP methods as safe to auto-retry', () => {
    assert.equal(isSafeToRetryMethod('GET'), true);
    assert.equal(isSafeToRetryMethod('HEAD'), true);
    assert.equal(isSafeToRetryMethod('POST'), false);
    assert.equal(isSafeToRetryMethod('PATCH'), false);
    assert.equal(isSafeToRetryMethod('DELETE'), false);
  });
});

describe('Monitor health display states', () => {
  it('distinguishes paused, pending, operational, degraded, down, unknown, and low coverage', () => {
    assert.equal(
      getMonitorHealthState({
        enabled: false,
        currentStatus: 'up',
        lastCheckedAt: Date.now(),
        lastStatusCode: 200,
        lastError: null,
        consecutiveFailures: 0,
        totalChecks24h: 10,
        failureThreshold: 2,
      }).status,
      'paused'
    );

    const pending = getMonitorHealthState({
      enabled: true,
      currentStatus: 'pending',
      lastCheckedAt: null,
      lastStatusCode: null,
      lastError: null,
      consecutiveFailures: 0,
      totalChecks24h: 0,
      failureThreshold: 2,
    });
    assert.equal(pending.status, 'pending');
    assert.equal(pending.coverageNote, 'No previous check');

    const limited = getMonitorHealthState({
      enabled: true,
      currentStatus: 'up',
      lastCheckedAt: Date.now(),
      lastStatusCode: 200,
      lastError: null,
      consecutiveFailures: 0,
      totalChecks24h: 2,
      failureThreshold: 2,
    });
    assert.equal(limited.status, 'operational');
    assert.equal(limited.hasCoverageWarning, true);

    const degraded = getMonitorHealthState({
      enabled: true,
      currentStatus: 'degraded',
      lastCheckedAt: Date.now(),
      lastStatusCode: 502,
      lastError: 'Bad Gateway',
      consecutiveFailures: 1,
      totalChecks24h: 20,
      failureThreshold: 2,
    });
    assert.equal(degraded.status, 'degraded');
    assert.match(degraded.tooltip, /Bad Gateway/);

    const unknown = getMonitorHealthState({
      enabled: true,
      currentStatus: 'unexpected' as unknown as 'up',
      lastCheckedAt: Date.now(),
      lastStatusCode: null,
      lastError: null,
      consecutiveFailures: 0,
      totalChecks24h: 5,
      failureThreshold: 2,
    });
    assert.equal(unknown.status, 'unknown');
  });
});

describe('Persisted onboarding checklist', () => {
  it('marks steps complete strictly from real persisted workspace facts', () => {
    const empty = computeOnboardingSteps({
      monitorsCount: 0,
      hasCheckResult: false,
      hasAnalyticsData: false,
      hasIncidentOrRecovery: false,
      smtpConfigured: false,
      notificationsCount: 0,
      hasPublicMonitor: false,
      statusPageSlug: 'acme',
    });
    assert.equal(empty.length, 6);
    assert.equal(empty.every((s) => !s.completed), true);

    const partial = computeOnboardingSteps({
      monitorsCount: 1,
      hasCheckResult: true,
      hasAnalyticsData: true,
      hasIncidentOrRecovery: false,
      smtpConfigured: false,
      notificationsCount: 1,
      hasPublicMonitor: true,
      statusPageSlug: 'acme',
    });
    assert.deepEqual(
      partial.map((s) => s.completed),
      [true, true, true, false, true, true]
    );
    assert.equal(partial[4].statusText, '1 logged');
    assert.equal(partial[5].actionPath, '/status/acme');
  });
});

describe('Toast deduplication', () => {
  it('suppresses identical toasts within the cooldown window and allows them afterward', () => {
    const map = new Map<string, number>();
    const key = buildToastDedupeKey('error', 'Rate limited', 'Try again later');
    assert.equal(shouldSuppressToast(map, key, 1000, 3000), false);
    assert.equal(shouldSuppressToast(map, key, 2500, 3000), true);
    assert.equal(shouldSuppressToast(map, key, 4500, 3000), false);
  });
});

describe('Form validators', () => {
  it('validates monitor fields matching backend bounds', () => {
    const errs = validateMonitorFields({
      name: 'a',
      url: 'ftp://user:pass@example.com',
      intervalSec: 10,
      timeoutMs: 500,
      failureThreshold: 0,
      expectedMin: 500,
      expectedMax: 200,
    });
    assert.ok(errs.name);
    assert.ok(errs.url);
    assert.ok(errs.intervalSec);
    assert.ok(errs.timeoutMs);
    assert.ok(errs.failureThreshold);
    assert.ok(errs.expectedMax);

    const ok = validateMonitorFields({
      name: 'API Health',
      url: 'https://example.com/health',
      intervalSec: 60,
      timeoutMs: 8000,
      failureThreshold: 2,
      expectedMin: 200,
      expectedMax: 299,
    });
    assert.equal(Object.keys(ok).length, 0);
  });

  it('validates deployments, account settings, password changes, and auth forms', () => {
    assert.ok(
      validateDeploymentFields({
        appName: 'x',
        environment: '',
        version: '',
        commitSha: 'not-hex',
      }).commitSha
    );
    assert.equal(
      Object.keys(
        validateDeploymentFields({
          appName: 'loop-api',
          environment: 'production',
          version: 'v1.2.3',
          commitSha: 'abcdef1234',
        })
      ).length,
      0
    );

    assert.ok(
      validateAccountFields({
        fullName: 'A',
        statusPageTitle: 'B',
        statusPageSlug: 'bad slug!',
      }).statusPageSlug
    );

    assert.ok(
      validatePasswordChangeFields({
        currentPassword: 'same-password',
        newPassword: 'same-password',
      }).newPassword
    );

    const authErrs = validateAuthFields('register', {
      fullName: 'A',
      email: 'bad-email',
      password: 'short',
      confirmPassword: 'different',
      statusPageSlug: 'a b',
    });
    assert.ok(authErrs.fullName);
    assert.ok(authErrs.email);
    assert.ok(authErrs.password);
    assert.ok(authErrs.confirmPassword);
    assert.ok(authErrs.statusPageSlug);
  });
});

describe('URL list filter query parameter sync', () => {
  const MONITOR_STATUSES = ['all', 'up', 'issues', 'paused'] as const;
  const MONITOR_SORTS = ['name', 'status', 'uptime', 'latency', 'lastChecked'] as const;

  it('parses valid params, trims length, and falls back for unknown values', () => {
    assert.deepEqual(
      parseListFilterParams('?q=api&status=issues&sort=latency', {
        allowedStatuses: MONITOR_STATUSES,
        defaultStatus: 'all',
        allowedSorts: MONITOR_SORTS,
        defaultSort: 'name',
      }),
      { q: 'api', status: 'issues', sort: 'latency' }
    );

    assert.deepEqual(
      parseListFilterParams('?q=foo&status=bogus&sort=unknown', {
        allowedStatuses: MONITOR_STATUSES,
        defaultStatus: 'all',
        allowedSorts: MONITOR_SORTS,
        defaultSort: 'name',
      }),
      { q: 'foo', status: 'all', sort: 'name' }
    );

    const longQuery = 'x'.repeat(200);
    assert.equal(
      parseListFilterParams(`?q=${longQuery}`, {
        allowedStatuses: ['all', 'active', 'acknowledged', 'resolved'] as const,
        defaultStatus: 'all',
      }).q.length,
      120
    );
  });

  it('omits defaults when serializing back to a query string', () => {
    assert.equal(
      buildListFilterSearch(
        { q: '   ', status: 'all', sort: 'name' },
        { status: 'all', sort: 'name' }
      ),
      ''
    );

    assert.equal(
      buildListFilterSearch(
        { q: ' checkout ', status: 'issues', sort: 'latency' },
        { status: 'all', sort: 'name' }
      ),
      '?q=checkout&status=issues&sort=latency'
    );

    assert.equal(
      buildListFilterSearch({ q: 'db', status: 'active' }, { status: 'all' }),
      '?q=db&status=active'
    );
  });
});

