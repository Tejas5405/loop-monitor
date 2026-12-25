/**
 * Loop – GitHub Actions Deployment Webhook Verification
 * Implements HMAC-SHA256 verification, timestamp skew checks, and replay protection.
 */
import crypto from 'node:crypto';

export interface WebhookVerificationInput {
  secret: string;
  rawBody: string;
  signatureHeader: string | undefined;
  timestampHeader: string | undefined;
  deliveryId: string | undefined;
  isDeliverySeen: (id: string) => boolean;
  nowMs?: number;
  maxAgeSec?: number;
}

export interface WebhookVerificationResult {
  valid: boolean;
  statusCode: number;
  reason?: string;
}

export function computeWebhookSignature(secret: string, rawBody: string): string {
  const digest = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  return `sha256=${digest}`;
}

export function verifyWebhookRequest(
  input: WebhookVerificationInput
): WebhookVerificationResult {
  const {
    secret,
    rawBody,
    signatureHeader,
    timestampHeader,
    deliveryId,
    isDeliverySeen,
    nowMs = Date.now(),
    maxAgeSec = 300,
  } = input;

  if (!secret) {
    return {
      valid: false,
      statusCode: 503,
      reason: 'Webhook signing secret is not configured on the server.',
    };
  }

  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return {
      valid: false,
      statusCode: 401,
      reason: 'Missing or malformed X-Loop-Signature-256 / X-Hub-Signature-256 header.',
    };
  }

  if (!timestampHeader) {
    return {
      valid: false,
      statusCode: 401,
      reason: 'Missing X-Loop-Timestamp header required for replay protection.',
    };
  }

  const timestampSec = Number(timestampHeader);
  if (!Number.isFinite(timestampSec) || timestampSec <= 0) {
    return {
      valid: false,
      statusCode: 401,
      reason: 'Invalid X-Loop-Timestamp header.',
    };
  }

  const nowSec = Math.floor(nowMs / 1000);
  if (Math.abs(nowSec - timestampSec) > maxAgeSec) {
    return {
      valid: false,
      statusCode: 401,
      reason: `Webhook timestamp outside acceptable window (±${maxAgeSec}s).`,
    };
  }

  if (!deliveryId || deliveryId.trim().length < 6) {
    return {
      valid: false,
      statusCode: 400,
      reason: 'Missing or invalid X-Loop-Delivery / X-GitHub-Delivery header.',
    };
  }

  if (isDeliverySeen(deliveryId)) {
    return {
      valid: false,
      statusCode: 409,
      reason: 'Duplicate delivery ID rejected (replay protection).',
    };
  }

  const expectedSig = computeWebhookSignature(secret, `${timestampHeader}.${rawBody}`);
  const fallbackGitHubSig = computeWebhookSignature(secret, rawBody);

  const providedBuf = Buffer.from(signatureHeader);
  const expectedBuf = Buffer.from(expectedSig);
  const fallbackBuf = Buffer.from(fallbackGitHubSig);

  const matchesTimestamped =
    providedBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(providedBuf, expectedBuf);
  const matchesPlain =
    providedBuf.length === fallbackBuf.length &&
    crypto.timingSafeEqual(providedBuf, fallbackBuf);

  if (!matchesTimestamped && !matchesPlain) {
    return {
      valid: false,
      statusCode: 401,
      reason: 'Invalid HMAC-SHA256 webhook signature.',
    };
  }

  return { valid: true, statusCode: 200 };
}
