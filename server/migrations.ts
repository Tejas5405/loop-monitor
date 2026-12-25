/**
 * Loop – Advisory-Locked PostgreSQL Migration Runner
 *
 * Uses a PostgreSQL session advisory lock (`pg_advisory_lock`) so concurrent
 * replicas or init containers cannot apply migrations simultaneously.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Pool } from 'pg';

const MIGRATION_LOCK_KEY = 724915021;

export interface MigrationResult {
  applied: string[];
  skipped: string[];
}

export async function runPostgresMigrations(
  pool: Pool,
  migrationsDir: string = path.resolve(process.cwd(), 'migrations')
): Promise<MigrationResult> {
  const client = await pool.connect();
  const applied: string[] = [];
  const skipped: string[] = [];

  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at BIGINT NOT NULL
      );
    `);

    const existingRows = await client.query<{ version: string }>(
      'SELECT version FROM schema_migrations ORDER BY version ASC'
    );
    const alreadyApplied = new Set(existingRows.rows.map((r) => r.version));

    if (!fs.existsSync(migrationsDir)) {
      throw new Error(`Migrations directory not found: ${migrationsDir}`);
    }

    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort((a, b) => a.localeCompare(b));

    for (const file of files) {
      if (alreadyApplied.has(file)) {
        skipped.push(file);
        continue;
      }

      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations (version, applied_at) VALUES ($1, $2)',
          [file, Date.now()]
        );
        await client.query('COMMIT');
        applied.push(file);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(
          `Migration ${file} failed and was rolled back: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }

    return { applied, skipped };
  } finally {
    try {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]);
    } catch {
      // Lock is released automatically when connection closes on error
    }
    client.release();
  }
}
