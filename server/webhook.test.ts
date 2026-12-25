import test from 'node:test';
import assert from 'node:assert/strict';
import { computeWebhookSignature, verifyWebhookRequest } from './webhook';

const SECRET = 'whsec_test_secret_1234567890';
const PAYLOAD = JSON.stringify({ appName: 'loop-api', version: 'v1.2.3', commitSha: 'abcdef1' });

test('accepts valid HMAC-SHA256 timestamped webhook delivery', () => {
  const nowMs = 1_700_000_000_000;
  const ts = String(Math.floor(nowMs / 1000));
  const sig = computeWebhookSignature(SECRET, `${ts}.${PAYLOAD}`);

  const result = verifyWebhookRequest({
    secret: SECRET,
    rawBody: PAYLOAD,
    signatureHeader: sig,
    timestampHeader: ts,
    deliveryId: 'delivery-uuid-12345',
    isDeliverySeen: () => false,
    nowMs,
  });
  assert.equal(result.valid, true);
  assert.equal(result.statusCode, 200);
});

test('rejects invalid signature', () => {
  const nowMs = 1_700_000_000_000;
  const ts = String(Math.floor(nowMs / 1000));
  const badSig = 'sha256=' + '0'.repeat(64);

  const result = verifyWebhookRequest({
    secret: SECRET,
    rawBody: PAYLOAD,
    signatureHeader: badSig,
    timestampHeader: ts,
    deliveryId: 'delivery-uuid-12345',
    isDeliverySeen: () => false,
    nowMs,
  });
  assert.equal(result.valid, false);
  assert.equal(result.statusCode, 401);
});

test('rejects stale webhook timestamps outside replay window', () => {
  const nowMs = 1_700_000_000_000;
  const oldTs = String(Math.floor(nowMs / 1000) - 600);
  const sig = computeWebhookSignature(SECRET, `${oldTs}.${PAYLOAD}`);

  const result = verifyWebhookRequest({
    secret: SECRET,
    rawBody: PAYLOAD,
    signatureHeader: sig,
    timestampHeader: oldTs,
    deliveryId: 'delivery-uuid-stale',
    isDeliverySeen: () => false,
    nowMs,
  });
  assert.equal(result.valid, false);
  assert.equal(result.statusCode, 401);
});

test('rejects replayed delivery IDs', () => {
  const nowMs = 1_700_000_000_000;
  const ts = String(Math.floor(nowMs / 1000));
  const sig = computeWebhookSignature(SECRET, `${ts}.${PAYLOAD}`);

  const result = verifyWebhookRequest({
    secret: SECRET,
    rawBody: PAYLOAD,
    signatureHeader: sig,
    timestampHeader: ts,
    deliveryId: 'delivery-already-seen',
    isDeliverySeen: (id) => id === 'delivery-already-seen',
    nowMs,
  });
  assert.equal(result.valid, false);
  assert.equal(result.statusCode, 409);
});
