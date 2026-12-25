/**
 * Loop – Local Development & Isolated Test SQLite Adapter (Node 22 native node:sqlite)
 *
 * Explicitly separated from PostgreSQL. Never selected automatically in production
 * when DATABASE_URL is configured or required.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import {
  type DbAdapter,
  type DbExecutor,
  type MonitorRow,
  toMonitorRow,
} from './db-types';

function toSqliteParams(params: unknown[]): SQLInputValue[] {
  return params.map((p) => {
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (p === undefined) return null;
    return p as SQLInputValue;
  });
}

function runSqliteSchemaMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      password_hash TEXT,
      role TEXT NOT NULL DEFAULT 'user',
      status_page_slug TEXT NOT NULL UNIQUE,
      status_page_title TEXT NOT NULL,
      webhook_secret TEXT NOT NULL,
      monitor_quota INTEGER NOT NULL DEFAULT 25,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_identities (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      provider TEXT NOT NULL CHECK (provider IN ('google')),
      provider_subject TEXT NOT NULL,
      provider_email TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE (provider, provider_subject),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_user_identities_user_id ON user_identities(user_id);
    CREATE INDEX IF NOT EXISTS idx_user_identities_provider_email ON user_identities(provider, provider_email);

    CREATE TABLE IF NOT EXISTS revoked_tokens (
      jti TEXT PRIMARY KEY,
      exp INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_revoked_tokens_exp ON revoked_tokens(exp);

    CREATE TABLE IF NOT EXISTS monitors (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      service_type TEXT NOT NULL DEFAULT 'https',
      http_method TEXT NOT NULL DEFAULT 'GET',
      interval_sec INTEGER NOT NULL DEFAULT 60,
      timeout_ms INTEGER NOT NULL DEFAULT 8000,
      expected_status_min INTEGER NOT NULL DEFAULT 200,
      expected_status_max INTEGER NOT NULL DEFAULT 299,
      failure_threshold INTEGER NOT NULL DEFAULT 2,
      enabled INTEGER NOT NULL DEFAULT 1,
      is_public INTEGER NOT NULL DEFAULT 0,
      current_status TEXT NOT NULL DEFAULT 'pending',
      consecutive_failures INTEGER NOT NULL DEFAULT 0,
      last_checked_at INTEGER,
      last_latency_ms INTEGER,
      last_status_code INTEGER,
      last_error TEXT,
      next_check_at INTEGER NOT NULL,
      lease_owner TEXT,
      lease_until INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_monitors_user ON monitors(user_id);
    CREATE INDEX IF NOT EXISTS idx_monitors_due ON monitors(enabled, next_check_at, lease_until);

    CREATE TABLE IF NOT EXISTS check_results (
      id TEXT PRIMARY KEY,
      monitor_id TEXT NOT NULL,
      checked_at INTEGER NOT NULL,
      ok INTEGER NOT NULL,
      status_code INTEGER,
      latency_ms INTEGER NOT NULL,
      error_type TEXT,
      error_message TEXT,
      resolved_ip TEXT,
      redirect_count INTEGER NOT NULL DEFAULT 0,
      security_blocked INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (monitor_id) REFERENCES monitors(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_checks_monitor_time ON check_results(monitor_id, checked_at DESC);

    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      monitor_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      trigger_failures INTEGER NOT NULL DEFAULT 1,
      started_at INTEGER NOT NULL,
      acknowledged_at INTEGER,
      resolved_at INTEGER,
      resolution_duration_sec INTEGER,
      resolution_note TEXT,
      FOREIGN KEY (monitor_id) REFERENCES monitors(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_incidents_user_status ON incidents(user_id, status, started_at DESC);
    CREATE INDEX IF NOT EXISTS idx_incidents_monitor_status ON incidents(monitor_id, status);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_incidents_one_open_per_monitor
      ON incidents(monitor_id)
      WHERE status IN ('active', 'acknowledged');

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      monitor_id TEXT,
      incident_id TEXT,
      event_type TEXT NOT NULL,
      recipient_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      delivery_status TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 1,
      error_message TEXT,
      created_at INTEGER NOT NULL,
      last_attempt_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (monitor_id) REFERENCES monitors(id) ON DELETE SET NULL,
      FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_notifications_user_time ON notifications(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS deployments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      monitor_id TEXT,
      app_name TEXT NOT NULL,
      environment TEXT NOT NULL,
      version TEXT NOT NULL,
      commit_sha TEXT NOT NULL,
      result TEXT NOT NULL DEFAULT 'success',
      source TEXT NOT NULL DEFAULT 'manual',
      deployed_at INTEGER NOT NULL,
      notes TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (monitor_id) REFERENCES monitors(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_deployments_user_time ON deployments(user_id, deployed_at DESC);

    CREATE TABLE IF NOT EXISTS webhook_deliveries (
      delivery_id TEXT PRIMARY KEY,
      user_id TEXT,
      received_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_received_at ON webhook_deliveries(received_at);
  `);

  // Non-destructive upgrade for existing SQLite databases where users.password_hash was NOT NULL
  const userColumns = db.prepare('PRAGMA table_info(users)').all() as Array<{
    name: string;
    notnull: number;
  }>;
  const passwordCol = userColumns.find((col) => col.name === 'password_hash');
  if (passwordCol && Number(passwordCol.notnull) === 1) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.exec(`
        CREATE TABLE users_new (
          id TEXT PRIMARY KEY,
          email TEXT NOT NULL UNIQUE,
          full_name TEXT NOT NULL,
          password_hash TEXT,
          role TEXT NOT NULL DEFAULT 'user',
          status_page_slug TEXT NOT NULL UNIQUE,
          status_page_title TEXT NOT NULL,
          webhook_secret TEXT NOT NULL,
          monitor_quota INTEGER NOT NULL DEFAULT 25,
          created_at INTEGER NOT NULL
        );

        INSERT INTO users_new
          (id, email, full_name, password_hash, role, status_page_slug, status_page_title, webhook_secret, monitor_quota, created_at)
        SELECT
          id, email, full_name, password_hash, role, status_page_slug, status_page_title, webhook_secret, monitor_quota, created_at
        FROM users;

        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
      `);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      db.exec('PRAGMA foreign_keys = ON;');
      throw err;
    }
    db.exec('PRAGMA foreign_keys = ON;');
    const fkIssues = db.prepare('PRAGMA foreign_key_check;').all();
    if (fkIssues.length > 0) {
      throw new Error('SQLite foreign key integrity check failed after users table migration.');
    }
  }
}

export function createSqliteAdapter(dbPath: string): DbAdapter {
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec('PRAGMA journal_mode = WAL;');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  sqlite.exec('PRAGMA busy_timeout = 5000;');
  runSqliteSchemaMigrations(sqlite);

  let inTx = false;

  const executor: DbExecutor = {
    dialect: 'sqlite',
    bool: (value: boolean) => (value ? 1 : 0),

    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      return sqlite.prepare(sql).all(...toSqliteParams(params)) as unknown as T[];
    },

    async queryOne<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ): Promise<T | undefined> {
      return sqlite.prepare(sql).get(...toSqliteParams(params)) as unknown as T | undefined;
    },

    async execute(sql: string, params: unknown[] = []): Promise<{ rowCount: number }> {
      const res = sqlite.prepare(sql).run(...toSqliteParams(params));
      return { rowCount: Number(res.changes ?? 0) };
    },
  };

  const adapter: DbAdapter = {
    ...executor,

    async withTransaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
      if (inTx) {
        return fn(executor);
      }
      inTx = true;
      sqlite.exec('BEGIN IMMEDIATE;');
      try {
        const result = await fn(executor);
        sqlite.exec('COMMIT;');
        return result;
      } catch (err) {
        sqlite.exec('ROLLBACK;');
        throw err;
      } finally {
        inTx = false;
      }
    },

    async claimDueMonitors(
      workerId: string,
      limit: number,
      leaseDurationMs: number = 30_000,
      nowMs: number = Date.now()
    ): Promise<MonitorRow[]> {
      const leaseUntil = nowMs + leaseDurationMs;
      sqlite.exec('BEGIN IMMEDIATE;');
      try {
        const candidates = sqlite
          .prepare(
            `SELECT * FROM monitors
             WHERE enabled = 1
               AND next_check_at <= ?
               AND (lease_until IS NULL OR lease_until < ?)
             ORDER BY next_check_at ASC
             LIMIT ?`
          )
          .all(nowMs, nowMs, limit) as unknown as Array<Record<string, unknown>>;

        const updateStmt = sqlite.prepare(
          `UPDATE monitors
           SET lease_owner = ?, lease_until = ?
           WHERE id = ? AND (lease_until IS NULL OR lease_until < ?)`
        );

        const claimed: MonitorRow[] = [];
        for (const row of candidates) {
          const result = updateStmt.run(workerId, leaseUntil, String(row.id), nowMs);
          if (Number(result.changes) === 1) {
            claimed.push(toMonitorRow({ ...row, lease_owner: workerId, lease_until: leaseUntil }));
          }
        }

        sqlite.exec('COMMIT;');
        return claimed;
      } catch (err) {
        sqlite.exec('ROLLBACK;');
        throw err;
      }
    },

    async ping(): Promise<void> {
      sqlite.prepare('SELECT 1 AS ok').get();
    },

    async close(): Promise<void> {
      sqlite.close();
    },
  };

  return adapter;
}
