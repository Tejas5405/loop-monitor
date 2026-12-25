/**
 * Loop – Uptime & Deployment Monitoring Platform
 * Full-stack Express API, Background Worker, Prometheus Metrics, and Vite Middleware.
 */
import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { buildAvailabilityBuckets, computeUptimeMetrics } from './server/analytics';
import {
  createAccessToken,
  hashPassword,
  sanitizeSlug,
  verifyAccessToken,
  verifyPassword,
} from './server/auth';
import { validateStartupConfig } from './server/config';
import {
  closeDb,
  generateId,
  generateWebhookSecret,
  getDb,
  initDb,
  isValidUuid,
  type MonitorRow,
  toCheckResultRow,
  toDeploymentRow,
  toIncidentRow,
  toMonitorRow,
  toNotificationRow,
  toUserRow,
  type UserRow,
} from './server/db';
import {
  getGoogleClientId,
  GoogleAuthError,
  validateAuthRequestOrigin,
  verifyGoogleIdToken,
} from './server/google-auth';
import {
  IdentityConflictError,
  linkGoogleIdentityToUser,
  listUserIdentities,
  resolveOrCreateGoogleUser,
  unlinkGoogleIdentityFromUser,
} from './server/google-auth-service';
import { logStructured, metrics } from './server/metrics';
import { dispatchNotification, isSmtpConfigured, retryNotification } from './server/notifications';
import { loopOpenApiSpec } from './server/openapi';
import { resolveAndValidateHost, validateMonitorUrlSyntax } from './server/ssrf';
import { computeWebhookSignature, verifyWebhookRequest } from './server/webhook';
import { executeMonitorCheck, LoopWorker, queueProvider } from './server/worker';

interface AuthenticatedRequest extends Request {
  user?: UserRow;
  tokenJti?: string;
  tokenExp?: number;
  rawBody?: string;
  traceId?: string;
}

export interface CreateAppOptions {
  enableEmbeddedWorker?: boolean;
  registerTestRoutes?: (app: Express) => void;
}

// Forward both synchronous and rejected async route promises into Express error middleware
export function asyncHandler(
  fn: (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<void> | void
) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      Promise.resolve(fn(req, res, next)).catch(next);
    } catch (err) {
      next(err);
    }
  };
}

function getRequestId(req: Request, res?: Response): string {
  const authed = req as AuthenticatedRequest;
  if (authed.traceId) return authed.traceId;
  const headerId = typeof res?.getHeader('X-Request-Id') === 'string'
    ? (res.getHeader('X-Request-Id') as string)
    : undefined;
  return headerId || crypto.randomUUID();
}

function sendSafeError(
  res: Response,
  req: Request,
  status: number,
  message: string,
  extra?: Record<string, unknown>
): void {
  const requestId = getRequestId(req, res);
  res.status(status).json({
    error: message,
    requestId,
    ...(extra ?? {}),
  });
}

const appConfig = validateStartupConfig(process.env, 'api');
const PORT = appConfig.port;
const isProduction = appConfig.isProduction;

export function createApp(options: CreateAppOptions = {}): {
  app: Express;
  worker: LoopWorker | null;
} {
  const enableWorker =
    options.enableEmbeddedWorker !== undefined
      ? options.enableEmbeddedWorker
      : appConfig.enableEmbeddedWorker;

  // Background monitoring worker (started ONLY when embedded worker mode is enabled)
  const worker = enableWorker ? new LoopWorker() : null;

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Capture rawBody for HMAC webhook signature verification
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as AuthenticatedRequest).rawBody = buf.toString('utf8');
      },
    })
  );

  // Security headers & correlation ID propagation
  app.use((req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const incomingTrace = req.header('traceparent');
    const traceId = req.header('x-request-id')?.trim() || crypto.randomUUID();
    req.traceId = traceId;
    res.setHeader('X-Request-Id', traceId);
    if (incomingTrace) {
      res.setHeader('traceparent', incomingTrace);
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    if (req.path.startsWith('/api/auth/') || req.path.startsWith('/api/account')) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
    }

    // Strict explicit CORS allowlist (never wildcard '*' on authenticated endpoints)
    const requestOrigin = req.header('origin');
    if (requestOrigin && appConfig.allowedOrigins.includes(requestOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Request-Id, X-Requested-With, traceparent'
      );
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }

    const start = Date.now();
    res.on('finish', () => {
      if (req.path.startsWith('/api/')) {
        metrics.httpRequestsTotal += 1;
        if (res.statusCode >= 400) {
          metrics.httpErrorsTotal += 1;
        }
        logStructured('info', 'loop-api', 'http_request', {
          requestId: traceId,
          traceId,
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs: Date.now() - start,
        });
      }
    });
    next();
  });

// Public user projection (never exposes passwordHash or webhookSecret unless explicitly requested)
async function toSafeUser(user: UserRow, includeWebhookSecret = false) {
  const db = getDb();
  const countRow = await db.queryOne<{ count: string | number }>(
    'SELECT COUNT(*) AS count FROM monitors WHERE user_id = ?',
    [user.id]
  );
  const identities = await listUserIdentities(db, user.id);

  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
    statusPageSlug: user.status_page_slug,
    statusPageTitle: user.status_page_title,
    monitorQuota: user.monitor_quota,
    monitorsUsed: Number(countRow?.count ?? 0),
    createdAt: user.created_at,
    hasPassword: Boolean(user.password_hash),
    linkedProviders: identities.map((row) => row.provider),
    ...(includeWebhookSecret ? { webhookSecret: user.webhook_secret } : {}),
  };
}

function toApiMonitor(m: MonitorRow) {
  return {
    id: m.id,
    name: m.name,
    url: m.url,
    serviceType: m.service_type,
    httpMethod: m.http_method,
    intervalSec: m.interval_sec,
    timeoutMs: m.timeout_ms,
    expectedStatusMin: m.expected_status_min,
    expectedStatusMax: m.expected_status_max,
    failureThreshold: m.failure_threshold,
    enabled: Boolean(m.enabled),
    isPublic: Boolean(m.is_public),
    currentStatus: m.current_status,
    consecutiveFailures: m.consecutive_failures,
    lastCheckedAt: m.last_checked_at,
    lastLatencyMs: m.last_latency_ms,
    lastStatusCode: m.last_status_code,
    lastError: m.last_error,
    nextCheckAt: m.next_check_at,
    createdAt: m.created_at,
    updatedAt: m.updated_at,
  };
}

const requireAuth = asyncHandler(
  async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.header('authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const payload = verifyAccessToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Invalid or expired access token.' });
      return;
    }

    const db = getDb();
    const revoked = await db.queryOne<{ jti: string }>(
      'SELECT jti FROM revoked_tokens WHERE jti = ?',
      [payload.jti]
    );
    if (revoked) {
      res.status(401).json({ error: 'Session token has been revoked.' });
      return;
    }

    if (!isValidUuid(payload.sub)) {
      res.status(401).json({ error: 'Invalid account identifier.' });
      return;
    }

    const userRaw = await db.queryOne('SELECT * FROM users WHERE id = ?', [payload.sub]);
    if (!userRaw) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }

    req.user = toUserRow(userRaw);
    req.tokenJti = payload.jti;
    req.tokenExp = payload.exp;
    next();
  }
);

// ---------------------------------------------------------------------------
// Health, Metrics & OpenAPI
// ---------------------------------------------------------------------------

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'loop-monitor',
    timestamp: new Date().toISOString(),
  });
});

app.get(
  '/api/health/ready',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = getDb();
      await db.ping();
      res.json({
        status: 'ready',
        database: 'connected',
        worker: worker
          ? {
              mode: 'embedded',
              running: worker.isRunning(),
              dueChecks: await queueProvider.getDueCount(),
              lastCycleMs: metrics.workerLastCycleMs,
              lastRunAt: metrics.workerLastRunAt || null,
            }
          : {
              mode: 'external',
              running: null,
              dueChecks: await queueProvider.getDueCount(),
            },
        smtpConfigured: isSmtpConfigured(),
      });
    } catch (err) {
      const requestId = getRequestId(req, res);
      logStructured('error', 'loop-api', 'health_ready_failed', {
        requestId,
        error: err instanceof Error ? err.message : 'Database check failed',
      });
      res.status(503).json({
        status: 'not_ready',
        error: 'Service dependencies are currently unavailable.',
        requestId,
      });
    }
  })
);

app.get(
  '/metrics',
  asyncHandler(async (_req: Request, res: Response) => {
    const db = getDb();
    const totals = await db.queryOne<{
      monitors_total: string | number;
      monitors_enabled: string | number;
      active_incidents: string | number;
    }>(
      `SELECT
        (SELECT COUNT(*) FROM monitors) AS monitors_total,
        (SELECT COUNT(*) FROM monitors WHERE enabled = ?) AS monitors_enabled,
        (SELECT COUNT(*) FROM incidents WHERE status IN ('active', 'acknowledged')) AS active_incidents`,
      [db.bool(true)]
    );

    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.send(
      metrics.toPrometheusText({
        monitorsTotal: Number(totals?.monitors_total ?? 0),
        monitorsEnabled: Number(totals?.monitors_enabled ?? 0),
        activeIncidents: Number(totals?.active_incidents ?? 0),
        dueMonitorsQueueDepth: await queueProvider.getDueCount(),
      })
    );
  })
);

app.get('/api/openapi.json', (_req: Request, res: Response) => {
  res.json(loopOpenApiSpec);
});

// Lightweight per-IP sliding-window rate limiter (OWASP API4:2023).
// NOTE: For multi-replica production deployments, back this with Redis or AWS WAF.
function createRateLimiter(options: { windowMs: number; maxRequests: number; keyPrefix: string }) {
  const buckets = new Map<string, number[]>();
  const { windowMs, maxRequests, keyPrefix } = options;

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${clientIp}`;
    const cutoff = now - windowMs;
    const recent = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      sendSafeError(res, req, 429, 'Too many requests. Please slow down and try again.');
      return;
    }

    recent.push(now);
    buckets.set(key, recent);

    // Opportunistic sweep to bound memory growth
    if (buckets.size > 2000) {
      for (const [k, vals] of buckets.entries()) {
        if (!vals.length || vals[vals.length - 1] <= cutoff) {
          buckets.delete(k);
        }
      }
    }
    next();
  };
}

const authRateLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 20, keyPrefix: 'auth' });
const webhookRateLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 60, keyPrefix: 'webhook' });
const statusRateLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 120, keyPrefix: 'status' });

// ---------------------------------------------------------------------------
// Authentication Routes
// ---------------------------------------------------------------------------

const registerSchema = z.object({
  email: z.string().trim().email().max(255),
  fullName: z.string().trim().min(2).max(120),
  password: z.string().min(8).max(128),
  statusPageSlug: z.string().trim().min(2).max(48).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
});

app.post(
  '/api/auth/register',
  authRateLimit,
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const db = getDb();
    const existing = await db.queryOne('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const baseSlug =
      sanitizeSlug(parsed.data.statusPageSlug || parsed.data.fullName || email.split('@')[0]) ||
      'loop-status';
    let slug = baseSlug;
    let suffix = 1;
    while (await db.queryOne('SELECT id FROM users WHERE status_page_slug = ?', [slug])) {
      suffix += 1;
      slug = `${baseSlug.slice(0, 42)}-${suffix}`;
    }

    const id = generateId();
    const passwordHash = hashPassword(parsed.data.password);
    const webhookSecret = generateWebhookSecret();
    const quota = Math.max(5, Number(process.env.PULSE_DEFAULT_QUOTA_PER_USER || 25));
    const now = Date.now();

    await db.execute(
      `INSERT INTO users
        (id, email, full_name, password_hash, role, status_page_slug, status_page_title,
         webhook_secret, monitor_quota, created_at)
       VALUES (?, ?, ?, ?, 'user', ?, ?, ?, ?, ?)`,
      [id, email, parsed.data.fullName, passwordHash, slug, `${parsed.data.fullName} Status`, webhookSecret, quota, now]
    );

    const userRaw = await db.queryOne('SELECT * FROM users WHERE id = ?', [id]);
    if (!userRaw) {
      res.status(500).json({ error: 'Failed to create account.' });
      return;
    }
    const user = toUserRow(userRaw);
    const { token, payload } = createAccessToken({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    logStructured('info', 'loop-api', 'user_registered', { userId: user.id, slug });
    res.status(201).json({
      token,
      expiresAt: payload.exp * 1000,
      user: await toSafeUser(user, true),
    });
  })
);

app.post(
  '/api/auth/login',
  authRateLimit,
  asyncHandler(async (req: Request, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid email and password.' });
      return;
    }

    const db = getDb();
    const userRaw = await db.queryOne('SELECT * FROM users WHERE email = ?', [
      parsed.data.email.toLowerCase(),
    ]);
    const user = userRaw ? toUserRow(userRaw) : undefined;

    if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const { token, payload } = createAccessToken({
      id: user.id,
      email: user.email,
      role: user.role,
    });

    logStructured('info', 'loop-api', 'user_login', { userId: user.id });
    res.json({
      token,
      expiresAt: payload.exp * 1000,
      user: await toSafeUser(user, true),
    });
  })
);

app.post(
  '/api/auth/logout',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    if (req.tokenJti && req.tokenExp) {
      const db = getDb();
      await db.execute(
        'INSERT INTO revoked_tokens (jti, exp) VALUES (?, ?) ON CONFLICT (jti) DO NOTHING',
        [req.tokenJti, req.tokenExp]
      );
      await db.execute('DELETE FROM revoked_tokens WHERE exp < ?', [Math.floor(Date.now() / 1000)]);
    }
    res.json({ ok: true });
  })
);

app.get(
  '/api/auth/me',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: await toSafeUser(req.user!, true) });
  })
);

const googleAuthSchema = z.object({
  credential: z.string().min(1).max(8192),
  nonce: z.string().min(1).max(256).optional(),
});

app.get('/api/auth/google/config', (_req: Request, res: Response) => {
  const clientId = getGoogleClientId();
  res.json({
    configured: Boolean(clientId),
    clientId,
  });
});

app.post(
  '/api/auth/google',
  authRateLimit,
  asyncHandler(async (req: Request, res: Response) => {
    const originCheck = validateAuthRequestOrigin(req, appConfig.allowedOrigins);
    if (!originCheck.ok) {
      res.status(403).json({ error: originCheck.reason });
      return;
    }

    const parsed = googleAuthSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'A valid Google sign-in credential is required.' });
      return;
    }

    let verified;
    try {
      verified = await verifyGoogleIdToken(parsed.data.credential, {
        expectedNonce: parsed.data.nonce,
      });
    } catch (err) {
      if (err instanceof GoogleAuthError) {
        logStructured('warn', 'loop-api', 'google_auth_rejected', {
          code: err.code,
          status: err.httpStatus,
        });
        res.status(err.httpStatus).json({ error: err.message, code: err.code });
        return;
      }
      throw err;
    }

    const db = getDb();
    let result;
    try {
      result = await resolveOrCreateGoogleUser(db, verified, {
        defaultQuota: Number(process.env.PULSE_DEFAULT_QUOTA_PER_USER || 25),
      });
    } catch (err) {
      if (err instanceof IdentityConflictError) {
        logStructured('info', 'loop-api', 'google_auth_conflict', {
          code: err.code,
          status: err.statusCode,
        });
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      throw err;
    }

    const { token, payload } = createAccessToken({
      id: result.user.id,
      email: result.user.email,
      role: result.user.role,
    });

    logStructured('info', 'loop-api', result.created ? 'user_registered_google' : 'user_login_google', {
      userId: result.user.id,
    });
    res.status(result.created ? 201 : 200).json({
      token,
      expiresAt: payload.exp * 1000,
      user: await toSafeUser(result.user, true),
    });
  })
);

// ---------------------------------------------------------------------------
// Account Settings
// ---------------------------------------------------------------------------

const updateAccountSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  statusPageSlug: z.string().trim().min(2).max(48).optional(),
  statusPageTitle: z.string().trim().min(2).max(120).optional(),
});

app.patch(
  '/api/account',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const parsed = updateAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid account settings.' });
      return;
    }

    const user = req.user!;
    const db = getDb();

    let nextSlug = user.status_page_slug;
    if (parsed.data.statusPageSlug !== undefined) {
      const sanitized = sanitizeSlug(parsed.data.statusPageSlug);
      if (sanitized.length < 2) {
        res.status(400).json({ error: 'Status page slug must contain at least 2 alphanumeric characters.' });
        return;
      }
      const taken = await db.queryOne(
        'SELECT id FROM users WHERE status_page_slug = ? AND id != ?',
        [sanitized, user.id]
      );
      if (taken) {
        res.status(409).json({ error: 'That status page slug is already taken.' });
        return;
      }
      nextSlug = sanitized;
    }

    const nextName = parsed.data.fullName ?? user.full_name;
    const nextTitle = parsed.data.statusPageTitle ?? user.status_page_title;

    await db.execute(
      'UPDATE users SET full_name = ?, status_page_slug = ?, status_page_title = ? WHERE id = ?',
      [nextName, nextSlug, nextTitle, user.id]
    );

    const updatedRaw = await db.queryOne('SELECT * FROM users WHERE id = ?', [user.id]);
    res.json({ user: await toSafeUser(toUserRow(updatedRaw!), true) });
  })
);

app.post(
  '/api/account/rotate-webhook-secret',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const nextSecret = generateWebhookSecret();
    await db.execute('UPDATE users SET webhook_secret = ? WHERE id = ?', [nextSecret, req.user!.id]);
    const updatedRaw = await db.queryOne('SELECT * FROM users WHERE id = ?', [req.user!.id]);
    res.json({ user: await toSafeUser(toUserRow(updatedRaw!), true) });
  })
);

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
});

app.post(
  '/api/account/password',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password input.' });
      return;
    }
    const user = req.user!;
    if (!user.password_hash) {
      res.status(400).json({
        error: 'This account uses Google Sign-In and does not have a password set.',
      });
      return;
    }
    if (!verifyPassword(parsed.data.currentPassword, user.password_hash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    const db = getDb();
    await db.execute('UPDATE users SET password_hash = ? WHERE id = ?', [
      hashPassword(parsed.data.newPassword),
      user.id,
    ]);
    res.json({ ok: true });
  })
);

function toApiIdentity(row: {
  id: string;
  provider: string;
  provider_email: string;
  created_at: number;
  updated_at: number;
}) {
  return {
    id: row.id,
    provider: row.provider,
    providerEmail: row.provider_email,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

app.get(
  '/api/account/identities',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const user = req.user!;
    const identities = await listUserIdentities(db, user.id);
    res.json({
      hasPassword: Boolean(user.password_hash),
      identities: identities.map(toApiIdentity),
    });
  })
);

app.post(
  '/api/account/identities/google',
  authRateLimit,
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const originCheck = validateAuthRequestOrigin(req, appConfig.allowedOrigins);
    if (!originCheck.ok) {
      res.status(403).json({ error: originCheck.reason });
      return;
    }

    const parsed = googleAuthSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'A valid Google sign-in credential is required.' });
      return;
    }

    let verified;
    try {
      verified = await verifyGoogleIdToken(parsed.data.credential, {
        expectedNonce: parsed.data.nonce,
      });
    } catch (err) {
      if (err instanceof GoogleAuthError) {
        logStructured('warn', 'loop-api', 'google_link_rejected', {
          code: err.code,
          status: err.httpStatus,
          userId: req.user!.id,
        });
        res.status(err.httpStatus).json({ error: err.message, code: err.code });
        return;
      }
      throw err;
    }

    const db = getDb();
    try {
      await linkGoogleIdentityToUser(db, req.user!, verified);
    } catch (err) {
      if (err instanceof IdentityConflictError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      throw err;
    }

    const identities = await listUserIdentities(db, req.user!.id);
    logStructured('info', 'loop-api', 'google_identity_linked', { userId: req.user!.id });
    res.status(201).json({
      hasPassword: Boolean(req.user!.password_hash),
      identities: identities.map(toApiIdentity),
      user: await toSafeUser(req.user!, true),
    });
  })
);

app.delete(
  '/api/account/identities/google',
  authRateLimit,
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const originCheck = validateAuthRequestOrigin(req, appConfig.allowedOrigins);
    if (!originCheck.ok) {
      res.status(403).json({ error: originCheck.reason });
      return;
    }

    const db = getDb();
    try {
      await unlinkGoogleIdentityFromUser(db, req.user!);
    } catch (err) {
      if (err instanceof IdentityConflictError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      throw err;
    }

    const identities = await listUserIdentities(db, req.user!.id);
    logStructured('info', 'loop-api', 'google_identity_unlinked', { userId: req.user!.id });
    res.json({
      hasPassword: Boolean(req.user!.password_hash),
      identities: identities.map(toApiIdentity),
      user: await toSafeUser(req.user!, true),
    });
  })
);

// ---------------------------------------------------------------------------
// Dashboard Aggregation (Strictly Real Persisted Data)
// ---------------------------------------------------------------------------

app.get(
  '/api/dashboard',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const userId = req.user!.id;
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    const monitorsRaw = await db.query(
      'SELECT * FROM monitors WHERE user_id = ? ORDER BY created_at DESC',
      [userId]
    );
    const monitors = monitorsRaw.map(toMonitorRow);

    const recentChecksRaw = await db.query(
      `SELECT cr.* FROM check_results cr
       JOIN monitors m ON m.id = cr.monitor_id
       WHERE m.user_id = ? AND cr.checked_at >= ?
       ORDER BY cr.checked_at DESC
       LIMIT 2000`,
      [userId, now - 30 * dayMs]
    );
    const recentChecks = recentChecksRaw.map(toCheckResultRow);

    const checkInputs = recentChecks.map((c) => ({
      checkedAtMs: c.checked_at,
      ok: c.ok,
      latencyMs: c.latency_ms,
      statusCode: c.status_code,
      errorType: c.error_type,
    }));

    const stats24h = computeUptimeMetrics(checkInputs, 24, now);
    const stats7d = computeUptimeMetrics(checkInputs, 24 * 7, now);
    const stats30d = computeUptimeMetrics(checkInputs, 24 * 30, now);

    const latencyBuckets = buildAvailabilityBuckets(checkInputs, 24, dayMs, now);

    const activeIncidentsRaw = await db.query(
      `SELECT i.*, m.name AS monitor_name
       FROM incidents i
       JOIN monitors m ON m.id = i.monitor_id
       WHERE i.user_id = ? AND i.status IN ('active', 'acknowledged')
       ORDER BY i.started_at DESC
       LIMIT 10`,
      [userId]
    );

    const recentIncidentsRaw = await db.query(
      `SELECT i.*, m.name AS monitor_name
       FROM incidents i
       JOIN monitors m ON m.id = i.monitor_id
       WHERE i.user_id = ?
       ORDER BY i.started_at DESC
       LIMIT 5`,
      [userId]
    );

    const recentDeploymentsRaw = await db.query(
      `SELECT d.*, m.name AS monitor_name
       FROM deployments d
       LEFT JOIN monitors m ON m.id = d.monitor_id
       WHERE d.user_id = ?
       ORDER BY d.deployed_at DESC
       LIMIT 5`,
      [userId]
    );

    const statusBreakdown = {
      up: monitors.filter((m) => m.current_status === 'up').length,
      degraded: monitors.filter((m) => m.current_status === 'degraded').length,
      down: monitors.filter((m) => m.current_status === 'down').length,
      pending: monitors.filter((m) => m.current_status === 'pending').length,
      paused: monitors.filter((m) => !m.enabled).length,
    };

    res.json({
      monitorsCount: monitors.length,
      monitorsQuota: req.user!.monitor_quota,
      statusBreakdown,
      stats24h,
      stats7d,
      stats30d,
      latencyBuckets,
      monitors: monitors.slice(0, 8).map(toApiMonitor),
      activeIncidentsCount: activeIncidentsRaw.length,
      recentIncidents: recentIncidentsRaw.map((r) => ({
        ...toIncidentRow(r),
        monitor_name: String(r.monitor_name),
      })),
      recentDeployments: recentDeploymentsRaw.map((r) => ({
        ...toDeploymentRow(r),
        monitor_name: r.monitor_name === null || r.monitor_name === undefined ? null : String(r.monitor_name),
      })),
      worker: worker
        ? {
            mode: 'embedded',
            running: worker.isRunning(),
            queueProvider: 'background-scheduler',
            lastRunAt: metrics.workerLastRunAt || null,
            lastCycleMs: metrics.workerLastCycleMs,
          }
        : {
            mode: 'external',
            running: null,
            queueProvider: 'background-scheduler',
            lastRunAt: null,
            lastCycleMs: 0,
          },
      smtpConfigured: isSmtpConfigured(),
    });
  })
);

// ---------------------------------------------------------------------------
// Monitors CRUD + Manual Probe + SSRF URL Validation Endpoint
// ---------------------------------------------------------------------------

const createMonitorSchema = z.object({
  name: z.string().trim().min(2).max(100),
  url: z.string().trim().min(8).max(2048),
  serviceType: z.enum(['website', 'api', 'http', 'https']).default('https'),
  httpMethod: z.enum(['GET', 'HEAD']).default('GET'),
  intervalSec: z.number().int().min(30).max(3600).default(60),
  timeoutMs: z.number().int().min(1000).max(15000).default(8000),
  expectedStatusMin: z.number().int().min(100).max(599).default(200),
  expectedStatusMax: z.number().int().min(100).max(599).default(299),
  failureThreshold: z.number().int().min(1).max(10).default(2),
  enabled: z.boolean().default(true),
  isPublic: z.boolean().default(true),
});

const updateMonitorSchema = createMonitorSchema.partial();

app.post(
  '/api/monitors/validate-url',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const url = typeof req.body?.url === 'string' ? req.body.url : '';
    const syntax = validateMonitorUrlSyntax(url);
    if (!syntax.valid || !syntax.hostname) {
      res.json({ valid: false, reason: syntax.reason, stage: 'syntax' });
      return;
    }
    const hostCheck = await resolveAndValidateHost(syntax.hostname);
    if (!hostCheck.valid) {
      res.json({ valid: false, reason: hostCheck.reason, stage: 'dns' });
      return;
    }
    res.json({
      valid: true,
      normalizedUrl: syntax.normalizedUrl,
      hostname: syntax.hostname,
      port: syntax.port,
      resolvedCount: hostCheck.addresses.length,
    });
  })
);

app.get(
  '/api/monitors',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const userId = req.user!.id;
    const monitorsRaw = await db.query(
      'SELECT * FROM monitors WHERE user_id = ? ORDER BY created_at DESC',
      [userId]
    );
    const monitors = monitorsRaw.map(toMonitorRow);

    const now = Date.now();
    const enriched = await Promise.all(
      monitors.map(async (m) => {
        const checks24h = await db.query<{
          checked_at: string | number;
          ok: boolean | number;
          latency_ms: string | number;
        }>(
          'SELECT checked_at, ok, latency_ms FROM check_results WHERE monitor_id = ? AND checked_at >= ? ORDER BY checked_at DESC',
          [m.id, now - 24 * 60 * 60 * 1000]
        );

        const stats = computeUptimeMetrics(
          checks24h.map((c) => ({
            checkedAtMs: Number(c.checked_at),
            ok: c.ok === true || c.ok === 1,
            latencyMs: Number(c.latency_ms),
          })),
          24,
          now
        );

        return {
          ...toApiMonitor(m),
          uptime24hPct: stats.uptimePct,
          avgLatency24hMs: stats.avgLatencyMs,
          totalChecks24h: stats.totalChecks,
        };
      })
    );

    res.json({ monitors: enriched });
  })
);

app.post(
  '/api/monitors',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const parsed = createMonitorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid monitor configuration.' });
      return;
    }

    if (parsed.data.expectedStatusMin > parsed.data.expectedStatusMax) {
      res.status(400).json({ error: 'Minimum expected status code cannot exceed maximum.' });
      return;
    }

    const db = getDb();
    const user = req.user!;
    const countRow = await db.queryOne<{ count: string | number }>(
      'SELECT COUNT(*) AS count FROM monitors WHERE user_id = ?',
      [user.id]
    );
    if (Number(countRow?.count ?? 0) >= user.monitor_quota) {
      res.status(403).json({
        error: `Monitor quota reached (${user.monitor_quota} monitors max per account).`,
      });
      return;
    }

    const syntax = validateMonitorUrlSyntax(parsed.data.url);
    if (!syntax.valid || !syntax.normalizedUrl || !syntax.hostname) {
      res.status(400).json({ error: syntax.reason || 'Monitor URL blocked by security policy.' });
      return;
    }

    const hostCheck = await resolveAndValidateHost(syntax.hostname);
    if (!hostCheck.valid) {
      res.status(400).json({ error: hostCheck.reason || 'Target host failed SSRF validation.' });
      return;
    }

    const id = generateId();
    const now = Date.now();
    const inferredType =
      parsed.data.serviceType || (syntax.protocol === 'https:' ? 'https' : 'http');

    await db.execute(
      `INSERT INTO monitors
        (id, user_id, name, url, service_type, http_method, interval_sec, timeout_ms,
         expected_status_min, expected_status_max, failure_threshold, enabled, is_public,
         current_status, consecutive_failures, next_check_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, ?)`,
      [
        id,
        user.id,
        parsed.data.name,
        syntax.normalizedUrl,
        inferredType,
        parsed.data.httpMethod,
        parsed.data.intervalSec,
        parsed.data.timeoutMs,
        parsed.data.expectedStatusMin,
        parsed.data.expectedStatusMax,
        parsed.data.failureThreshold,
        db.bool(parsed.data.enabled),
        db.bool(parsed.data.isPublic),
        now,
        now,
        now,
      ]
    );

    const createdRaw = await db.queryOne('SELECT * FROM monitors WHERE id = ?', [id]);
    const created = toMonitorRow(createdRaw!);

    let initialCheck = null;
    if (created.enabled) {
      try {
        const outcome = await executeMonitorCheck(created);
        initialCheck = outcome.check;
        res.status(201).json({
          monitor: toApiMonitor(outcome.monitor),
          initialCheck,
        });
        return;
      } catch {
        // Monitor is created and worker will retry
      }
    }

    res.status(201).json({ monitor: toApiMonitor(created), initialCheck });
  })
);

app.post(
  '/api/monitors/starter',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const user = req.user!;
    const countRow = await db.queryOne<{ count: string | number }>(
      'SELECT COUNT(*) AS count FROM monitors WHERE user_id = ?',
      [user.id]
    );
    if (Number(countRow?.count ?? 0) >= user.monitor_quota - 1) {
      res.status(403).json({ error: 'Not enough monitor quota remaining.' });
      return;
    }

    const starterTargets = [
      {
        name: 'Example Domain',
        url: 'https://example.com/',
        serviceType: 'website' as const,
        intervalSec: 60,
      },
      {
        name: 'IANA Root Registry',
        url: 'https://www.iana.org/',
        serviceType: 'https' as const,
        intervalSec: 120,
      },
    ];

    const created: ReturnType<typeof toApiMonitor>[] = [];
    const now = Date.now();

    for (const target of starterTargets) {
      const duplicate = await db.queryOne(
        'SELECT id FROM monitors WHERE user_id = ? AND url = ?',
        [user.id, target.url]
      );
      if (duplicate) continue;

      const id = generateId();
      await db.execute(
        `INSERT INTO monitors
          (id, user_id, name, url, service_type, http_method, interval_sec, timeout_ms,
           expected_status_min, expected_status_max, failure_threshold, enabled, is_public,
           current_status, consecutive_failures, next_check_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'GET', ?, 8000, 200, 299, 2, ?, ?, 'pending', 0, ?, ?, ?)`,
        [id, user.id, target.name, target.url, target.serviceType, target.intervalSec, db.bool(true), db.bool(true), now, now, now]
      );

      const row = toMonitorRow((await db.queryOne('SELECT * FROM monitors WHERE id = ?', [id]))!);
      try {
        const outcome = await executeMonitorCheck(row);
        created.push(toApiMonitor(outcome.monitor));
      } catch {
        created.push(toApiMonitor(row));
      }
    }

    res.status(201).json({ monitors: created });
  })
);

app.get(
  '/api/monitors/:id',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    if (!isValidUuid(req.params.id)) {
      res.status(404).json({ error: 'Monitor not found.' });
      return;
    }

    const db = getDb();
    const monitorRaw = await db.queryOne('SELECT * FROM monitors WHERE id = ? AND user_id = ?', [
      req.params.id,
      req.user!.id,
    ]);

    if (!monitorRaw) {
      res.status(404).json({ error: 'Monitor not found.' });
      return;
    }
    const monitor = toMonitorRow(monitorRaw);

    const now = Date.now();
    const checksRaw = await db.query(
      `SELECT * FROM check_results
       WHERE monitor_id = ?
       ORDER BY checked_at DESC
       LIMIT 500`,
      [monitor.id]
    );
    const checks = checksRaw.map(toCheckResultRow);

    const inputs = checks.map((c) => ({
      checkedAtMs: c.checked_at,
      ok: c.ok,
      latencyMs: c.latency_ms,
      statusCode: c.status_code,
      errorType: c.error_type,
    }));

    const incidentsRaw = await db.query(
      `SELECT * FROM incidents
       WHERE monitor_id = ?
       ORDER BY started_at DESC
       LIMIT 20`,
      [monitor.id]
    );

    const deploymentsRaw = await db.query(
      `SELECT * FROM deployments
       WHERE monitor_id = ? AND user_id = ?
       ORDER BY deployed_at DESC
       LIMIT 20`,
      [monitor.id, req.user!.id]
    );

    res.json({
      monitor: toApiMonitor(monitor),
      stats: {
        day: computeUptimeMetrics(inputs, 24, now),
        week: computeUptimeMetrics(inputs, 24 * 7, now),
        month: computeUptimeMetrics(inputs, 24 * 30, now),
      },
      availabilityBuckets24h: buildAvailabilityBuckets(inputs, 36, 24 * 60 * 60 * 1000, now),
      checks: checks.slice(0, 60).map((c) => ({
        id: c.id,
        checkedAt: c.checked_at,
        ok: c.ok,
        statusCode: c.status_code,
        latencyMs: c.latency_ms,
        errorType: c.error_type,
        errorMessage: c.error_message,
        resolvedIp: c.resolved_ip,
        redirectCount: c.redirect_count,
        securityBlocked: c.security_blocked,
      })),
      incidents: incidentsRaw.map(toIncidentRow),
      deployments: deploymentsRaw.map(toDeploymentRow),
    });
  })
);

app.patch(
  '/api/monitors/:id',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    if (!isValidUuid(req.params.id)) {
      res.status(404).json({ error: 'Monitor not found.' });
      return;
    }

    const parsed = updateMonitorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload.' });
      return;
    }

    const db = getDb();
    const existingRaw = await db.queryOne('SELECT * FROM monitors WHERE id = ? AND user_id = ?', [
      req.params.id,
      req.user!.id,
    ]);

    if (!existingRaw) {
      res.status(404).json({ error: 'Monitor not found.' });
      return;
    }
    const existing = toMonitorRow(existingRaw);

    let nextUrl = existing.url;
    if (parsed.data.url !== undefined && parsed.data.url !== existing.url) {
      const syntax = validateMonitorUrlSyntax(parsed.data.url);
      if (!syntax.valid || !syntax.normalizedUrl || !syntax.hostname) {
        res.status(400).json({ error: syntax.reason || 'Monitor URL blocked by security policy.' });
        return;
      }
      const hostCheck = await resolveAndValidateHost(syntax.hostname);
      if (!hostCheck.valid) {
        res.status(400).json({ error: hostCheck.reason || 'Target host failed SSRF validation.' });
        return;
      }
      nextUrl = syntax.normalizedUrl;
    }

    const nextMin = parsed.data.expectedStatusMin ?? existing.expected_status_min;
    const nextMax = parsed.data.expectedStatusMax ?? existing.expected_status_max;
    if (nextMin > nextMax) {
      res.status(400).json({ error: 'Minimum expected status code cannot exceed maximum.' });
      return;
    }

    const now = Date.now();
    await db.execute(
      `UPDATE monitors
       SET name = ?, url = ?, service_type = ?, http_method = ?, interval_sec = ?,
           timeout_ms = ?, expected_status_min = ?, expected_status_max = ?,
           failure_threshold = ?, enabled = ?, is_public = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
      [
        parsed.data.name ?? existing.name,
        nextUrl,
        parsed.data.serviceType ?? existing.service_type,
        parsed.data.httpMethod ?? existing.http_method,
        parsed.data.intervalSec ?? existing.interval_sec,
        parsed.data.timeoutMs ?? existing.timeout_ms,
        nextMin,
        nextMax,
        parsed.data.failureThreshold ?? existing.failure_threshold,
        db.bool(parsed.data.enabled !== undefined ? parsed.data.enabled : existing.enabled),
        db.bool(parsed.data.isPublic !== undefined ? parsed.data.isPublic : existing.is_public),
        now,
        existing.id,
        req.user!.id,
      ]
    );

    const updatedRaw = await db.queryOne('SELECT * FROM monitors WHERE id = ?', [existing.id]);
    res.json({ monitor: toApiMonitor(toMonitorRow(updatedRaw!)) });
  })
);

app.delete(
  '/api/monitors/:id',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    if (!isValidUuid(req.params.id)) {
      res.status(404).json({ error: 'Monitor not found.' });
      return;
    }

    const db = getDb();
    const result = await db.execute('DELETE FROM monitors WHERE id = ? AND user_id = ?', [
      req.params.id,
      req.user!.id,
    ]);

    if (result.rowCount === 0) {
      res.status(404).json({ error: 'Monitor not found.' });
      return;
    }
    res.json({ ok: true });
  })
);

app.post(
  '/api/monitors/:id/check',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    if (!isValidUuid(req.params.id)) {
      res.status(404).json({ error: 'Monitor not found.' });
      return;
    }

    const db = getDb();
    const monitorRaw = await db.queryOne('SELECT * FROM monitors WHERE id = ? AND user_id = ?', [
      req.params.id,
      req.user!.id,
    ]);

    if (!monitorRaw) {
      res.status(404).json({ error: 'Monitor not found.' });
      return;
    }
    const monitor = toMonitorRow(monitorRaw);

    try {
      const outcome = await executeMonitorCheck(monitor);
      res.json({
        monitor: toApiMonitor(outcome.monitor),
        check: {
          id: outcome.check.id,
          checkedAt: outcome.check.checked_at,
          ok: outcome.check.ok,
          statusCode: outcome.check.status_code,
          latencyMs: outcome.check.latency_ms,
          errorType: outcome.check.error_type,
          errorMessage: outcome.check.error_message,
          resolvedIp: outcome.check.resolved_ip,
          redirectCount: outcome.check.redirect_count,
          securityBlocked: outcome.check.security_blocked,
        },
        incidentAction: outcome.incidentAction,
      });
    } catch (err) {
      const requestId = getRequestId(req, res);
      logStructured('error', 'loop-api', 'monitor_check_failed', {
        requestId,
        monitorId: monitor.id,
        error: err instanceof Error ? err.message : 'Check execution failed',
      });
      sendSafeError(res, req, 500, 'Unable to execute monitor check right now. Please try again.');
    }
  })
);

// ---------------------------------------------------------------------------
// Incidents
// ---------------------------------------------------------------------------

app.get(
  '/api/incidents',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';

    let rows: Array<Record<string, unknown>>;
    if (statusFilter === 'active') {
      rows = await db.query(
        `SELECT i.*, m.name AS monitor_name
         FROM incidents i
         JOIN monitors m ON m.id = i.monitor_id
         WHERE i.user_id = ? AND i.status IN ('active', 'acknowledged')
         ORDER BY i.started_at DESC`,
        [req.user!.id]
      );
    } else if (statusFilter === 'resolved') {
      rows = await db.query(
        `SELECT i.*, m.name AS monitor_name
         FROM incidents i
         JOIN monitors m ON m.id = i.monitor_id
         WHERE i.user_id = ? AND i.status = 'resolved'
         ORDER BY i.started_at DESC`,
        [req.user!.id]
      );
    } else {
      rows = await db.query(
        `SELECT i.*, m.name AS monitor_name
         FROM incidents i
         JOIN monitors m ON m.id = i.monitor_id
         WHERE i.user_id = ?
         ORDER BY i.started_at DESC`,
        [req.user!.id]
      );
    }

    res.json({
      incidents: rows.map((r) => ({ ...toIncidentRow(r), monitor_name: String(r.monitor_name) })),
    });
  })
);

app.get(
  '/api/incidents/:id',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    if (!isValidUuid(req.params.id)) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }

    const db = getDb();
    const raw = await db.queryOne(
      `SELECT i.*, m.name AS monitor_name, m.url AS monitor_url
       FROM incidents i
       JOIN monitors m ON m.id = i.monitor_id
       WHERE i.id = ? AND i.user_id = ?`,
      [req.params.id, req.user!.id]
    );

    if (!raw) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }

    const incident = {
      ...toIncidentRow(raw),
      monitor_name: String(raw.monitor_name),
      monitor_url: String(raw.monitor_url),
    };

    const endTime = incident.resolved_at ?? Date.now();
    const relatedChecksRaw = await db.query(
      `SELECT * FROM check_results
       WHERE monitor_id = ? AND checked_at >= ? AND checked_at <= ?
       ORDER BY checked_at DESC
       LIMIT 50`,
      [incident.monitor_id, incident.started_at - 15 * 60 * 1000, endTime + 15 * 60 * 1000]
    );

    const relatedDeploymentsRaw = await db.query(
      `SELECT * FROM deployments
       WHERE monitor_id = ? AND user_id = ? AND deployed_at >= ? AND deployed_at <= ?
       ORDER BY deployed_at DESC
       LIMIT 10`,
      [incident.monitor_id, req.user!.id, incident.started_at - 6 * 60 * 60 * 1000, endTime + 60 * 60 * 1000]
    );

    res.json({
      incident,
      relatedChecks: relatedChecksRaw.map(toCheckResultRow).map((c) => ({
        id: c.id,
        checkedAt: c.checked_at,
        ok: c.ok,
        statusCode: c.status_code,
        latencyMs: c.latency_ms,
        errorType: c.error_type,
        errorMessage: c.error_message,
      })),
      relatedDeployments: relatedDeploymentsRaw.map(toDeploymentRow),
    });
  })
);

const updateIncidentSchema = z.object({
  action: z.enum(['acknowledge', 'resolve']),
  resolutionNote: z.string().trim().max(1000).optional(),
});

app.patch(
  '/api/incidents/:id',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    if (!isValidUuid(req.params.id)) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }

    const parsed = updateIncidentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid incident update.' });
      return;
    }

    const db = getDb();
    const incidentRaw = await db.queryOne('SELECT * FROM incidents WHERE id = ? AND user_id = ?', [
      req.params.id,
      req.user!.id,
    ]);

    if (!incidentRaw) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }
    const incident = toIncidentRow(incidentRaw);

    const now = Date.now();
    if (parsed.data.action === 'acknowledge') {
      await db.execute(
        `UPDATE incidents
         SET status = 'acknowledged', acknowledged_at = COALESCE(acknowledged_at, ?), resolution_note = COALESCE(?, resolution_note)
         WHERE id = ?`,
        [now, parsed.data.resolutionNote ?? null, incident.id]
      );
    } else {
      const durationSec = Math.max(0, Math.round((now - incident.started_at) / 1000));
      await db.execute(
        `UPDATE incidents
         SET status = 'resolved', resolved_at = COALESCE(resolved_at, ?),
             resolution_duration_sec = COALESCE(resolution_duration_sec, ?),
             resolution_note = COALESCE(?, resolution_note)
         WHERE id = ?`,
        [now, durationSec, parsed.data.resolutionNote ?? null, incident.id]
      );
      metrics.incidentsResolvedTotal += 1;
    }

    const updatedRaw = await db.queryOne(
      `SELECT i.*, m.name AS monitor_name
       FROM incidents i JOIN monitors m ON m.id = i.monitor_id WHERE i.id = ?`,
      [incident.id]
    );
    res.json({
      incident: updatedRaw
        ? { ...toIncidentRow(updatedRaw), monitor_name: String(updatedRaw.monitor_name) }
        : null,
    });
  })
);

// ---------------------------------------------------------------------------
// Deployments & Secure GitHub Actions Webhook
// ---------------------------------------------------------------------------

const createDeploymentSchema = z.object({
  appName: z.string().trim().min(2).max(100),
  environment: z.string().trim().min(2).max(40),
  version: z.string().trim().min(1).max(60),
  commitSha: z.string().trim().regex(/^[0-9a-fA-F]{7,40}$/, 'Commit SHA must be 7–40 hex characters.'),
  result: z.enum(['success', 'failed', 'in_progress', 'rolled_back']).default('success'),
  monitorId: z.string().trim().optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

app.get(
  '/api/deployments',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const rows = await db.query(
      `SELECT d.*, m.name AS monitor_name
       FROM deployments d
       LEFT JOIN monitors m ON m.id = d.monitor_id
       WHERE d.user_id = ?
       ORDER BY d.deployed_at DESC
       LIMIT 100`,
      [req.user!.id]
    );
    res.json({
      deployments: rows.map((r) => ({
        ...toDeploymentRow(r),
        monitor_name: r.monitor_name === null || r.monitor_name === undefined ? null : String(r.monitor_name),
      })),
    });
  })
);

app.post(
  '/api/deployments',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const parsed = createDeploymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid deployment data.' });
      return;
    }

    const db = getDb();
    let linkedMonitorId: string | null = null;
    if (parsed.data.monitorId) {
      if (!isValidUuid(parsed.data.monitorId)) {
        res.status(404).json({ error: 'Selected monitor not found.' });
        return;
      }
      const owned = await db.queryOne<{ id: string }>(
        'SELECT id FROM monitors WHERE id = ? AND user_id = ?',
        [parsed.data.monitorId, req.user!.id]
      );
      if (!owned) {
        res.status(404).json({ error: 'Selected monitor not found.' });
        return;
      }
      linkedMonitorId = owned.id;
    }

    const id = generateId();
    const now = Date.now();
    await db.execute(
      `INSERT INTO deployments
        (id, user_id, monitor_id, app_name, environment, version, commit_sha, result, source, deployed_at, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?)`,
      [
        id,
        req.user!.id,
        linkedMonitorId,
        parsed.data.appName,
        parsed.data.environment,
        parsed.data.version,
        parsed.data.commitSha.toLowerCase(),
        parsed.data.result,
        now,
        parsed.data.notes ?? null,
      ]
    );

    const createdRaw = await db.queryOne(
      `SELECT d.*, m.name AS monitor_name
       FROM deployments d LEFT JOIN monitors m ON m.id = d.monitor_id WHERE d.id = ?`,
      [id]
    );
    res.status(201).json({
      deployment: createdRaw
        ? {
            ...toDeploymentRow(createdRaw),
            monitor_name:
              createdRaw.monitor_name === null || createdRaw.monitor_name === undefined
                ? null
                : String(createdRaw.monitor_name),
          }
        : null,
    });
  })
);

// Helper endpoint allowing signed-in users to sign a sample webhook payload with THEIR own secret
// so they can verify HMAC-SHA256 verification and replay protection end-to-end.
app.post('/api/webhooks/github/sign-preview', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const payload = createDeploymentSchema.safeParse(req.body);
  if (!payload.success) {
    res.status(400).json({ error: payload.error.issues[0]?.message || 'Invalid sample payload.' });
    return;
  }
  const timestamp = String(Math.floor(Date.now() / 1000));
  const deliveryId = crypto.randomUUID();
  const rawBody = JSON.stringify({
    ...payload.data,
    statusPageSlug: req.user!.status_page_slug,
  });
  const signature = computeWebhookSignature(req.user!.webhook_secret, `${timestamp}.${rawBody}`);
  res.json({
    rawBody,
    headers: {
      'X-Loop-Signature-256': signature,
      'X-Loop-Timestamp': timestamp,
      'X-Loop-Delivery': deliveryId,
    },
  });
});

app.post(
  '/api/webhooks/github',
  webhookRateLimit,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const rawBody = req.rawBody ?? JSON.stringify(req.body ?? {});
    const body = (req.body ?? {}) as Record<string, unknown>;

    const slug = typeof body.statusPageSlug === 'string' ? sanitizeSlug(body.statusPageSlug) : '';
    const targetRaw = slug
      ? await db.queryOne('SELECT * FROM users WHERE status_page_slug = ?', [slug])
      : undefined;
    const targetUser = targetRaw ? toUserRow(targetRaw) : undefined;

    const secret = targetUser?.webhook_secret || process.env.GITHUB_WEBHOOK_SECRET || '';
    const signatureHeader =
      req.header('x-loop-signature-256') ||
      req.header('x-pulse-signature-256') ||
      req.header('x-hub-signature-256') ||
      undefined;
    const timestampHeader =
      req.header('x-loop-timestamp') || req.header('x-pulse-timestamp') || undefined;
    const deliveryId =
      req.header('x-loop-delivery') ||
      req.header('x-pulse-delivery') ||
      req.header('x-github-delivery') ||
      undefined;

    const alreadySeen = deliveryId
      ? Boolean(
          await db.queryOne('SELECT delivery_id FROM webhook_deliveries WHERE delivery_id = ?', [
            deliveryId,
          ])
        )
      : false;

    if (!targetUser && !process.env.GITHUB_WEBHOOK_SECRET) {
      metrics.webhookEventsRejected += 1;
      logStructured('warn', 'loop-api', 'webhook_rejected', {
        requestId: getRequestId(req, res),
        statusCode: 401,
        reason: 'unknown_target_or_unconfigured',
      });
      sendSafeError(res, req, 401, 'Webhook verification failed.');
      return;
    }

    const verification = verifyWebhookRequest({
      secret,
      rawBody,
      signatureHeader,
      timestampHeader,
      deliveryId,
      isDeliverySeen: () => alreadySeen,
    });

    if (!verification.valid) {
      metrics.webhookEventsRejected += 1;
      logStructured('warn', 'loop-api', 'webhook_rejected', {
        requestId: getRequestId(req, res),
        statusCode: verification.statusCode,
        reason: verification.reason,
      });
      sendSafeError(res, req, verification.statusCode, verification.reason || 'Webhook verification failed.');
      return;
    }

    const parsed = createDeploymentSchema.safeParse(body);
    if (!parsed.success || !targetUser) {
      res.status(400).json({ error: 'Invalid deployment webhook payload or unknown statusPageSlug.' });
      return;
    }

    const now = Date.now();
    const id = generateId();

    let linkedMonitorId: string | null = null;
    if (parsed.data.monitorId && isValidUuid(parsed.data.monitorId)) {
      const owned = await db.queryOne<{ id: string }>(
        'SELECT id FROM monitors WHERE id = ? AND user_id = ?',
        [parsed.data.monitorId, targetUser.id]
      );
      linkedMonitorId = owned?.id ?? null;
    }

    await db.withTransaction(async (tx) => {
      await tx.execute(
        'INSERT INTO webhook_deliveries (delivery_id, user_id, received_at) VALUES (?, ?, ?)',
        [deliveryId!, targetUser.id, now]
      );
      // Keep replay table bounded (timestamp skew window is ±300s)
      await tx.execute('DELETE FROM webhook_deliveries WHERE received_at < ?', [
        now - 24 * 60 * 60 * 1000,
      ]);
      await tx.execute(
        `INSERT INTO deployments
          (id, user_id, monitor_id, app_name, environment, version, commit_sha, result, source, deployed_at, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'github_webhook', ?, ?)`,
        [
          id,
          targetUser.id,
          linkedMonitorId,
          parsed.data.appName,
          parsed.data.environment,
          parsed.data.version,
          parsed.data.commitSha.toLowerCase(),
          parsed.data.result,
          now,
          parsed.data.notes ?? `Received via signed GitHub webhook (${deliveryId!.slice(0, 8)})`,
        ]
      );
    });

    metrics.webhookEventsAccepted += 1;
    const deploymentRaw = await db.queryOne('SELECT * FROM deployments WHERE id = ?', [id]);
    res.status(201).json({
      ok: true,
      deliveryId,
      deployment: deploymentRaw ? toDeploymentRow(deploymentRaw) : null,
    });
  })
);

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

app.get(
  '/api/notifications',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const rows = await db.query(
      `SELECT n.*, m.name AS monitor_name
       FROM notifications n
       LEFT JOIN monitors m ON m.id = n.monitor_id
       WHERE n.user_id = ?
       ORDER BY n.created_at DESC
       LIMIT 100`,
      [req.user!.id]
    );
    res.json({
      notifications: rows.map((r) => ({
        ...toNotificationRow(r),
        monitor_name: r.monitor_name === null || r.monitor_name === undefined ? null : String(r.monitor_name),
      })),
      smtpConfigured: isSmtpConfigured(),
    });
  })
);

app.post(
  '/api/notifications/test',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const notification = await dispatchNotification({
      userId: user.id,
      monitorId: null,
      incidentId: null,
      eventType: 'test_alert',
      recipientEmail: user.email,
      subject: '[Loop Test] Notification channel verified',
      body: `This is a test alert from Loop – Uptime & Deployment Monitoring Platform sent to ${user.email}.`,
    });
    res.status(201).json({ notification });
  })
);

app.post(
  '/api/notifications/:id/retry',
  requireAuth,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    if (!isValidUuid(req.params.id)) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    const updated = await retryNotification(req.params.id, req.user!.id);
    if (!updated) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    res.json({ notification: updated });
  })
);

// ---------------------------------------------------------------------------
// Public Status Pages (strictly scrubbed of URLs, headers, secrets, IPs)
// ---------------------------------------------------------------------------

app.get(
  '/api/status',
  asyncHandler(async (_req: Request, res: Response) => {
    const db = getDb();
    const pages = await db.query(
      `SELECT u.status_page_slug AS slug,
              u.status_page_title AS title,
              COUNT(m.id) AS public_services_count
       FROM users u
       JOIN monitors m ON m.user_id = u.id AND m.is_public = ?
       GROUP BY u.id, u.status_page_slug, u.status_page_title
       ORDER BY public_services_count DESC
       LIMIT 20`,
      [db.bool(true)]
    );
    res.json({
      pages: pages.map((p) => ({
        slug: String(p.slug),
        title: String(p.title),
        public_services_count: Number(p.public_services_count ?? 0),
      })),
    });
  })
);

app.get(
  '/api/status/:slug',
  statusRateLimit,
  asyncHandler(async (req: Request, res: Response) => {
    const db = getDb();
    const slug = sanitizeSlug(req.params.slug);
    const owner = await db.queryOne<{
      id: string;
      status_page_slug: string;
      status_page_title: string;
    }>('SELECT id, status_page_slug, status_page_title FROM users WHERE status_page_slug = ?', [slug]);

    if (!owner) {
      res.status(404).json({ error: 'Status page not found.' });
      return;
    }

    const publicMonitors = await db.query<{
      id: string;
      name: string;
      service_type: string;
      current_status: 'pending' | 'up' | 'degraded' | 'down';
      last_checked_at: string | number | null;
      last_latency_ms: string | number | null;
    }>(
      `SELECT id, name, service_type, current_status, last_checked_at, last_latency_ms
       FROM monitors
       WHERE user_id = ? AND is_public = ? AND enabled = ?
       ORDER BY name ASC`,
      [owner.id, db.bool(true), db.bool(true)]
    );

    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    const services = await Promise.all(
      publicMonitors.map(async (m) => {
        const checks = await db.query<{
          checked_at: string | number;
          ok: boolean | number;
          latency_ms: string | number;
        }>(
          `SELECT checked_at, ok, latency_ms FROM check_results
           WHERE monitor_id = ? AND checked_at >= ?
           ORDER BY checked_at DESC`,
          [m.id, now - 30 * dayMs]
        );

        const inputs = checks.map((c) => ({
          checkedAtMs: Number(c.checked_at),
          ok: c.ok === true || c.ok === 1,
          latencyMs: Number(c.latency_ms),
        }));

        return {
          id: m.id,
          name: m.name,
          serviceType: m.service_type,
          status: m.current_status,
          lastCheckedAt: m.last_checked_at === null ? null : Number(m.last_checked_at),
          avgLatency24hMs: computeUptimeMetrics(inputs, 24, now).avgLatencyMs,
          uptime24hPct: computeUptimeMetrics(inputs, 24, now).uptimePct,
          uptime7dPct: computeUptimeMetrics(inputs, 24 * 7, now).uptimePct,
          uptime30dPct: computeUptimeMetrics(inputs, 24 * 30, now).uptimePct,
          availabilityBuckets: buildAvailabilityBuckets(inputs, 30, 24 * dayMs, now),
        };
      })
    );

    // Public incidents — scrubbed of internal URLs and raw error strings
    const incidentsRaw = await db.query<{
      id: string;
      service_name: string;
      status: string;
      title: string;
      started_at: string | number;
      resolved_at: string | number | null;
      resolution_duration_sec: string | number | null;
    }>(
      `SELECT i.id, m.name AS service_name, i.status, i.title, i.started_at,
              i.resolved_at, i.resolution_duration_sec
       FROM incidents i
       JOIN monitors m ON m.id = i.monitor_id
       WHERE i.user_id = ? AND m.is_public = ?
       ORDER BY i.started_at DESC
       LIMIT 20`,
      [owner.id, db.bool(true)]
    );

    const incidents = incidentsRaw.map((i) => ({
      id: i.id,
      service_name: i.service_name,
      status: i.status,
      title: i.title,
      started_at: Number(i.started_at),
      resolved_at: i.resolved_at === null ? null : Number(i.resolved_at),
      resolution_duration_sec:
        i.resolution_duration_sec === null ? null : Number(i.resolution_duration_sec),
    }));

    const hasDown = services.some((s) => s.status === 'down');
    const hasDegraded = services.some((s) => s.status === 'degraded');
    const overallStatus =
      services.length === 0
        ? 'no_services'
        : hasDown
          ? 'major_outage'
          : hasDegraded
            ? 'degraded'
            : services.every((s) => s.status === 'pending')
              ? 'pending'
              : 'operational';

    res.json({
      slug: owner.status_page_slug,
      title: owner.status_page_title,
      overallStatus,
      updatedAt: now,
      services,
      activeIncidents: incidents.filter((i) => i.status !== 'resolved'),
      incidentHistory: incidents.filter((i) => i.status === 'resolved'),
    });
  })
);

if (options.registerTestRoutes) {
  options.registerTestRoutes(app);
}

// ---------------------------------------------------------------------------
// Unknown API route handler
// ---------------------------------------------------------------------------

app.use('/api/*', (req: Request, res: Response) => {
  sendSafeError(res, req, 404, 'API endpoint not found.');
});

// Centralized production-safe error handler
app.use(
  (
    err: Error & { status?: number; statusCode?: number; type?: string },
    req: AuthenticatedRequest,
    res: Response,
    _next: NextFunction
  ) => {
    const requestId = getRequestId(req, res);

    if (res.headersSent) {
      return;
    }

    if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
      logStructured('warn', 'loop-api', 'malformed_json_request', {
        requestId,
        method: req.method,
        path: req.path,
      });
      sendSafeError(res, req, 400, 'Malformed JSON request body.');
      return;
    }

    if (err?.type === 'entity.too.large' || err?.status === 413 || err?.statusCode === 413) {
      logStructured('warn', 'loop-api', 'payload_too_large', {
        requestId,
        method: req.method,
        path: req.path,
      });
      sendSafeError(res, req, 413, 'Request payload exceeds the allowed size limit.');
      return;
    }

    logStructured('error', 'loop-api', 'unhandled_error', {
      requestId,
      traceId: requestId,
      method: req.method,
      path: req.path,
      errorName: err?.name || 'Error',
      message: err?.message || 'Unknown error',
    });

    sendSafeError(res, req, 500, 'Something went wrong. Please try again.');
  }
);

  return { app, worker };
}

// ---------------------------------------------------------------------------
// Frontend Hosting (Vite dev middleware or static dist/)
// ---------------------------------------------------------------------------

export async function startServer() {
  for (const warning of appConfig.warnings) {
    logStructured('warn', 'loop-api', 'config_warning', { message: warning });
  }

  // PostgreSQL connection is strictly enforced in production (fail fast, no SQLite fallback)
  const db = await initDb();
  const { app, worker } = createApp();
  logStructured('info', 'loop-api', 'database_initialized', {
    dialect: db.dialect,
    mode: appConfig.mode,
    workerMode: worker ? 'embedded' : 'external',
  });

  // Start embedded background monitoring worker only in single-process mode
  if (worker) {
    worker.start();
  }

  const httpServer = http.createServer(app);
  let vite: Awaited<ReturnType<typeof createViteServer>> | undefined;

  if (!isProduction) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    // Vite 8.4.6 still injects /@vite/client even when hmr is false and
    // defaults the client WebSocket port to 24678 unless server.ws.server is
    // attached to the shared HTTP server.
    vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !disableHmr,
        ws: { server: httpServer },
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    logStructured('info', 'loop-api', 'server_listening', {
      port: PORT,
      mode: appConfig.mode,
      databaseDialect: db.dialect,
      workerMode: worker ? 'embedded' : 'external',
    });
  });

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (worker) {
      worker.stop();
      await worker.waitForIdle(10_000);
    }
    const closeHttp = () => {
      httpServer.close(() => {
        void closeDb().finally(() => process.exit(0));
      });
    };
    if (vite) {
      vite.close().then(closeHttp, closeHttp);
    } else {
      closeHttp();
    }
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

const isDirectExecution =
  typeof process.argv[1] === 'string' &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectExecution) {
  startServer().catch((err) => {
    logStructured('error', 'loop-api', 'startup_failed', {
      error: err instanceof Error ? err.message : String(err),
    });
    process.exit(1);
  });
}
