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
  _log "pg-test logs:"; tail -100 "$PG_LOG" || true
  docker logs "$WORKER_CONTAINER" >"$WORKER_LOG" 2>&1 || true
  _log "worker-test logs:"; tail -100 "$WORKER_LOG" || true
  docker ps -a --filter "name=$PG_CONTAINER" --filter "name=$WORKER_CONTAINER" >/dev/null 2>&1 || true
}

_cleanup_containers() {
  docker rm -f "$WORKER_CONTAINER" >/dev/null 2>&1 || true
  docker rm -f "$PG_CONTAINER" >/dev/null 2>&1 || true
}

cleanup() {
  _stage "cleanup"
  _cleanup_containers
  rm -f "$MIGRATE_LOG" "$UID_LOG" "$MON_LOG" "$PG_LOG" "$WORKER_LOG" /tmp/pgisready.out /tmp/dbcheck.out /tmp/server_listening /tmp/server_hit /tmp/worker_check_started /tmp/release_health /tmp/health_responded /tmp/new_hit 2>/dev/null || true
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
#    Holds /health open until /tmp/release_health appears, so a check started
#    before shutdown stays in flight through drain. Records /new hits (ci-new
#    must never be checked).
###############################################################################
_stage "slow_server"
python3 - "$PORT" <<'PY' &
import os, socket, sys, threading, time
port = int(sys.argv[1])
s = socket.socket(socket.AF_INET6, socket.SOCK_STREAM); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
try:
    s.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
except (AttributeError, OSError):
    pass
s.bind(("::", port)); s.listen(1)
open("/tmp/server_listening", "w").write("1")

def read_request(conn):
    data = b""
    while b"\r\n\r\n" not in data:
        chunk = conn.recv(4096)
        if not chunk:
            break
        data += chunk
        if len(data) > 65536:
            break
    return data

def handle(conn):
    try:
        data = read_request(conn)
        path = "/"
        for line in data.split(b"\r\n"):
            if line.startswith(b"GET ") or line.startswith(b"POST "):
                parts = line.split()
                if len(parts) > 1:
                    path = parts[1].decode()
                    break
        if path == "/health":
            open("/tmp/server_hit", "w").write("1")
            open("/tmp/worker_check_started", "w").write("1")
            while not os.path.exists("/tmp/release_health"):
                time.sleep(0.05)
            conn.sendall(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok")
            open("/tmp/health_responded", "w").write("1")
        elif path == "/new":
            open("/tmp/new_hit", "w").write("1")
            conn.sendall(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok")
        else:
            conn.sendall(b"HTTP/1.1 404\r\nContent-Length: 0\r\n\r\n")
    except Exception:
        pass
    finally:
        try:
            conn.close()
        except Exception:
            pass

while True:
    conn, _ = s.accept()
    threading.Thread(target=handle, args=(conn,), daemon=True).start()
PY
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true; cleanup' EXIT
for i in $(seq 1 30); do
  [ -f /tmp/server_listening ] && break
  sleep 0.5
done
if [ ! -f /tmp/server_listening ]; then
  fail "slow server did not start listening" 1
fi
_log "slow_server_started port=$PORT"

###############################################################################
# 10. Due monitor insertion (ci: due now -> /health; ci-new: due later -> /new)
###############################################################################
_stage "monitor_insert"
docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -tA -c \
  "INSERT INTO users (email,hashed_password,is_active,created_at,updated_at) VALUES ('ci@x.com','x',true,now(),now());" >"$UID_LOG" 2>&1 || { _log "psql log:"; cat "$UID_LOG"; fail "insert user" 1; }
USER_ID=$(docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -tA -c "SELECT id FROM users WHERE email='ci@x.com';") || fail "fetch user id" 1

# ci is due now: the worker claims it and runs a slow /health check in flight.
docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -c \
  "INSERT INTO monitors (user_id,name,url,monitor_type,http_method,expected_status_code,interval_seconds,timeout_seconds,failure_threshold,current_status,next_check_at,enabled,created_at,updated_at)
   VALUES ($USER_ID,'ci','http://localhost:$PORT/health','website','GET',200,60,5,3,'unknown',now() - interval '1 minute',true,now(),now());" >"$MON_LOG" 2>&1 || { _log "monitor log:"; cat "$MON_LOG"; fail "insert monitor" 1; }

# ci-new is deliberately NOT due until after drain begins, so it must never be
# claimed, leased, checked, or hit during this test.
docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -c \
  "INSERT INTO monitors (user_id,name,url,monitor_type,http_method,expected_status_code,interval_seconds,timeout_seconds,failure_threshold,current_status,next_check_at,enabled,created_at,updated_at)
   VALUES ($USER_ID,'ci-new','http://localhost:$PORT/new','website','GET',200,60,5,3,'unknown',now() + interval '10 minutes',true,now(),now());" >"$MON_LOG" 2>&1 || { _log "monitor log:"; cat "$MON_LOG"; fail "insert ci-new monitor" 1; }
_log "monitors_inserted uid=$USER_ID"

###############################################################################
# Diagnostics: confirm monitors are visible/due in the DB the worker queries.
###############################################################################
MON_STATE=$(docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -tA -c \
  "SELECT id, name, enabled, next_check_at, now() AS db_now, next_check_at <= now() AS due, claimed_by FROM monitors WHERE user_id=$USER_ID ORDER BY name;" 2>&1) || true
_log "monitor state: $MON_STATE"

CLAIM_STATE=$(docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -tA -c \
  "SELECT id FROM monitors WHERE enabled AND (lease_expires_at IS NULL OR lease_expires_at <= now()) AND next_check_at <= now();" 2>&1) || true
_log "raw sql claimable: $CLAIM_STATE"

###############################################################################
# 13. Worker container creation
###############################################################################
_stage "worker_start"
docker run -d --name "$WORKER_CONTAINER" --network "$NETWORK_MODE" \
  -e DATABASE_URL="$DBURL" -e SECRET_KEY="$SECRET_KEY" \
  -e MONITORING_INTERVAL_SECONDS=1 -e SSRF_ALLOW_LOOPBACK=true \
  -e ALLOWED_PORTS="80,443,$PORT" \
  "$IMAGE" python app/workers/monitor_worker.py >/dev/null || fail "docker run $WORKER_CONTAINER" 1
_log "worker_container_started"

###############################################################################
# 14. Worker readiness: wait until the worker has begun its in-flight /health check
###############################################################################
_stage "worker_ready"
if ! docker inspect -f '{{.State.Running}}' "$WORKER_CONTAINER" 2>/dev/null | grep -q true; then
  _log "worker logs:"; docker logs "$WORKER_CONTAINER" 2>&1 | tail -40 || true
  fail "worker not running" 1
fi
for i in $(seq 1 40); do
  [ -f /tmp/worker_check_started ] && break
  sleep 1
done
if [ ! -f /tmp/worker_check_started ]; then
  _log "worker logs:"; docker logs "$WORKER_CONTAINER" 2>&1 | tail -40 || true
  fail "worker never began monitor check" 1
fi
_log "worker_ready_server_up"

###############################################################################
# Parse the real worker id from the worker logs so completion can be attributed
# to the actual worker (not a diagnostic).
###############################################################################
WORKER_ID=$(docker logs "$WORKER_CONTAINER" 2>&1 | grep -oE 'id=[^)]+' | tail -1 | sed 's/^id=//')
_log "real worker id: $WORKER_ID"
[ -n "$WORKER_ID" ] || fail "could not parse worker id from logs" 1

###############################################################################
# 15. Docker stop request (backgrounded). Initiate stop while the /health check
#    is in flight so drain is exercised.
###############################################################################
_stage "docker_stop"
START=$(date +%s)
docker stop -t 35 "$WORKER_CONTAINER" >/dev/null 2>&1 &
STOP_PID=$!
_log "docker stop initiated (pid=$STOP_PID)"

###############################################################################
# Wait for the worker to enter DRAINING (stop received, no new claims).
###############################################################################
_stage "drain_wait"
for i in $(seq 1 40); do
  if docker logs "$WORKER_CONTAINER" 2>&1 | grep -q "drain start"; then
    _log "drain_start_detected"
    break
  fi
  sleep 1
done
if ! docker logs "$WORKER_CONTAINER" 2>&1 | grep -q "drain start"; then
  _log "worker logs:"; docker logs "$WORKER_CONTAINER" 2>&1 | tail -40 || true
  fail "worker never entered drain" 1
fi

###############################################################################
# Mid-drain assertion: the REAL worker (parsed from logs) must hold the slow
# /health lease. This attributes the in-flight check to the worker and fails
# if a diagnostic stole the claim.
###############################################################################
MID_DRAIN_CLAIMED=$(docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -tAc "SELECT claimed_by FROM monitors WHERE name='ci';" 2>&1) || true
_log "mid-drain ci claimed_by=$MID_DRAIN_CLAIMED worker_id=$WORKER_ID"
[ "$MID_DRAIN_CLAIMED" = "$WORKER_ID" ] || fail "ci not held by real worker during drain (expected $WORKER_ID, got $MID_DRAIN_CLAIMED)" 1

###############################################################################
# Make ci-new due AFTER drain begins. The worker is draining so it must not
# claim it. ci-new must never be checked, leased, or hit.
###############################################################################
docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -c \
  "UPDATE monitors SET next_check_at = now() - interval '1 minute' WHERE name='ci-new';" >/dev/null 2>&1 || fail "make ci-new due" 1
_log "ci-new made due after drain start"

###############################################################################
# Release the held /health response so the in-flight check completes during
# drain. The response is sent after stop initiation (stop was backgrounded
# before drain start).
###############################################################################
_stage "release_response"
echo 1 > /tmp/release_health
for i in $(seq 1 40); do
  [ -f /tmp/health_responded ] && break
  sleep 0.5
done
if [ ! -f /tmp/health_responded ]; then
  _log "worker logs:"; docker logs "$WORKER_CONTAINER" 2>&1 | tail -40 || true
  fail "/health response was never released" 1
fi
_log "health_responded (response sent after stop initiation)"

###############################################################################
# Wait for docker stop to complete, then inspect the container exit code.
###############################################################################
wait $STOP_PID || true
STOP_CODE=$?
END=$(date +%s)
STOP_SECONDS=$((END-START))
CODE=$(docker inspect -f '{{.State.ExitCode}}' "$WORKER_CONTAINER" 2>/dev/null || echo unknown)
_log "STOP_SECONDS=$STOP_SECONDS STOP_CODE=$STOP_CODE EXIT_CODE=$CODE"

###############################################################################
# 16. Assertions
###############################################################################
_stage "assertions"
RESULTS=$(docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -tAc "SELECT count(*) FROM check_results;")
CLAIMED_CI=$(docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -tAc "SELECT claimed_by FROM monitors WHERE name='ci';")
CLAIMED_CI_NEW=$(docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -tAc "SELECT claimed_by FROM monitors WHERE name='ci-new';")
RESULTS_CI_NEW=$(docker exec "$PG_CONTAINER" env PGPASSWORD="$DBPW" psql -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$DBCI" -d "$DBCI" -tAc "SELECT count(*) FROM check_results cr JOIN monitors m ON cr.monitor_id=m.id WHERE m.name='ci-new';")
_log "RESULTS=$RESULTS CLAIMED_CI=$CLAIMED_CI CLAIMED_CI_NEW=$CLAIMED_CI_NEW RESULTS_CI_NEW=$RESULTS_CI_NEW STOP_SECONDS=$STOP_SECONDS"

[ "$CODE" = "0" ] || fail "worker exit code $CODE (expected 0)" 1
[ "$RESULTS" = "1" ] || fail "check_results=$RESULTS (expected 1; only ci checked)" 1
[ -z "$CLAIMED_CI" ] || fail "ci lease not released: $CLAIMED_CI" 1
[ "$RESULTS_CI_NEW" = "0" ] || fail "ci-new was checked ($RESULTS_CI_NEW results)" 1
[ -z "$CLAIMED_CI_NEW" ] || fail "ci-new leased: $CLAIMED_CI_NEW" 1
[ ! -f /tmp/new_hit ] || fail "ci-new /new was hit by the server" 1
[ "$STOP_SECONDS" -lt 35 ] || fail "docker stop took $STOP_SECONDSs (>= 35s grace)" 1
_log "PASS container_shutdown"

###############################################################################
# 17. Cleanup (runs via EXIT trap on success and failure)
###############################################################################
