#!/usr/bin/env bash
set -euo pipefail

# Wait for database to be ready, then start the service.
# Schema migrations are applied once by the dedicated Compose `migrate`
# service; application processes must not create or migrate tables at startup.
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
# Run as a child process (not PID 1) so SIGTERM is delivered reliably.
# As PID 1, Python does not receive SIGTERM from Docker's stop command.
"$@" &
CHILD_PID=$!

forward_signal() {
    kill -TERM "$CHILD_PID" 2>/dev/null || true
}
trap forward_signal TERM INT

wait "$CHILD_PID"
EXIT_CODE=$?
exit $EXIT_CODE
