/**
 * Loop – Startup Configuration Unit Tests
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPlaceholderValue,
  parseAllowedOrigins,
  parsePort,
  resolveEmbeddedWorkerEnabled,
  validateStartupConfig,
} from './config';

test('config defaults embedded worker ON in development and OFF in production', () => {
  assert.equal(resolveEmbeddedWorkerEnabled({ NODE_ENV: 'development' }), true);
  assert.equal(resolveEmbeddedWorkerEnabled({ NODE_ENV: 'production' }), false);
  assert.equal(resolveEmbeddedWorkerEnabled({ NODE_ENV: 'production', ENABLE_EMBEDDED_WORKER: 'true' }), true);
  assert.equal(resolveEmbeddedWorkerEnabled({ NODE_ENV: 'development', ENABLE_EMBEDDED_WORKER: 'false' }), false);
  assert.throws(() => resolveEmbeddedWorkerEnabled({ ENABLE_EMBEDDED_WORKER: 'maybe' }));
});

test('config validates explicit ALLOWED_ORIGINS and rejects wildcards', () => {
  assert.deepEqual(
    parseAllowedOrigins('https://loop.example.com, https://status.example.com/', true),
    ['https://loop.example.com', 'https://status.example.com']
  );
  assert.deepEqual(parseAllowedOrigins('', true), []);
  assert.throws(() => parseAllowedOrigins('*', true), /Wildcard/);
  assert.throws(() => parseAllowedOrigins('*', false), /Wildcard/);
  assert.throws(() => parseAllowedOrigins('ftp://example.com', true), /Invalid origin protocol/);
  assert.throws(() => parseAllowedOrigins('not-a-url', true), /Invalid origin/);
});

test('config validates ports strictly', () => {
  assert.equal(parsePort(undefined, 3000, 'PORT'), 3000);
  assert.equal(parsePort('8080', 3000, 'PORT'), 8080);
  assert.throws(() => parsePort('0', 3000, 'PORT'));
  assert.throws(() => parsePort('70000', 3000, 'PORT'));
  assert.throws(() => parsePort('abc', 3000, 'PORT'));
});

test('production API validation refuses missing PostgreSQL, short JWT secrets, and placeholders', () => {
  assert.throws(
    () =>
      validateStartupConfig({
        NODE_ENV: 'production',
        JWT_SECRET: 'a'.repeat(40),
      }),
    /DATABASE_URL/
  );

  assert.throws(
    () =>
      validateStartupConfig({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://loop:strongpass@db:5432/loop_monitor',
        JWT_SECRET: 'short',
      }),
    /JWT_SECRET/
  );

  assert.throws(
    () =>
      validateStartupConfig({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://loop:strongpass@db:5432/loop_monitor',
        JWT_SECRET: 'CHANGE_ME_PRODUCTION_SECRET_VALUE_LONG_ENOUGH',
      }),
    /placeholder/
  );

  assert.throws(
    () =>
      validateStartupConfig({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://loop:CHANGE_ME_PG_PASS@db:5432/loop_monitor',
        JWT_SECRET: '9f8e7d6c5b4a3928172635445566778899aabbccddeeff00',
      }),
    /placeholder password/
  );

  assert.throws(
    () =>
      validateStartupConfig({
        NODE_ENV: 'production',
        PULSE_DB_CLIENT: 'sqlite',
        JWT_SECRET: '9f8e7d6c5b4a3928172635445566778899aabbccddeeff00',
      }),
    /DATABASE_URL/
  );
});

test('production API validation succeeds with valid PostgreSQL URI and strong JWT secret', () => {
  const cfg = validateStartupConfig(
    {
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://loop:s3cr3tHexValue99@postgres:5432/loop_monitor',
      JWT_SECRET: '9f8e7d6c5b4a3928172635445566778899aabbccddeeff00',
      ALLOWED_ORIGINS: 'https://loop.example.com',
      PORT: '3000',
    },
    'api'
  );
  assert.equal(cfg.isProduction, true);
  assert.equal(cfg.databaseDialect, 'postgres');
  assert.equal(cfg.enableEmbeddedWorker, false);
  assert.deepEqual(cfg.allowedOrigins, ['https://loop.example.com']);
});

test('production worker validation does not require JWT_SECRET and keeps embedded worker off', () => {
  const cfg = validateStartupConfig(
    {
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://loop:s3cr3tHexValue99@postgres:5432/loop_monitor',
      WORKER_METRICS_PORT: '9100',
    },
    'worker'
  );
  assert.equal(cfg.databaseDialect, 'postgres');
  assert.equal(cfg.workerMetricsPort, 9100);
  assert.equal(cfg.enableEmbeddedWorker, false);
});

test('isPlaceholderValue detects common template placeholders', () => {
  assert.equal(isPlaceholderValue('CHANGE_ME_LOCAL_PG_PASSWORD'), true);
  assert.equal(isPlaceholderValue('replace-with-real-secret'), true);
  assert.equal(isPlaceholderValue('a8f5f167f44f4964e6c998dee827110c'), false);
});
