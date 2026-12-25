/**
 * Loop – Authentication & Token Security Module
 * Uses Node.js crypto.scrypt with random per-user salt and timing-safe HMAC-SHA256 bearer tokens.
 */
import crypto from 'node:crypto';

export interface AuthTokenPayload {
  sub: string;
  email: string;
  role: 'user' | 'admin';
  jti: string;
  iat: number;
  exp: number;
}

const TOKEN_TTL_SECONDS = 60 * 60 * 24; // 24 hours

// Ephemeral fallback secret when JWT_SECRET is not set in preview.
// Never hardcoded and never printed or exposed to clients.
let runtimeFallbackSecret: string | null = null;

export function getJwtSecret(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.JWT_SECRET?.trim();
  const isProduction = env.NODE_ENV === 'production';

  if (configured && configured.length >= (isProduction ? 32 : 16)) {
    return configured;
  }

  if (isProduction) {
    throw new Error(
      'Production mode (NODE_ENV=production) requires a persistent JWT_SECRET of at least 32 characters.'
    );
  }

  if (!runtimeFallbackSecret) {
    runtimeFallbackSecret = crypto.randomBytes(32).toString('hex');
  }
  return runtimeFallbackSecret;
}

export function assertAuthConfig(env: NodeJS.ProcessEnv = process.env): void {
  getJwtSecret(env);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(
  password: string,
  storedHash: string | null | undefined
): boolean {
  if (!storedHash) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex || keyHex.length % 2 !== 0) return false;

  const expectedKey = Buffer.from(keyHex, 'hex');
  const derivedKey = crypto.scryptSync(password, salt, expectedKey.length);
  if (expectedKey.length !== derivedKey.length) return false;
  return crypto.timingSafeEqual(expectedKey, derivedKey);
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const padLen = (4 - (input.length % 4)) % 4;
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  return Buffer.from(normalized, 'base64').toString('utf8');
}

export function createAccessToken(
  user: { id: string; email: string; role: 'user' | 'admin' },
  secret: string = getJwtSecret(),
  ttlSeconds: number = TOKEN_TTL_SECONDS,
  nowSec: number = Math.floor(Date.now() / 1000)
): { token: string; payload: AuthTokenPayload } {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: AuthTokenPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    jti: crypto.randomUUID(),
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest()
  );
  return { token: `${header}.${body}.${signature}`, payload };
}

export function verifyAccessToken(
  token: string,
  secret: string = getJwtSecret(),
  nowSec: number = Math.floor(Date.now() / 1000)
): AuthTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  if (!header || !body || !sig) return null;

  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest()
  );

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsedHeader = JSON.parse(base64UrlDecode(header)) as { alg?: string };
    if (parsedHeader.alg !== 'HS256') return null;

    const payload = JSON.parse(base64UrlDecode(body)) as AuthTokenPayload;
    if (!payload.sub || !payload.email || !payload.jti || typeof payload.exp !== 'number') {
      return null;
    }
    if (payload.exp <= nowSec) return null;
    return payload;
  } catch {
    return null;
  }
}

export function sanitizeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}
