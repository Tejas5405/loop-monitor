/**
 * Loop – Database Adapter Facade & Configuration Guard
 *
 * Explicit selection rules (zero silent fallback):
 * 1. If DATABASE_URL is set, it MUST be a valid postgres:// or postgresql:// URI
 *    and the PostgreSQL adapter is used. Connection failure aborts startup.
 * 2. If NODE_ENV === 'production', DATABASE_URL is mandatory (SQLite is refused).
 * 3. Outside production with DATABASE_URL unset, SQLite (node:sqlite) is used at
 *    PULSE_DB_PATH (default ./data/pulse.sqlite).
 */
import crypto from 'node:crypto';
import path from 'node:path';
import { createPostgresAdapter } from './db-postgres';
import { createSqliteAdapter } from './db-sqlite';
import { type DbAdapter, type DbDialect, type MonitorRow } from './db-types';

export * from './db-types';

export interface ResolvedDbConfig {
  dialect: DbDialect;
  connectionString?: string;
  sqlitePath?: string;
}

export function resolveDatabaseConfig(env: NodeJS.ProcessEnv = process.env): ResolvedDbConfig {
  const isProd = env.NODE_ENV === 'production';
  const databaseUrl = env.DATABASE_URL?.trim();
  const explicitClient = env.PULSE_DB_CLIENT?.trim().toLowerCase();

  if (explicitClient && explicitClient !== 'postgres' && explicitClient !== 'sqlite') {
    throw new Error(
      `Invalid PULSE_DB_CLIENT="${explicitClient}". Expected "postgres" or "sqlite".`
    );
  }

  if (databaseUrl && explicitClient !== 'sqlite') {
    if (!/^postgres(ql)?:\/\//i.test(databaseUrl)) {
      throw new Error(
        'Invalid DATABASE_URL protocol. PostgreSQL URLs must start with postgres:// or postgresql://.'
      );
    }
    return { dialect: 'postgres', connectionString: databaseUrl };
  }

  if (explicitClient === 'postgres') {
    throw new Error(
      'PULSE_DB_CLIENT=postgres requires DATABASE_URL to be set to a valid postgresql:// URI.'
    );
  }

  if (isProd) {
    throw new Error(
      'Production mode (NODE_ENV=production) requires DATABASE_URL pointing to PostgreSQL. Silent fallback to SQLite is disabled.'
    );
  }

  const sqlitePath = env.PULSE_DB_PATH?.trim() || path.resolve(process.cwd(), 'data', 'pulse.sqlite');
  return { dialect: 'sqlite', sqlitePath };
}

let activeAdapter: DbAdapter | null = null;

export async function initDb(env: NodeJS.ProcessEnv = process.env): Promise<DbAdapter> {
  if (activeAdapter) return activeAdapter;

  const config = resolveDatabaseConfig(env);
  if (config.dialect === 'postgres' && config.connectionString) {
    const pgAdapter = createPostgresAdapter(config.connectionString);
    try {
      await pgAdapter.ping();
    } catch (err) {
      await pgAdapter.close().catch(() => {});
      throw new Error(
        `Failed to connect to PostgreSQL (no SQLite fallback permitted): ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
    activeAdapter = pgAdapter;
    return activeAdapter;
  }

  const sqliteAdapter = createSqliteAdapter(
    config.sqlitePath || path.resolve(process.cwd(), 'data', 'pulse.sqlite')
  );
  activeAdapter = sqliteAdapter;
  return activeAdapter;
}

export function getDb(): DbAdapter {
  if (!activeAdapter) {
    const config = resolveDatabaseConfig();
    if (config.dialect === 'postgres') {
      throw new Error('PostgreSQL database adapter has not been initialized. Await initDb() at startup.');
    }
    activeAdapter = createSqliteAdapter(
      config.sqlitePath || path.resolve(process.cwd(), 'data', 'pulse.sqlite')
    );
  }
  return activeAdapter;
}

export function getDbDialect(): DbDialect {
  return getDb().dialect;
}

export async function closeDb(): Promise<void> {
  if (activeAdapter) {
    const current = activeAdapter;
    activeAdapter = null;
    await current.close();
  }
}

export async function claimDueMonitors(
  workerId: string,
  limit: number,
  leaseDurationMs: number = 30_000,
  nowMs: number = Date.now()
): Promise<MonitorRow[]> {
  return getDb().claimDueMonitors(workerId, limit, leaseDurationMs, nowMs);
}

export function generateId(): string {
  return crypto.randomUUID();
}

export function generateWebhookSecret(): string {
  return `whsec_${crypto.randomBytes(24).toString('hex')}`;
}
