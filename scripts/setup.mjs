#!/usr/bin/env node
/**
 * Loop – One-Command Local Development Setup
 *
 * Safe, cross-platform bootstrap script:
 * - Verifies Node.js >= 22
 * - Checks installed dependencies
 * - Creates `.env` from `.env.example` only if `.env` does not exist
 * - Generates URL-safe local development secrets via node:crypto (never printed)
 * - Applies restrictive file permissions (0600) on macOS/Linux
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const envExamplePath = path.join(rootDir, '.env.example');
const envPath = path.join(rootDir, '.env');
const nodeModulesPath = path.join(rootDir, 'node_modules');

function main() {
  const major = Number(process.versions.node.split('.')[0]);
  if (!Number.isInteger(major) || major < 22) {
    console.error(`[BLOCKED] Node.js 22 or newer is required (detected ${process.version}).`);
    console.error('Install Node.js 22 (e.g. `nvm install 22 && nvm use 22`) and re-run `npm run setup`.');
    process.exit(1);
  }
  console.log(`[PASS] Node.js version: ${process.version}`);

  if (!fs.existsSync(nodeModulesPath)) {
    console.log('[WARNING] node_modules/ is missing. Run `npm ci` before starting Loop.');
  } else {
    console.log('[PASS] Dependencies directory node_modules/ found.');
  }

  if (fs.existsSync(envPath)) {
    console.log('[PASS] Existing .env found — leaving untouched (never overwritten).');
    try {
      fs.chmodSync(envPath, 0o600);
    } catch {
      // Ignore chmod errors on filesystems/OSes that do not support POSIX modes
    }
  } else {
    if (!fs.existsSync(envExamplePath)) {
      console.error('[BLOCKED] Missing .env.example template in repository root.');
      process.exit(1);
    }

    // URL-safe hex secrets avoid special-character encoding issues in DATABASE_URL
    const localPgPassword = crypto.randomBytes(24).toString('hex');
    const localJwtSecret = crypto.randomBytes(32).toString('hex');
    const localGrafanaPassword = crypto.randomBytes(16).toString('hex');

    let content = fs.readFileSync(envExamplePath, 'utf8');
    content = content
      .replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${localJwtSecret}`)
      .replace(/^POSTGRES_PASSWORD=.*$/m, `POSTGRES_PASSWORD=${localPgPassword}`)
      .replace(/^GRAFANA_ADMIN_PASSWORD=.*$/m, `GRAFANA_ADMIN_PASSWORD=${localGrafanaPassword}`)
      .replace(
        /^DATABASE_URL=.*$/m,
        `DATABASE_URL="postgresql://loop:${localPgPassword}@127.0.0.1:5432/loop_monitor"`
      );

    fs.writeFileSync(envPath, content, { encoding: 'utf8', mode: 0o600 });
    try {
      fs.chmodSync(envPath, 0o600);
    } catch {
      // Ignore chmod errors on non-POSIX filesystems
    }

    console.log('[PASS] Created .env from .env.example with freshly generated local dev secrets (mode 0600).');
    console.log('       Generated secrets were written directly to .env and are NOT printed here.');
  }

  console.log('');
  console.log('Optional settings you may configure manually in .env:');
  console.log('  - SMTP_HOST / SMTP_PORT / SMTP_SECURE / SMTP_USER / SMTP_PASS / SMTP_FROM');
  console.log('    (leave SMTP_HOST empty to log alerts safely to stdout in local dev)');
  console.log('  - GITHUB_WEBHOOK_SECRET (optional global fallback; per-user secrets are auto-generated)');
  console.log('  - ALLOWED_ORIGINS (defaults to http://localhost:3000,http://127.0.0.1:3000 in Compose)');
  console.log('');
  console.log('Next steps:');
  console.log('  1. Run `docker compose up --build -d` (or `npm run local:up`)');
  console.log('  2. Run `npm run doctor` to verify services and ports');
  console.log('  3. Run `npm run smoke` to verify API, frontend, and auth flow');
  console.log('  4. Open http://localhost:3000');
}

main();
