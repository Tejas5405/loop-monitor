-- Loop – Uptime & Deployment Monitoring Platform
-- Google Sign-In & Federated Identity Migration (003_user_identities.sql)
--
-- Non-destructive migration:
-- 1. Allows users authenticated solely via an external identity provider (e.g. Google)
--    to have NULL password_hash rather than storing a fake password.
-- 2. Adds user_identities table to map external provider subjects to Loop user accounts
--    without ever merging accounts automatically based on email equality.

ALTER TABLE users
  ALTER COLUMN password_hash DROP NOT NULL;

CREATE TABLE IF NOT EXISTS user_identities (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('google')),
  provider_subject TEXT NOT NULL,
  provider_email TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  CONSTRAINT uq_user_identities_provider_subject UNIQUE (provider, provider_subject)
);

CREATE INDEX IF NOT EXISTS idx_user_identities_user_id
  ON user_identities(user_id);

CREATE INDEX IF NOT EXISTS idx_user_identities_provider_email
  ON user_identities(provider, provider_email);
