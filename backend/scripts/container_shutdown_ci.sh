#!/usr/bin/env bash
set -euo pipefail
# Real-container worker shutdown test (CI only).
IMAGE=loop-monitor-backend:ci
PGPORT=55432
PORT=18123
DBCI="${DBCI:?}"
DBPW="${DBPW:?}"
DBURL="${DBURL:?}"
export DATABASE_URL="$DBURL"
export SECRET_KEY="ci-test-secret-key-minimum-thirty-two-chars-long"
export MONITORING_INTERVAL_SECONDS=1
export PYTHONUNBUFFERED=1
export SSRF_ALLOW_LOOPBACK=true
export ALLOWED_PORTS="80,443,${PORT}"

cleanup() {
  docker rm -f worker-test >/dev/null 2>&1 || true
  docker rm -f pg-test >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker run -d --name pg-test --network host \
  -e POSTGRES_USER="$DBCI" -e POSTGRES_PASSWORD="$DBPW" -e POSTGRES_DB="$DBCI" \
  postgres:16-alpine >/dev/null
for i in $(seq 1 30); do
  docker exec pg-test pg_isready -U "$DBCI" >/dev/null 2>&1 && break
  sleep 1
done

# Apply migrations using the built image (real migrations).
docker run --rm --network host \
  -e DATABASE_URL="$DBURL" -e SECRET_KEY="$SECRET_KEY" \
  "$IMAGE" alembic upgrade head >/dev/null

# Slow HTTP server on the CI runner.
python3 - "$PORT" <<'PY' &
import socket, time, sys
port = int(sys.argv[1])
s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
s.bind(("127.0.0.1", port)); s.listen(1)
conn, _ = s.accept()
conn.sendall(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok")
time.sleep(30)
conn.close(); s.close()
PY
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true; cleanup' EXIT
sleep 1

# Insert a due monitor.
docker exec pg-test psql -U "$DBCI" -d "$DBCI" -q -c \
  "CREATE TABLE IF NOT EXISTS x (id int);" >/dev/null 2>&1 || true
docker exec pg-test psql -U "$DBCI" -d "$DBCI" -c \
  "INSERT INTO users (email,hashed_password,is_active,created_at,updated_at) VALUES ('ci@x.com','x',true,now(),now()) RETURNING id;" >/dev/null
UID=$(docker exec pg-test psql -U "$DBCI" -d "$DBCI" -tAc "SELECT id FROM users ORDER BY id DESC LIMIT 1;")
docker exec pg-test psql -U "$DBCI" -d "$DBCI" -c \
  "INSERT INTO monitors (user_id,name,url,monitor_type,http_method,expected_status_code,interval_seconds,timeout_seconds,failure_threshold,current_status,next_check_at,enabled,created_at,updated_at)
   VALUES ($UID,'ci','http://127.0.0.1:$PORT/health','website','GET',200,60,5,3,'unknown',now() - interval '1 minute',true,now(),now());" >/dev/null

# Start the worker container (production image + entrypoint + command).
docker run -d --name worker-test --network host \
  -e DATABASE_URL="$DBURL" -e SECRET_KEY="$SECRET_KEY" \
  -e MONITORING_INTERVAL_SECONDS=1 -e SSRF_ALLOW_LOOPBACK=true \
  -e ALLOWED_PORTS="80,443,$PORT" \
  -p "$PORT:$PORT" \
  "$IMAGE" python app/workers/monitor_worker.py >/dev/null
echo "WORKER_STARTED"

# Wait for the worker to actually request the slow server (check server logs / poll).
sleep 12

# Graceful stop with the configured grace period.
START=$(date +%s)
docker stop -t 35 worker-test >/dev/null
END=$(date +%s)
CODE=$(docker inspect -f '{{.State.ExitCode}}' worker-test)
echo "STOP_SECONDS=$((END-START)) EXIT_CODE=$CODE"
docker logs worker-test 2>&1 | tail -50 || true

# Assertions.
docker inspect -f '{{.State.ExitCode}}' worker-test | grep -q '^0$' || { echo "FAIL exit"; exit 1; }
RESULTS=$(docker exec pg-test psql -U "$DBCI" -d "$DBCI" -tAc "SELECT count(*) FROM check_results;")
CLAIMED=$(docker exec pg-test psql -U "$DBCI" -d "$DBCI" -tAc "SELECT claimed_by FROM monitors;")
echo "RESULTS=$RESULTS CLAIMED_BY=$CLAIMED"
[ "$RESULTS" = "1" ] || { echo "FAIL results=$RESULTS"; exit 1; }
[ -z "$CLAIMED" ] || { echo "FAIL lease not released"; exit 1; }
echo "PASS container_shutdown"
