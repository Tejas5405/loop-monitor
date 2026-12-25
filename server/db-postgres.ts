/**
 * Loop – Production PostgreSQL Database Adapter (node-postgres / pg Pool)
 *
 * Uses parameterized queries, explicit transaction boundaries, connection pool
 * limits/timeouts, safe shutdown (`pool.end()`), and `SELECT ... FOR UPDATE SKIP LOCKED`
 * for concurrent multi-worker monitor lease claiming.
 */
import pg from 'pg';
import {
  convertPlaceholdersToPg,
  type DbAdapter,
  type DbExecutor,
  type MonitorRow,
  toMonitorRow,
} from './db-types';

const { Pool } = pg;

export interface PostgresAdapter extends DbAdapter {
  getPool(): pg.Pool;
}

function createExecutor(client: pg.Pool | pg.PoolClient): DbExecutor {
  return {
    dialect: 'postgres',
    bool: (value: boolean) => value,

    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const pgSql = convertPlaceholdersToPg(sql);
      const res = await client.query(pgSql, params);
      return res.rows as T[];
    },

    async queryOne<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ): Promise<T | undefined> {
      const pgSql = convertPlaceholdersToPg(sql);
      const res = await client.query(pgSql, params);
      return res.rows[0] as T | undefined;
    },

    async execute(sql: string, params: unknown[] = []): Promise<{ rowCount: number }> {
      const pgSql = convertPlaceholdersToPg(sql);
      const res = await client.query(pgSql, params);
      return { rowCount: res.rowCount ?? 0 };
    },
  };
}

export function createPostgresAdapter(connectionString: string): PostgresAdapter {
  const maxPoolSize = Math.max(2, Math.min(50, Number(process.env.PG_POOL_MAX || 10)));
  const useSsl = process.env.PG_SSL === 'true' || process.env.DATABASE_SSL === 'true';
  const rejectUnauthorized = process.env.PG_SSL_REJECT_UNAUTHORIZED !== 'false';
  const statementTimeoutMs = Math.max(1000, Number(process.env.PG_STATEMENT_TIMEOUT_MS || 15000));

  const pool = new Pool({
    connectionString,
    max: maxPoolSize,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: statementTimeoutMs,
    ssl: useSsl ? { rejectUnauthorized } : undefined,
  });

  pool.on('error', (err) => {
    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'error',
        service: 'loop-db',
        event: 'postgres_pool_idle_error',
        error: err.message,
      })
    );
  });

  const baseExecutor = createExecutor(pool);

  const adapter: PostgresAdapter = {
    ...baseExecutor,

    getPool(): pg.Pool {
      return pool;
    },

    async withTransaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const txExecutor = createExecutor(client);
        const result = await fn(txExecutor);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // Ignore rollback error if connection is already broken
        }
        throw err;
      } finally {
        client.release();
      }
    },

    /**
     * Atomically claims due monitor checks using `SELECT ... FOR UPDATE SKIP LOCKED`.
     * Commits immediately after setting leases so no database lock is held during HTTP probes.
     */
    async claimDueMonitors(
      workerId: string,
      limit: number,
      leaseDurationMs: number = 30_000,
      nowMs: number = Date.now()
    ): Promise<MonitorRow[]> {
      const leaseUntil = nowMs + leaseDurationMs;
      const client = await pool.connect();

      try {
        await client.query('BEGIN');

        const selected = await client.query(
          `SELECT * FROM monitors
           WHERE enabled = TRUE
             AND next_check_at <= $1
             AND (lease_until IS NULL OR lease_until < $2)
           ORDER BY next_check_at ASC
           LIMIT $3
           FOR UPDATE SKIP LOCKED`,
          [nowMs, nowMs, limit]
        );

        if (selected.rows.length === 0) {
          await client.query('COMMIT');
          return [];
        }

        const ids = selected.rows.map((r) => String(r.id));
        const updated = await client.query(
          `UPDATE monitors
           SET lease_owner = $1, lease_until = $2
           WHERE id = ANY($3::uuid[])
           RETURNING *`,
          [workerId, leaseUntil, ids]
        );

        await client.query('COMMIT');
        return updated.rows.map((row) => toMonitorRow(row));
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // Ignore rollback error if connection was dropped
        }
        throw err;
      } finally {
        client.release();
      }
    },

    async ping(): Promise<void> {
      await pool.query('SELECT 1 AS ok');
    },

    async close(): Promise<void> {
      await pool.end();
    },
  };

  return adapter;
}
