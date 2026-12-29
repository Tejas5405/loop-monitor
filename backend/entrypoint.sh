#!/usr/bin/env bash
set -euo pipefail

echo "[entrypoint] PID=$$ PPID=$PPID"
echo "[entrypoint] Waiting for database..."
for i in $(seq 1 30); do
  if python -c "from sqlmodel import create_engine; from app.core.config import settings; create_engine(settings.database_url).connect()" 2>/dev/null; then
    echo "[entrypoint] Database ready."
    break
  fi
  echo "[entrypoint] Database not ready, retrying ($i/30)..."
  sleep 2
done

echo "[entrypoint] Starting Pulse service..."
exec "$@"
