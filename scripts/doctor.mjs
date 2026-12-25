#!/usr/bin/env node
/**
 * Loop – Environment & Runtime Diagnostic Tool (`npm run doctor`)
 *
 * Inspects Node/npm versions, dependencies, .env configuration, production
 * secret requirements, Docker CLI/daemon/Compose, PostgreSQL reachability, and
 * common local port conflicts. Never displays secret values.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const rootDir = process.cwd();
const results = [];

function record(status, name, detail) {
  results.push({ status, name, detail });
  console.log(`[${status}] ${name}: ${detail}`);
}

function parseEnvFile(filePath) {
  const map = {};
  if (!fs.existsSync(filePath)) return map;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    map[key] = val;
  }
  return map;
}

function runCli(cmd, args) {
  try {
    return execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 5000 }).trim();
  } catch {
    return null;
  }
}

function checkTcp(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
    socket.connect(port, host);
  });
}

function isPlaceholder(val) {
  return /^(change_me|replace[-_ ]?with|your[-_ ]|todo|secret$|password$)/i.test((val || '').trim());
}

async function main() {
  // 1. Node.js & npm versions
  const major = Number(process.versions.node.split('.')[0]);
  if (major >= 22) {
    record('PASS', 'Node.js', `${process.version} (>= 22 required)`);
  } else {
    record('BLOCKED', 'Node.js', `${process.version} detected; Node.js >= 22 is required`);
  }

  const npmVer = runCli('npm', ['-v']);
  if (npmVer) {
    record('PASS', 'npm', `v${npmVer}`);
  } else {
    record('BLOCKED', 'npm', 'npm CLI not found on PATH');
  }

  // 2. Dependencies & lockfile
  if (fs.existsSync(path.join(rootDir, 'node_modules'))) {
    record('PASS', 'Dependencies', 'node_modules/ is installed');
  } else {
    record('BLOCKED', 'Dependencies', 'node_modules/ missing — run `npm ci`');
  }

  if (fs.existsSync(path.join(rootDir, 'package-lock.json'))) {
    record('PASS', 'Lockfile', 'package-lock.json present');
  } else {
    record('WARNING', 'Lockfile', 'package-lock.json missing — generate it before running `npm ci`');
  }

  // 3. Environment file & secret checks (never print values)
  const envPath = path.join(rootDir, '.env');
  const fileEnv = parseEnvFile(envPath);
  const env = { ...fileEnv, ...process.env };

  if (fs.existsSync(envPath)) {
    record('PASS', '.env file', 'Present in repository root');
  } else {
    record('WARNING', '.env file', 'Not found — run `npm run setup` to generate local dev configuration');
  }

  const pgPass = env.POSTGRES_PASSWORD || '';
  if (!pgPass) {
    record('WARNING', 'POSTGRES_PASSWORD', 'Not set (required for Docker Compose PostgreSQL)');
  } else if (isPlaceholder(pgPass)) {
    record('WARNING', 'POSTGRES_PASSWORD', 'Placeholder value detected — run `npm run setup` or replace');
  } else if (/[@:/?#%+\s]/.test(pgPass)) {
    record('WARNING', 'POSTGRES_PASSWORD', 'Contains URL-reserved characters; hex/alphanumeric recommended for DATABASE_URL');
  } else {
    record('PASS', 'POSTGRES_PASSWORD', 'Set (value hidden)');
  }

  const jwtSecret = env.JWT_SECRET || '';
  if (!jwtSecret) {
    if (env.NODE_ENV === 'production') {
      record('BLOCKED', 'JWT_SECRET', 'Missing — required (>= 32 chars) when NODE_ENV=production');
    } else {
      record('WARNING', 'JWT_SECRET', 'Unset (Docker/production requires >= 32 chars; run `npm run setup`)');
    }
  } else if (jwtSecret.length < 32 || isPlaceholder(jwtSecret)) {
    record(
      env.NODE_ENV === 'production' ? 'BLOCKED' : 'WARNING',
      'JWT_SECRET',
      'Too short (< 32 chars) or placeholder value detected'
    );
  } else {
    record('PASS', 'JWT_SECRET', 'Set and meets >= 32 char length (value hidden)');
  }

  const googleClientId = env.GOOGLE_CLIENT_ID?.trim() || env.VITE_GOOGLE_CLIENT_ID?.trim() || '';
  if (!googleClientId) {
    record('WARNING', 'Google Sign-In', 'Optional GOOGLE_CLIENT_ID not set — email/password auth remains active');
  } else if (isPlaceholder(googleClientId)) {
    record(
      env.NODE_ENV === 'production' ? 'BLOCKED' : 'WARNING',
      'Google Sign-In',
      'GOOGLE_CLIENT_ID appears to be a placeholder value'
    );
  } else {
    record('PASS', 'Google Sign-In', 'GOOGLE_CLIENT_ID configured (public Web Client ID)');
  }

  if (env.SMTP_HOST?.trim()) {
    record('PASS', 'SMTP', 'SMTP_HOST configured (credentials hidden)');
  } else {
    record('WARNING', 'SMTP', 'Optional SMTP_HOST not set — alerts will log to stdout');
  }

  // 4. Docker CLI, daemon, and Compose
  const dockerVer = runCli('docker', ['--version']);
  if (!dockerVer) {
    record('WARNING', 'Docker CLI', 'Not installed (required only for local Docker Compose stack)');
  } else {
    record('PASS', 'Docker CLI', dockerVer);
    const daemonOk = runCli('docker', ['info', '--format', '{{.ServerVersion}}']);
    if (daemonOk) {
      record('PASS', 'Docker daemon', `Running (engine ${daemonOk})`);
    } else {
      record('WARNING', 'Docker daemon', 'Installed but not running — start Docker Desktop');
    }
    const composeVer = runCli('docker', ['compose', 'version', '--short']);
    if (composeVer) {
      record('PASS', 'Docker Compose', `v${composeVer}`);
    } else {
      record('WARNING', 'Docker Compose', 'Plugin unavailable — update Docker Desktop');
    }
  }

  // 5. PostgreSQL TCP reachability (without printing credentials)
  let pgHost = '127.0.0.1';
  let pgPort = 5432;
  if (env.DATABASE_URL) {
    try {
      const u = new URL(env.DATABASE_URL);
      pgHost = u.hostname || pgHost;
      pgPort = Number(u.port || 5432);
    } catch {
      record('BLOCKED', 'DATABASE_URL', 'Malformed URI (check URL-encoding of special characters)');
    }
  }
  const pgReachable = await checkTcp(pgHost, pgPort);
  if (pgReachable) {
    record('PASS', 'PostgreSQL TCP', `Reachable at ${pgHost}:${pgPort}`);
  } else {
    record('WARNING', 'PostgreSQL TCP', `Not reachable at ${pgHost}:${pgPort} (start Docker stack to connect)`);
  }

  // 6. Local port status summary
  for (const [label, port] of [
    ['Frontend/App port', 3000],
    ['Prometheus port', 9090],
    ['Grafana port', 3001],
  ]) {
    const inUse = await checkTcp('127.0.0.1', port, 500);
    if (inUse) {
      record('PASS', label, `127.0.0.1:${port} is currently listening (expected if stack is running)`);
    } else {
      record('PASS', label, `127.0.0.1:${port} is free`);
    }
  }

  const blocked = results.filter((r) => r.status === 'BLOCKED').length;
  const warnings = results.filter((r) => r.status === 'WARNING').length;
  console.log('');
  console.log(`Summary: ${results.length - blocked - warnings} PASS, ${warnings} WARNING, ${blocked} BLOCKED`);
  if (blocked > 0) process.exit(1);
}

main().catch((err) => {
  console.error(`[BLOCKED] Doctor failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
