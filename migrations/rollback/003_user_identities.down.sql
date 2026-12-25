-- Rollback script for 003_user_identities.sql
-- Stored in migrations/rollback/ so server/migrations.ts does NOT execute it automatically.
--
-- WARNING: Review before running in production.
-- If any rows in users have password_hash IS NULL (Google-only accounts),
-- you must remove or backfill those accounts before restoring NOT NULL.

DROP INDEX IF EXISTS idx_user_identities_provider_email;
DROP INDEX IF EXISTS idx_user_identities_user_id;
DROP TABLE IF EXISTS user_identities;

-- Uncomment only after verifying: SELECT COUNT(*) FROM users WHERE password_hash IS NULL; returns 0.
-- ALTER TABLE users ALTER COLUMN password_hash SET NOT NULL;
