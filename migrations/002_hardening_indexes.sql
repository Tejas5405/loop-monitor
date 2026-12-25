-- Loop – Uptime & Deployment Monitoring Platform
-- Hardening Migration (002_hardening_indexes.sql)
--
-- Adds concurrency-safety and maintenance indexes:
-- 1. Guarantees at most one active/acknowledged incident per monitor across concurrent workers.
-- 2. Speeds up expired revoked_tokens cleanup.
-- 3. Speeds up 24h webhook_deliveries replay-table pruning.

CREATE UNIQUE INDEX IF NOT EXISTS idx_incidents_one_open_per_monitor
  ON incidents(monitor_id)
  WHERE status IN ('active', 'acknowledged');

CREATE INDEX IF NOT EXISTS idx_revoked_tokens_exp
  ON revoked_tokens(exp);

CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_received_at
  ON webhook_deliveries(received_at);
