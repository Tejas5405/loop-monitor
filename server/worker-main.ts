/**
 * Loop – Standalone Background Monitoring Worker Entrypoint
 *
 * Run via `npm run worker` or as an independent Docker Compose / ECS Fargate service.
 * Exposes internal-only /health and /metrics endpoints (default port 9100) for
 * container healthchecks and Prometheus scraping — never expose publicly.
 */
import 'dotenv/config';
import http from 'node:http';
import { validateStartupConfig } from './config';
import { closeDb, getDb, initDb } from './db';
import { logStructured, metrics } from './metrics';
import { LoopWorker, queueProvider } from './worker';

async function main() {
  const config = validateStartupConfig(process.env, 'worker');
  for (const warning of config.warnings) {
    logStructured('warn', 'loop-worker', 'config_warning', { message: warning });
  }

  const db = await initDb();
  logStructured('info', 'loop-worker', 'database_initialized', {
    dialect: db.dialect,
    mode: config.mode,
  });

  const worker = new LoopWorker();
  worker.start();

  // Execute an initial cycle shortly after startup so monitors don't wait a full interval
  void worker.runCycle();

  // Internal-only HTTP server for liveness/readiness and Prometheus scraping
  const internalServer = http.createServer(async (req, res) => {
    const path = (req.url || '/').split('?')[0];

    if (path === '/health' || path === '/health/ready') {
      try {
        await getDb().ping();
        const body = JSON.stringify({
          status: worker.isRunning() ? 'ready' : 'stopping',
          service: 'loop-worker',
          workerId: worker.getWorkerId(),
          dialect: db.dialect,
          busy: worker.isBusy(),
          dueChecks: await queueProvider.getDueCount(),
          lastCycleMs: metrics.workerLastCycleMs,
          lastRunAt: metrics.workerLastRunAt || null,
        });
        res.writeHead(worker.isRunning() ? 200 : 503, {
          'Content-Type': 'application/json; charset=utf-8',
        });
        res.end(body);
      } catch (err) {
        logStructured('error', 'loop-worker', 'health_check_failed', {
          error: err instanceof Error ? err.message : 'Database check failed',
        });
        res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(
          JSON.stringify({
            status: 'not_ready',
            error: 'Service dependencies are not ready.',
          })
        );
      }
      return;
    }

    if (path === '/metrics') {
      try {
        const activeDb = getDb();
        const totals = await activeDb.queryOne<{
          monitors_total: string | number;
          monitors_enabled: string | number;
          active_incidents: string | number;
        }>(
          `SELECT
            (SELECT COUNT(*) FROM monitors) AS monitors_total,
            (SELECT COUNT(*) FROM monitors WHERE enabled = ?) AS monitors_enabled,
            (SELECT COUNT(*) FROM incidents WHERE status IN ('active', 'acknowledged')) AS active_incidents`,
          [activeDb.bool(true)]
        );

        res.writeHead(200, {
          'Content-Type': 'text/plain; version=0.0.4; charset=utf-8',
        });
        res.end(
          metrics.toPrometheusText({
            monitorsTotal: Number(totals?.monitors_total ?? 0),
            monitorsEnabled: Number(totals?.monitors_enabled ?? 0),
            activeIncidents: Number(totals?.active_incidents ?? 0),
            dueMonitorsQueueDepth: await queueProvider.getDueCount(),
          })
        );
      } catch (err) {
        logStructured('error', 'loop-worker', 'metrics_collection_failed', {
          error: err instanceof Error ? err.message : 'unknown error',
        });
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('# metrics temporarily unavailable\n');
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  internalServer.listen(config.workerMetricsPort, '0.0.0.0', () => {
    logStructured('info', 'loop-worker', 'internal_metrics_listening', {
      port: config.workerMetricsPort,
      workerId: worker.getWorkerId(),
    });
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logStructured('info', 'loop-worker', 'shutdown_initiated', {
      signal,
      workerId: worker.getWorkerId(),
    });
    worker.stop();
    await worker.waitForIdle(15_000);
    internalServer.close(() => {
      void closeDb().finally(() => process.exit(0));
    });
    // Force exit safety timer if sockets hang
    setTimeout(() => process.exit(0), 20_000).unref();
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  logStructured('error', 'loop-worker', 'startup_failed', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
