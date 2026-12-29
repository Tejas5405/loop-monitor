#!/usr/bin/env bash
set -euo pipefail

echo "[entrypoint] Starting Pulse service (DB readiness checked by worker)..."
exec "$@"
