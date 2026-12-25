import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createAccessToken,
  hashPassword,
  sanitizeSlug,
  verifyAccessToken,
  verifyPassword,
} from './auth';

test('hashes passwords with unique per-user salts and verifies correctly', () => {
  const h1 = hashPassword('CorrectHorseBatteryStaple!');
  const h2 = hashPassword('CorrectHorseBatteryStaple!');

  assert.notEqual(h1, h2, 'Expected unique salts for identical passwords');
  assert.equal(verifyPassword('CorrectHorseBatteryStaple!', h1), true);
  assert.equal(verifyPassword('WrongPassword', h1), false);
  assert.equal(verifyPassword('test', 'malformed-hash'), false);
});

test('creates, verifies, rejects tampering, and rejects expired access tokens', () => {
  const secret = 'test-signing-secret-at-least-32-chars-long';
  const nowSec = 1_700_000_000;
  const { token, payload } = createAccessToken(
    { id: 'u-123', email: 'eng@loop.dev', role: 'user' },
    secret,
    3600,
    nowSec
  );

  const verified = verifyAccessToken(token, secret, nowSec + 100);
  assert.ok(verified);
  assert.equal(verified.sub, 'u-123');
  assert.equal(verified.email, 'eng@loop.dev');
  assert.equal(verified.jti, payload.jti);

  // Wrong secret rejected
  assert.equal(verifyAccessToken(token, 'wrong-secret-0123456789abcdef', nowSec + 10), null);

  // Expired token rejected
  assert.equal(verifyAccessToken(token, secret, nowSec + 3601), null);

  // Tampered payload rejected
  const [h, , s] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ ...payload, role: 'admin' })).toString('base64url');
  assert.equal(verifyAccessToken(`${h}.${forged}.${s}`, secret, nowSec + 10), null);
});

test('sanitizes public status page slugs', () => {
  assert.equal(sanitizeSlug('  My Core Platform! '), 'my-core-platform');
  assert.equal(sanitizeSlug('API___v2/Prod'), 'api-v2-prod');
});
