#!/usr/bin/env bash
set -euo pipefail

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
"$@" &
CHILD_PID=$!

# On SIGTERM from docker stop, create shutdown flag and forward to worker
on_sigterm() {
  # Brief delay to let the worker finish in-flight checks before draining.
  sleep 2
  touch /tmp/pulse_shutdown
  wait "$CHILD_PID" 2>/dev/null || true
  exit $?
}
trap on_sigterm TERM INT

wait "$CHILD_PID"
EXIT_CODE=$?
exit $EXIT_CODE
