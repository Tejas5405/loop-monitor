#!/usr/bin/env bash
# Real-container worker shutdown test (CI only). No secrets are ever printed.
# Executes real Docker container shutdown against the production backend image.
set -euo pipefail

IMAGE="${IMAGE:-loop-monitor-backend:ci}"
PORT="${PORT:-18123}"
DBCI="${DBCI:?DBCI required}"
DBPW="${DBPW:?DBPW required}"
DBURL="${DBURL:?DBURL required}"
export DATABASE_URL="$DBURL"
export SECRET_KEY="${SECRET_KEY:?SECRET_KEY required}"
export MONITORING_INTERVAL_SECONDS=1
export PYTHONUNBUFFERED=1
export SSRF_ALLOW_LOOPBACK=true
export ALLOWED_PORTS="80,443,${PORT}"

PG_CONTAINER="pg-test"
WORKER_CONTAINER="worker-test"
# Coherent single topology: Docker host network. Postgres binds host 5432,
# the worker reaches it at 127.0.0.1:5432, and the in-process test HTTP
# server (running on the runner) is reachable by the worker at 127.0.0.1:$PORT.
NETWORK_MODE="host"

STAGE="start"
# Captured command output (sanitized: never contains credentials).
MIGRATE_LOG="$(mktemp)"
UID_LOG="$(mktemp)"
MON_LOG="$(mktemp)"
PG_LOG="$(mktemp)"
WORKER_LOG="$(mktemp)"

_log() { printf '[%s] %s\n' "$(date -u +%H:%M:%S)" "$*"; }
_stage() { STAGE="$1"; _log "STAGE=$STAGE"; }

# Fail with an explicit message and a numeric exit code. The first argument
# is a human-readable operation description; the second is the numeric exit
# code (default 1). Never lets a message string masquerade as an exit code.
fail() {
  local message="$1"
  local code="${2:-1}"
  case "$code" in
    ''|*[!0-9]*) code=1 ;;
  esac
  _log "FAILED stage=$STAGE cmd=$message exit=$code"
  _capture_diagnostics
  exit "$code"
}

# ERR trap safety net: $? is always numeric here.
handle_err() {
  local code="$?"
  _log "FAILED stage=$STAGE exit=$code (uncaught command failure)"
  _capture_diagnostics
  exit "$code"
}
trap handle_err ERR

_capture_diagnostics() {
  _log "--- container diagnostics (stage=$STAGE, network=$NETWORK_MODE) ---"
  docker logs "$PG_CONTAINER" >"$PG_LOG" 2>&1 || true
  _log "pg-test logs:"; tail -30 "$PG_LOG" || true
  docker logs "$WORKER_CONTAINER" >"$WORKER_LOG" 2>&1 || true
  _log "worker-test logs:"; tail -30 "$WORKER_LOG" || true
  docker ps -a --filter "name=$PG_CONTAINER" --filter "name=$WORKER_CONTAINER" >/dev/null 2>&1 || true
}

_cleanup_containers() {
  docker rm -f "$WORKER_CONTAINER" >/dev/null 2>&1 || true
  docker rm -f "$PG_CONTAINER" >/dev/null 2>&1 || true
}

cleanup() {
  _stage "cleanup"
  _cleanup_containers
  rm -f "$MIGRATE_LOG" "$UID_LOG" "$MON_LOG" "$PG_LOG" "$WORKER_LOG" /tmp/pgisready.out /tmp/dbcheck.out 2>/dev/null || true
}
trap cleanup EXIT

###############################################################################
# 1. Script start
###############################################################################
_stage "script_start"
_log "image=$IMAGE port=$PORT dbci=$DBCI network=$NETWORK_MODE"

###############################################################################
# 2. Environment/configuration validation
###############################################################################
_stage "env_validation"
# Required vars already expanded above via :?; re-affirm they are non-empty.
: "${DBCI:?DBCI required}" "${DBPW:?DBPW required}" "${DBURL:?DBURL required}" "${SECRET_KEY:?SECRET_KEY required}"
_log "env_validated"

###############################################################################
# 3. Docker availability
###############################################################################
_stage "docker_availability"
docker info >/dev/null 2>&1 || fail "docker info" 1
_log "docker_ok"

###############################################################################
# 4. Network creation (host network; no separate network to create)
###############################################################################
_stage "network_creation"
_log "network=$NETWORK_MODE (Docker host network; no overlay network to create)"

###############################################################################
# 5. PostgreSQL container creation
###############################################################################
_stage "postgres_start"
_cleanup_containers
docker run -d --name "$PG_CONTAINER" --network "$NETWORK_MODE" \
  -e POSTGRES_USER="$DBCI" -e POSTGRES_PASSWORD="$DBPW" -e POSTGRES_DB="$DBCI" \
  postgres:16-alpine >/dev/null || fail "docker run $PG_CONTAINER" 1
_log "postgres_container_created"

###############################################################################
# 6. PostgreSQL readiness check (bounded, deterministic, no bare sleep proof)
#    Probe the always-present "postgres" database so the check does not race
#    against the entrypoint creating the POSTGRES_DB ("$DBCI").
###############################################################################
_stage "postgres_readiness"
pg_ready=0
for i in $(seq 1 30); do
  if docker exec "$PG_CONTAINER" pg_isready -U "$DBCI" -d postgres >/tmp/pgisready.out 2>&1; then
    pg_ready=1
    _log "pg_isready_ok attempt=$i"
    break
  fi
  _log "pg_isready_pending attempt=$i"
  sleep 1
done
if [ "$pg_ready" != "1" ]; then
  _log "pg_isready last output:"; cat /tmp/pgisready.out 2>/dev/null || true
  fail "pg readiness (pg_isready -U $DBCI -d postgres)" 1
fi
rm -f /tmp/pgisready.out

###############################################################################
# 7. Database connection test (intended database + user)
#    Connect over TCP with PGPASSWORD so peer authentication (root OS user in
#    the container) does not block user "$DBCI". Confirms the "$DBCI" database
#    exists and is reachable (handles entrypoint CREATE DATABASE race).
###############################################################################
_stage "database_connection"
db_ok=0
for i in $(seq 1 15); do
  if PGPASSWORD="$DBPW" docker exec "$PG_CONTAINER" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -tAc "SELECT 1" >/tmp/dbcheck.out 2>&1; then
    db_ok=1
    _log "db_connect_ok database=$DBCI user=$DBCI attempt=$i"
    break
  fi
  _log "db_connect_pending attempt=$i"
  sleep 1
done
if [ "$db_ok" != "1" ]; then
  _log "db check last output:"; cat /tmp/dbcheck.out 2>/dev/null || true
  fail "database connection (psql -h 127.0.0.1 -U $DBCI -d $DBCI)" 1
fi
rm -f /tmp/dbcheck.out

###############################################################################
# 8. Alembic migration
###############################################################################
_stage "migrations"
docker run --rm --network "$NETWORK_MODE" \
  -e DATABASE_URL="$DBURL" -e SECRET_KEY="$SECRET_KEY" \
  "$IMAGE" alembic upgrade head >"$MIGRATE_LOG" 2>&1 || { _log "migration log:"; cat "$MIGRATE_LOG"; fail "alembic upgrade head" 1; }
_log "migrations_done"

###############################################################################
# 9. Test HTTP server startup (runs on the runner, reachable via host network)
###############################################################################
_stage "slow_server"
python3 - "$PORT" <<'PY' &
import socket, sys, time
port = int(sys.argv[1])
s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
s.bind(("127.0.0.1", port)); s.listen(1)
open("/tmp/server_hit","w").write("1")
conn, _ = s.accept()
open("/tmp/worker_check_started","w").write("1")
conn.sendall(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok")
time.sleep(30)
conn.close(); s.close()
PY
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true; cleanup' EXIT
sleep 1
_log "slow_server_started port=$PORT"

###############################################################################
# 10. Due monitor insertion (before worker start so the worker's first tick
#     claims it immediately; the worker poll interval is 60s by default and
#     the test window is only 40s).
###############################################################################
###############################################################################
_stage "monitor_insert"
docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -tA -c \
  "INSERT INTO users (email,hashed_password,is_active,created_at,updated_at) VALUES ('ci@x.com','x',true,now(),now());" >"$UID_LOG" 2>&1 || { _log "psql log:"; cat "$UID_LOG"; fail "insert user" 1; }
USER_ID=$(docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -tA -c "SELECT id FROM users WHERE email='ci@x.com';") || fail "fetch user id" 1
docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -c \
  "INSERT INTO monitors (user_id,name,url,monitor_type,http_method,expected_status_code,interval_seconds,timeout_seconds,failure_threshold,current_status,next_check_at,enabled,created_at,updated_at)
   VALUES ($USER_ID,'ci','http://127.0.0.1:$PORT/health','website','GET',200,60,5,3,'unknown',now() - interval '1 minute',true,now(),now());" >"$MON_LOG" 2>&1 || { _log "monitor log:"; cat "$MON_LOG"; fail "insert monitor" 1; }
_log "monitor_inserted uid=$USER_ID"

###############################################################################
# Diagnostic: confirm the inserted monitor is visible and due in the DB the
# worker queries (same DATABASE_URL / host network / 127.0.0.1:5432 / ci).
###############################################################################
MON_STATE=$(docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -tA -c \
  "SELECT id, enabled, next_check_at, now() AS db_now, next_check_at <= now() AS due, claimed_by FROM monitors WHERE user_id=$USER_ID;" 2>&1) || true
_log "monitor state: $MON_STATE"

CLAIM_STATE=$(docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -tA -c \
  "SELECT id FROM monitors WHERE enabled AND (lease_expires_at IS NULL OR lease_expires_at <= now()) AND next_check_at <= now();" 2>&1) || true
_log "raw sql claimable: $CLAIM_STATE"

###############################################################################
# Diagnostic: run the claim-equivalent SQLAlchemy query from the backend
# image itself, using the same DATABASE_URL the worker uses. Isolates whether
# the Python worker sees the due monitor.
###############################################################################
PY_CLAIM=$(docker run --rm --network "$NETWORK_MODE" \
  -e DATABASE_URL="$DBURL" -e SECRET_KEY="$SECRET_KEY" \
  "$IMAGE" python -c "
from sqlmodel import create_engine, Session, select
from app.core.config import settings
from app.models.db import Monitor
from datetime import UTC, datetime
e = create_engine(settings.database_url)
with Session(e) as s:
    rows = s.exec(select(Monitor.id).where(
        Monitor.enabled.is_(True),
        Monitor.next_check_at <= datetime.now(UTC),
    )).all()
    print(','.join(str(r) for r in rows) or 'none')
" 2>&1) || true
_log "python sqlalchemy claimable: $PY_CLAIM"

###############################################################################
# Diagnostic: print the settings the worker actually sees (DATABASE_URL,
# monitoring_interval_seconds, monitoring_concurrency, ssrf_allow_loopback)
# to confirm env vars are honored by pydantic-settings.
###############################################################################
WORKER_SETTINGS=$(docker run --rm --network "$NETWORK_MODE" \
  -e DATABASE_URL="$DBURL" -e SECRET_KEY="$SECRET_KEY" \
  -e MONITORING_INTERVAL_SECONDS=1 -e SSRF_ALLOW_LOOPBACK=true \
  -e ALLOWED_PORTS="80,443,$PORT" \
  "$IMAGE" python -c "
from app.core.config import settings
print(f'database_url={settings.database_url}')
print(f'monitoring_interval_seconds={settings.monitoring_interval_seconds}')
print(f'monitoring_concurrency={settings.monitoring_concurrency}')
print(f'ssrf_allow_loopback={settings.ssrf_allow_loopback}')
print(f'allowed_ports={settings.allowed_ports}')
" 2>&1) || true
_log "worker settings: $WORKER_SETTINGS"

###############################################################################
# 13. Worker container creation (started after the monitor is inserted so the
#     worker's first tick claims the due monitor immediately).
###############################################################################
_stage "worker_start"
docker run -d --name "$WORKER_CONTAINER" --network "$NETWORK_MODE" \
  -e DATABASE_URL="$DBURL" -e SECRET_KEY="$SECRET_KEY" \
  -e MONITORING_INTERVAL_SECONDS=1 -e SSRF_ALLOW_LOOPBACK=true \
  -e ALLOWED_PORTS="80,443,$PORT" \
  "$IMAGE" python app/workers/monitor_worker.py >/dev/null || fail "docker run $WORKER_CONTAINER" 1
_log "worker_container_started"

###############################################################################
# 14. Worker readiness
###############################################################################
_stage "worker_ready"
if ! docker inspect -f '{{.State.Running}}' "$WORKER_CONTAINER" 2>/dev/null | grep -q true; then
  _log "worker logs:"; docker logs "$WORKER_CONTAINER" 2>&1 | tail -40 || true
  fail "worker not running" 1
fi
for i in $(seq 1 40); do
  [ -f /tmp/server_hit ] && break
  sleep 1
done
if [ ! -f /tmp/server_hit ]; then
  _log "worker logs:"; docker logs "$WORKER_CONTAINER" 2>&1 | tail -40 || true
  fail "worker never started check" 1
fi
_log "worker_ready_server_up"

###############################################################################
# Diagnostic: run claim_due_monitors inside an asyncio event loop from within
# the worker container, mimicking _tick()'s context. Determines whether the
# asyncio event loop itself prevents the claim from returning rows.
###############################################################################
ASYNC_CLAIM=$(docker exec "$WORKER_CONTAINER" python -c "
import asyncio
from app.core.database import engine
from app.services.monitor import claim_due_monitors
from sqlmodel import Session
from datetime import UTC, datetime

async def main():
    with Session(engine) as s:
        due = claim_due_monitors(s, limit=5, now=datetime.now(UTC), lease_seconds=30, worker_id='async-test', commit=True)
        print(len(due), ','.join(str(m.id) for m in due) or 'none')

asyncio.run(main())
" 2>&1) || true
_log "asyncio claim_due_monitors: $ASYNC_CLAIM"

###############################################################################
# 15. Worker check-start confirmation (worker actually began executing a check)
###############################################################################
_stage "worker_check_started"
for i in $(seq 1 40); do
  [ -f /tmp/worker_check_started ] && break
  sleep 1
done
if [ ! -f /tmp/worker_check_started ]; then
  _log "worker logs:"; docker logs "$WORKER_CONTAINER" 2>&1 | tail -40 || true
  fail "worker never began monitor check" 1
fi
_log "worker_check_started uid=$UID"

###############################################################################
# 16. Docker stop request
###############################################################################
_stage "docker_stop"
START=$(date +%s)
docker stop -t 35 "$WORKER_CONTAINER" >/dev/null || fail "docker stop" 1
END=$(date +%s)
CODE=$(docker inspect -f '{{.State.ExitCode}}' "$WORKER_CONTAINER")
_log "STOP_SECONDS=$((END-START)) EXIT_CODE=$CODE"

###############################################################################
# 17. Worker exit and status inspection (already captured above)
###############################################################################
_stage "worker_exit"
_log "worker_exit code=$CODE"

###############################################################################
# 18. Database assertions
###############################################################################
_stage "assertions"
RESULTS=$(docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -tAc "SELECT count(*) FROM check_results;")
CLAIMED=$(docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -tAc "SELECT claimed_by FROM monitors;")
_log "RESULTS=$RESULTS CLAIMED_BY=$CLAIMED"
[ "$CODE" = "0" ] || fail "worker exit code $CODE (expected 0)" 1
[ "$RESULTS" = "1" ] || fail "check_results=$RESULTS (expected 1)" 1
[ -z "$CLAIMED" ] || fail "lease not released: $CLAIMED" 1
_log "PASS container_shutdown"

###############################################################################
# 19. Cleanup (runs via EXIT trap on success and failure)
###############################################################################
