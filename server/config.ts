/**
 * Loop – Startup Configuration & Validation Module
 *
 * Pure, testable configuration parsing and fail-fast validation for
 * development, testing, Docker Compose, and production deployments.
 * Never logs or includes secret values in error messages.
 */
import { assertAuthConfig } from './auth';
import { resolveDatabaseConfig } from './db';

export interface ValidatedAppConfig {
  mode: 'development' | 'production' | 'test';
  isProduction: boolean;
  port: number;
  workerMetricsPort: number;
  enableEmbeddedWorker: boolean;
  allowedOrigins: string[];
  databaseDialect: 'postgres' | 'sqlite';
  googleClientId: string | null;
  warnings: string[];
}

const PLACEHOLDER_PATTERNS = [
  /^change_me/i,
  /replace[-_ ]?with/i,
  /^your[-_ ]/i,
  /^todo/i,
  /^secret$/i,
  /^password$/i,
];

export function isPlaceholderValue(value: string): boolean {
  const trimmed = value.trim();
  return PLACEHOLDER_PATTERNS.some((re) => re.test(trimmed));
}

export function parsePort(raw: string | undefined, fallback: number, name: string): number {
  if (!raw || raw.trim() === '') return fallback;
  const parsed = Number(raw.trim());
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`Invalid ${name}="${raw}". Must be an integer between 1 and 65535.`);
  }
  return parsed;
}

export function resolveEmbeddedWorkerEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = env.ENABLE_EMBEDDED_WORKER?.trim().toLowerCase();
  if (raw === 'true' || raw === '1' || raw === 'yes') return true;
  if (raw === 'false' || raw === '0' || raw === 'no') return false;
  if (raw && raw !== '') {
    throw new Error(
      `Invalid ENABLE_EMBEDDED_WORKER="${raw}". Expected "true" or "false".`
    );
  }
  // Default: embedded in single-process local dev; separated in production/Docker/ECS
  return env.NODE_ENV !== 'production';
}

export function parseAllowedOrigins(
  raw: string | undefined,
  isProduction: boolean
): string[] {
  if (!raw || raw.trim() === '') return [];
  const entries = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  const normalized: string[] = [];
  for (const entry of entries) {
    if (entry === '*') {
      if (isProduction) {
        throw new Error(
          'Wildcard "*" is not permitted in ALLOWED_ORIGINS when NODE_ENV=production. Specify explicit https:// origins.'
        );
      }
      throw new Error(
        'Wildcard "*" is not permitted in ALLOWED_ORIGINS for authenticated endpoints. Specify explicit origins.'
      );
    }

    let url: URL;
    try {
      url = new URL(entry);
    } catch {
      throw new Error(`Invalid origin "${entry}" in ALLOWED_ORIGINS. Expected full http:// or https:// origin.`);
    }

    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error(`Invalid origin protocol in ALLOWED_ORIGINS for "${entry}". Use http:// or https://.`);
    }

    normalized.push(url.origin);
  }

  return Array.from(new Set(normalized));
}

export function validateStartupConfig(
  env: NodeJS.ProcessEnv = process.env,
  role: 'api' | 'worker' = 'api'
): ValidatedAppConfig {
  const nodeEnv = env.NODE_ENV?.trim().toLowerCase() || 'development';
  const isProduction = nodeEnv === 'production';
  const mode: ValidatedAppConfig['mode'] = isProduction
    ? 'production'
    : nodeEnv === 'test'
      ? 'test'
      : 'development';

  const warnings: string[] = [];
  const port = parsePort(env.PORT, 3000, 'PORT');
  const workerMetricsPort = parsePort(env.WORKER_METRICS_PORT, 9100, 'WORKER_METRICS_PORT');
  const enableEmbeddedWorker = role === 'api' ? resolveEmbeddedWorkerEnabled(env) : false;
  const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS, isProduction);

  // Validate DB adapter rules (throws on prod without PostgreSQL or invalid URI)
  const dbConfig = resolveDatabaseConfig(env);

  // Validate auth secrets for API role (and fail fast on placeholder secrets in prod)
  if (role === 'api') {
    assertAuthConfig(env);
    const jwtSecret = env.JWT_SECRET?.trim() || '';
    if (isProduction && isPlaceholderValue(jwtSecret)) {
      throw new Error(
        'JWT_SECRET appears to be a placeholder value. Set a cryptographically random secret (>= 32 chars) in production.'
      );
    }
    if (isProduction && allowedOrigins.length === 0) {
      warnings.push(
        'ALLOWED_ORIGINS is empty; API accepts same-origin requests only (cross-origin browser requests are blocked).'
      );
    }
  }

  // Warn about placeholder SMTP or webhook config without failing if optional
  if (isProduction && env.GITHUB_WEBHOOK_SECRET && isPlaceholderValue(env.GITHUB_WEBHOOK_SECRET)) {
    throw new Error(
      'GITHUB_WEBHOOK_SECRET appears to be a placeholder value. Unset it or provide a real signing secret.'
    );
  }

  if (isProduction && dbConfig.connectionString) {
    try {
      const parsed = new URL(dbConfig.connectionString);
      if (isPlaceholderValue(decodeURIComponent(parsed.password || ''))) {
        throw new Error(
          'DATABASE_URL contains a placeholder password. Replace it with a real credential before starting in production.'
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('placeholder password')) {
        throw err;
      }
      throw new Error(
        'DATABASE_URL could not be parsed as a valid PostgreSQL URI. Check URL-encoding of special characters in the password.'
      );
    }
  }

  const rawGoogleClientId =
    env.GOOGLE_CLIENT_ID?.trim() || env.VITE_GOOGLE_CLIENT_ID?.trim() || '';
  const googleClientId = rawGoogleClientId.length > 0 ? rawGoogleClientId : null;
  if (googleClientId && isPlaceholderValue(googleClientId)) {
    if (isProduction) {
      throw new Error(
        'GOOGLE_CLIENT_ID appears to be a placeholder value. Unset it or provide a real Google OAuth Web Client ID.'
      );
    }
    warnings.push(
      'GOOGLE_CLIENT_ID appears to be a placeholder value; Google Sign-In will fail until configured.'
    );
  }
  if (!googleClientId && role === 'api') {
    warnings.push(
      'GOOGLE_CLIENT_ID is unset; Google Sign-In is disabled while email/password authentication remains active.'
    );
  }

  if (!env.SMTP_HOST?.trim()) {
    warnings.push('SMTP_HOST is unset; alert notifications will be logged as structured stdout events.');
  }

  return {
    mode,
    isProduction,
    port,
    workerMetricsPort,
    enableEmbeddedWorker,
    allowedOrigins,
    databaseDialect: dbConfig.dialect,
    googleClientId,
    warnings,
  };
}
