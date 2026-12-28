#!/usr/bin/env bash
# Real-container worker shutdown test (CI only). No secrets in markers.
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

STAGE="start"
_log() { printf '[%s] %s\n' "$(date -u +%H:%M:%S)" "$*"; }
_stage() { STAGE="$1"; _log "STAGE=$STAGE"; }
_fail() {
  _log "FAILED stage=$STAGE cmd=$1 exit=${2:-?}"
  docker logs pg-test 2>&1 | tail -30 || true
  docker logs worker-test 2>&1 | tail -30 || true
  exit "${2:-1}"
}
cleanup() {
  docker rm -f worker-test >/dev/null 2>&1 || true
  docker rm -f pg-test >/dev/null 2>&1 || true
}
trap cleanup EXIT
trap 'fail $?' ERR
fail() { _log "ERR exit=$1 stage=$STAGE"; docker logs pg-test 2>&1 | tail -20 || true; docker logs worker-test 2>&1 | tail -20 || true; exit "${1:-1}"; }

_stage "script_start"
docker info >/dev/null 2>&1 || fail "docker info"
_log "docker_ok"

_stage "postgres_start"
docker run -d --name pg-test --network host \
  -e POSTGRES_USER="$DBCI" -e POSTGRES_PASSWORD="$DBPW" -e POSTGRES_DB="$DBCI" \
  postgres:16-alpine >/dev/null || fail "docker run pg-test"
for i in $(seq 1 30); do
  docker exec pg-test pg_isready -U "$DBCI" >/dev/null 2>&1 && break
  sleep 1
done
docker exec pg-test pg_isready -U "$DBCI" >/dev/null 2>&1 || fail "pg readiness"
_log "postgres_ready"

_stage "migrations"
docker run --rm --network host \
  -e DATABASE_URL="$DBURL" -e SECRET_KEY="$SECRET_KEY" \
  "$IMAGE" alembic upgrade head >/tmp/migrate.log 2>&1 || { _log "migration log:"; tail -20 /tmp/migrate.log; fail "alembic"; }
_log "migrations_done"

_stage "slow_server"
python3 - "$PORT" <<'PY' &
import socket, time, sys, os
port = int(sys.argv[1])
s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
s.bind(("127.0.0.1", port)); s.listen(1)
open("/tmp/server_hit","w").write("1")
conn, _ = s.accept()
conn.sendall(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok")
time.sleep(30)
conn.close(); s.close()
PY
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true; cleanup' EXIT
sleep 1
_log "slow_server_started"

_stage "monitor_insert"
docker exec pg-test psql -U "$DBCI" -d "$DBCI" -q -c \
  "INSERT INTO users (email,hashed_password,is_active,created_at,updated_at) VALUES ('ci@x.com','x',true,now(),now()) RETURNING id;" >/tmp/uid.txt 2>&1 || { _log "psql log:"; tail -20 /tmp/uid.txt; fail "insert user"; }
UID=$(cat /tmp/uid.txt | tr -d '[:space:]')
docker exec pg-test psql -U "$DBCI" -d "$DBCI" -c \
  "INSERT INTO monitors (user_id,name,url,monitor_type,http_method,expected_status_code,interval_seconds,timeout_seconds,failure_threshold,current_status,next_check_at,enabled,created_at,updated_at)
   VALUES ($UID,'ci','http://127.0.0.1:$PORT/health','website','GET',200,60,5,3,'unknown',now() - interval '1 minute',true,now(),now());" >/tmp/mon.log 2>&1 || { _log "monitor log:"; tail -20 /tmp/mon.log; fail "insert monitor"; }
_log "monitor_inserted uid=$UID"

_stage "worker_start"
docker run -d --name worker-test --network host \
  -e DATABASE_URL="$DBURL" -e SECRET_KEY="$SECRET_KEY" \
  -e MONITORING_INTERVAL_SECONDS=1 -e SSRF_ALLOW_LOOPBACK=true \
  -e ALLOWED_PORTS="80,443,$PORT" \
  "$IMAGE" python app/workers/monitor_worker.py >/dev/null || fail "docker run worker"
_log "worker_container_started"

_stage "worker_ready"
if ! docker inspect -f '{{.State.Running}}' worker-test | grep -q true; then
  _log "worker logs:"; docker logs worker-test 2>&1 | tail -40; fail "worker not running"
fi
for i in $(seq 1 40); do
  [ -f /tmp/server_hit ] && break
  sleep 1
done
[ -f /tmp/server_hit ] || { _log "worker logs:"; docker logs worker-test 2>&1 | tail -40; fail "worker never started check"; }
_log "worker_check_started"

_stage "docker_stop"
START=$(date +%s)
docker stop -t 35 worker-test >/dev/null || fail "docker stop"
END=$(date +%s)
CODE=$(docker inspect -f '{{.State.ExitCode}}' worker-test)
_log "STOP_SECONDS=$((END-START)) EXIT_CODE=$CODE"

_stage "assertions"
RESULTS=$(docker exec pg-test psql -U "$DBCI" -d "$DBCI" -tAc "SELECT count(*) FROM check_results;")
CLAIMED=$(docker exec pg-test psql -U "$DBCI" -d "$DBCI" -tAc "SELECT claimed_by FROM monitors;")
_log "RESULTS=$RESULTS CLAIMED_BY=$CLAIMED"
[ "$CODE" = "0" ] || fail "exit code $CODE"
[ "$RESULTS" = "1" ] || fail "results=$RESULTS"
[ -z "$CLAIMED" ] || fail "lease not released: $CLAIMED"
_log "PASS container_shutdown"
