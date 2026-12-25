/**
 * Loop – Standalone PostgreSQL Migration CLI
 *
 * Run via `npm run migrate` or as a dedicated one-shot Docker Compose / ECS init task
 * before starting API or worker replicas.
 */
import 'dotenv/config';
import { createPostgresAdapter } from './db-postgres';
import { runPostgresMigrations } from './migrations';

async function main() {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString || !/^postgres(ql)?:\/\//i.test(connectionString)) {
    throw new Error(
      'DATABASE_URL must be set to a valid postgresql:// connection string before running migrations.'
    );
  }

  const adapter = createPostgresAdapter(connectionString);
  try {
    await adapter.ping();
    const result = await runPostgresMigrations(adapter.getPool());
    console.log(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'info',
        service: 'loop-migrate',
        event: 'migrations_completed',
        applied: result.applied,
        skipped: result.skipped,
      })
    );
  } finally {
    await adapter.close();
  }
}

main().catch((err) => {
  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'error',
      service: 'loop-migrate',
      event: 'migrations_failed',
      error: err instanceof Error ? err.message : String(err),
    })
  );
  process.exit(1);
});
