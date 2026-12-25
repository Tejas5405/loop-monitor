-- Loop – Uptime & Deployment Monitoring Platform
-- Production PostgreSQL Schema Migration (001_initial_postgres.sql)

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  status_page_slug TEXT NOT NULL UNIQUE,
  status_page_title TEXT NOT NULL,
  webhook_secret TEXT NOT NULL,
  monitor_quota INTEGER NOT NULL DEFAULT 25,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS revoked_tokens (
  jti TEXT PRIMARY KEY,
  exp BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS monitors (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  service_type TEXT NOT NULL DEFAULT 'https' CHECK (service_type IN ('website', 'api', 'http', 'https')),
  http_method TEXT NOT NULL DEFAULT 'GET' CHECK (http_method IN ('GET', 'HEAD')),
  interval_sec INTEGER NOT NULL DEFAULT 60 CHECK (interval_sec BETWEEN 30 AND 3600),
  timeout_ms INTEGER NOT NULL DEFAULT 8000 CHECK (timeout_ms BETWEEN 1000 AND 15000),
  expected_status_min INTEGER NOT NULL DEFAULT 200,
  expected_status_max INTEGER NOT NULL DEFAULT 299,
  failure_threshold INTEGER NOT NULL DEFAULT 2 CHECK (failure_threshold BETWEEN 1 AND 10),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  current_status TEXT NOT NULL DEFAULT 'pending' CHECK (current_status IN ('pending', 'up', 'degraded', 'down')),
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  last_checked_at BIGINT,
  last_latency_ms INTEGER,
  last_status_code INTEGER,
  last_error TEXT,
  next_check_at BIGINT NOT NULL,
  lease_owner TEXT,
  lease_until BIGINT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_monitors_user ON monitors(user_id);
CREATE INDEX IF NOT EXISTS idx_monitors_due ON monitors(enabled, next_check_at, lease_until);

CREATE TABLE IF NOT EXISTS check_results (
  id UUID PRIMARY KEY,
  monitor_id UUID NOT NULL REFERENCES monitors(id) ON DELETE CASCADE,
  checked_at BIGINT NOT NULL,
  ok BOOLEAN NOT NULL,
  status_code INTEGER,
  latency_ms INTEGER NOT NULL,
  error_type TEXT,
  error_message TEXT,
  resolved_ip TEXT,
  redirect_count INTEGER NOT NULL DEFAULT 0,
  security_blocked BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_checks_monitor_time ON check_results(monitor_id, checked_at DESC);

CREATE TABLE IF NOT EXISTS incidents (
  id UUID PRIMARY KEY,
  monitor_id UUID NOT NULL REFERENCES monitors(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'acknowledged', 'resolved')),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  trigger_failures INTEGER NOT NULL DEFAULT 1,
  started_at BIGINT NOT NULL,
  acknowledged_at BIGINT,
  resolved_at BIGINT,
  resolution_duration_sec INTEGER,
  resolution_note TEXT
);

CREATE INDEX IF NOT EXISTS idx_incidents_user_status ON incidents(user_id, status, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_monitor_status ON incidents(monitor_id, status);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  monitor_id UUID REFERENCES monitors(id) ON DELETE SET NULL,
  incident_id UUID REFERENCES incidents(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('service_down', 'service_recovered', 'test_alert')),
  recipient_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  delivery_status TEXT NOT NULL CHECK (delivery_status IN ('sent', 'logged_dev', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 1,
  error_message TEXT,
  created_at BIGINT NOT NULL,
  last_attempt_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_time ON notifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS deployments (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  monitor_id UUID REFERENCES monitors(id) ON DELETE SET NULL,
  app_name TEXT NOT NULL,
  environment TEXT NOT NULL,
  version TEXT NOT NULL,
  commit_sha TEXT NOT NULL,
  result TEXT NOT NULL DEFAULT 'success' CHECK (result IN ('success', 'failed', 'in_progress', 'rolled_back')),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'github_webhook')),
  deployed_at BIGINT NOT NULL,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_deployments_user_time ON deployments(user_id, deployed_at DESC);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  delivery_id TEXT PRIMARY KEY,
  user_id UUID,
  received_at BIGINT NOT NULL
);
