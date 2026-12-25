/**
 * Loop – Google Identity Services (GIS) ID Token Verification & Auth CSRF Helpers
 *
 * Uses the official `google-auth-library` OAuth2Client.verifyIdToken() flow.
 * Never trusts browser-supplied Google user IDs or email addresses.
 * Never logs raw Google ID tokens.
 */
import crypto from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';

export const ALLOWED_GOOGLE_ISSUERS = new Set([
  'accounts.google.com',
  'https://accounts.google.com',
]);

export const CSRF_HEADER_NAME = 'x-requested-with';
export const CSRF_HEADER_VALUE = 'Loop';

export interface VerifiedGoogleIdentity {
  subject: string;
  email: string;
  emailVerified: true;
  name: string;
  issuer: string;
  audience: string;
  expiresAt: number;
  nonce?: string;
}

export interface GoogleTokenPayloadLike {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  given_name?: string;
  iss?: string;
  aud?: string | string[];
  exp?: number;
  nonce?: string;
}

export type GoogleTokenVerifierFn = (
  idToken: string,
  expectedAudience: string
) => Promise<GoogleTokenPayloadLike | undefined>;

export type GoogleAuthErrorCode =
  | 'google_not_configured'
  | 'missing_credential'
  | 'invalid_token'
  | 'audience_mismatch'
  | 'invalid_issuer'
  | 'token_expired'
  | 'missing_subject'
  | 'email_unverified'
  | 'nonce_mismatch';

export class GoogleAuthError extends Error {
  public readonly code: GoogleAuthErrorCode;
  public readonly httpStatus: number;

  constructor(code: GoogleAuthErrorCode, message: string, httpStatus = 401) {
    super(message);
    this.name = 'GoogleAuthError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

let cachedClient: OAuth2Client | null = null;
let cachedClientId: string | null = null;

function getOAuthClient(clientId: string): OAuth2Client {
  if (!cachedClient || cachedClientId !== clientId) {
    cachedClient = new OAuth2Client(clientId);
    cachedClientId = clientId;
  }
  return cachedClient;
}

/**
 * Resolves the configured public Google Web OAuth Client ID (never a secret).
 */
export function getGoogleClientId(env: NodeJS.ProcessEnv = process.env): string | null {
  const raw = env.GOOGLE_CLIENT_ID?.trim() || env.VITE_GOOGLE_CLIENT_ID?.trim() || '';
  return raw.length > 0 ? raw : null;
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  if (aBuf.length !== bBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

/**
 * Verifies a Google Identity Services ID token using `google-auth-library`
 * (or an injected verifier for deterministic unit testing).
 */
export async function verifyGoogleIdToken(
  idToken: string,
  options: {
    clientId?: string | null;
    expectedNonce?: string;
    nowSec?: number;
    verifier?: GoogleTokenVerifierFn;
  } = {}
): Promise<VerifiedGoogleIdentity> {
  const clientId = options.clientId !== undefined ? options.clientId : getGoogleClientId();
  if (!clientId) {
    throw new GoogleAuthError(
      'google_not_configured',
      'Google Sign-In is not configured on this server.',
      503
    );
  }

  const trimmedToken = typeof idToken === 'string' ? idToken.trim() : '';
  if (!trimmedToken || trimmedToken.length > 8192) {
    throw new GoogleAuthError(
      'missing_credential',
      'A valid Google sign-in credential is required.',
      400
    );
  }

  const verifyFn: GoogleTokenVerifierFn =
    options.verifier ??
    (async (token, audience) => {
      const client = getOAuthClient(audience);
      const ticket = await client.verifyIdToken({
        idToken: token,
        audience,
      });
      return ticket.getPayload();
    });

  let payload: GoogleTokenPayloadLike | undefined;
  try {
    payload = await verifyFn(trimmedToken, clientId);
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('wrong recipient') || msg.includes('audience')) {
      throw new GoogleAuthError(
        'audience_mismatch',
        'Google credential was not issued for this Loop application.',
        401
      );
    }
    if (msg.includes('expired') || msg.includes('too late')) {
      throw new GoogleAuthError(
        'token_expired',
        'Google sign-in credential has expired. Please try signing in again.',
        401
      );
    }
    if (msg.includes('issuer')) {
      throw new GoogleAuthError(
        'invalid_issuer',
        'Google credential issuer could not be verified.',
        401
      );
    }
    throw new GoogleAuthError(
      'invalid_token',
      'Google sign-in credential could not be verified. Please try again.',
      401
    );
  }

  if (!payload) {
    throw new GoogleAuthError(
      'invalid_token',
      'Google sign-in credential returned no identity payload.',
      401
    );
  }

  // Issuer check
  const issuer = typeof payload.iss === 'string' ? payload.iss.trim() : '';
  if (!ALLOWED_GOOGLE_ISSUERS.has(issuer)) {
    throw new GoogleAuthError(
      'invalid_issuer',
      'Google credential issuer could not be verified.',
      401
    );
  }

  // Audience check
  const audienceMatches = Array.isArray(payload.aud)
    ? payload.aud.includes(clientId)
    : payload.aud === clientId;
  if (!audienceMatches) {
    throw new GoogleAuthError(
      'audience_mismatch',
      'Google credential was not issued for this Loop application.',
      401
    );
  }

  // Expiration check
  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= nowSec) {
    throw new GoogleAuthError(
      'token_expired',
      'Google sign-in credential has expired. Please try signing in again.',
      401
    );
  }

  // Subject check
  const subject = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  if (!subject) {
    throw new GoogleAuthError(
      'missing_subject',
      'Google credential is missing a unique account identifier.',
      401
    );
  }

  // Verified email check
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!email || !email.includes('@') || payload.email_verified !== true) {
    throw new GoogleAuthError(
      'email_unverified',
      'Your Google account email address must be verified to sign in with Loop.',
      403
    );
  }

  // Optional nonce verification against replay
  if (options.expectedNonce) {
    const tokenNonce = typeof payload.nonce === 'string' ? payload.nonce : '';
    if (!tokenNonce || !timingSafeStringEqual(tokenNonce, options.expectedNonce)) {
      throw new GoogleAuthError(
        'nonce_mismatch',
        'Google sign-in session verification failed. Please try again.',
        401
      );
    }
  }

  const fallbackName = email.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || 'Loop User';
  const rawName = (payload.name || payload.given_name || fallbackName).trim();
  const safeName = rawName.length >= 2 ? rawName.slice(0, 120) : fallbackName.slice(0, 120);

  return {
    subject,
    email,
    emailVerified: true,
    name: safeName,
    issuer,
    audience: clientId,
    expiresAt: payload.exp,
    ...(typeof payload.nonce === 'string' ? { nonce: payload.nonce } : {}),
  };
}

export interface AuthRequestLike {
  protocol: string;
  header(name: string): string | undefined;
}

/**
 * Validates same-origin or explicitly allowed origin plus custom CSRF header
 * on state-changing authentication and account-linking endpoints.
 */
export function validateAuthRequestOrigin(
  req: AuthRequestLike,
  allowedOrigins: string[]
): { ok: true } | { ok: false; reason: string } {
  const csrfHeader = req.header(CSRF_HEADER_NAME)?.trim();
  if (csrfHeader !== CSRF_HEADER_VALUE) {
    return {
      ok: false,
      reason: 'Missing or invalid request verification header.',
    };
  }

  const originHeader = req.header('origin')?.trim();
  const secFetchSite = req.header('sec-fetch-site')?.trim().toLowerCase();

  if (originHeader) {
    let parsedOrigin: string;
    try {
      parsedOrigin = new URL(originHeader).origin;
    } catch {
      return { ok: false, reason: 'Invalid request origin.' };
    }

    const host = req.header('host')?.trim();
    const expectedSameOrigin = host ? `${req.protocol}://${host}` : null;
    const isSameOrigin = expectedSameOrigin !== null && parsedOrigin === expectedSameOrigin;
    const isExplicitlyAllowed = allowedOrigins.includes(parsedOrigin);

    if (!isSameOrigin && !isExplicitlyAllowed) {
      return { ok: false, reason: 'Request origin is not authorized.' };
    }
  } else if (secFetchSite === 'cross-site') {
    return { ok: false, reason: 'Cross-site authentication requests are blocked.' };
  }

  return { ok: true };
}
