#!/usr/bin/env bash
set -euo pipefail

echo "[entrypoint] Starting Pulse service..."
"$@" &
CHILD_PID=$!

# On SIGTERM from docker stop, create shutdown flag
on_sigterm() {
  touch /tmp/pulse_shutdown
  wait "$CHILD_PID" 2>/dev/null || true
  exit $?
}
trap on_sigterm TERM INT

wait "$CHILD_PID"
EXIT_CODE=$?
exit $EXIT_CODE
