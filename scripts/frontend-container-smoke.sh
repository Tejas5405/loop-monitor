#!/usr/bin/env bash
set -euo pipefail

# Stage 10.3C frontend container smoke tests.
# Validates both the AWS/default Nginx configuration (no 'api' DNS alias) and
# the local Docker Compose configuration (nginx proxies /api/v1/* to an 'api'
# service on the Compose network).

DEFAULT_IMAGE="loop-monitor-frontend-default"
COMPOSE_IMAGE="loop-monitor-frontend-compose"
NET_DEFAULT="loop-smoke-default"
NET_COMPOSE="loop-smoke-compose"
CONTAINER_DEFAULT="loop-frontend-default"
CONTAINER_COMPOSE="loop-frontend-compose"
MOCK_API="loop-mock-api"

cleanup() {
  echo "Cleaning up containers and networks..."
  docker rm -f "$CONTAINER_DEFAULT" "$CONTAINER_COMPOSE" "$MOCK_API" >/dev/null 2>&1 || true
  docker network rm "$NET_DEFAULT" "$NET_COMPOSE" >/dev/null 2>&1 || true
}
trap cleanup EXIT

wait_for_port() {
  local host="$1" port="$2" timeout="${3:-30}"
  local elapsed=0
  until (echo > /dev/tcp/"$host"/"$port") >/dev/null 2>&1; do
    if (( elapsed >= timeout )); then
      echo "TIMEOUT: $host:$port not reachable after ${timeout}s" >&2
      exit 1
    fi
    sleep 1
    elapsed=$((elapsed + 1))
  done
}

assert_status() {
  local label="$1" url="$2" expected="$3"
  local actual
  actual="$(curl -s -o /dev/null -w "%{http_code}" --max-time 15 "$url" || echo "000")"
  if [[ "$actual" == "$expected" ]]; then
    echo "PASS: $label -> $actual"
  else
    echo "FAIL: $label -> $actual (expected $expected)" >&2
    exit 1
  fi
}

assert_contains() {
  local label="$1" url="$2" needle="$3"
  local body
  body="$(curl -s --max-time 15 "$url" || true)"
  if [[ "$body" == *"$needle"* ]]; then
    echo "PASS: $label contains '$needle'"
  else
    echo "FAIL: $label does not contain '$needle'" >&2
    exit 1
  fi
}

echo "=== Build default (AWS) frontend image ==="
docker build \
  --build-arg NGINX_CONFIG=default \
  -t "$DEFAULT_IMAGE" \
  -f Dockerfile.frontend \
  .

echo "=== Build compose frontend image ==="
docker build \
  --build-arg NGINX_CONFIG=compose \
  -t "$COMPOSE_IMAGE" \
  -f Dockerfile.frontend \
  .

echo "=== Validate docker compose ==="
POSTGRES_PASSWORD=ci_validation_placeholder_only \
  JWT_SECRET=ci_validation_placeholder_secret_minimum_32_chars \
  GRAFANA_ADMIN_PASSWORD=ci_validation_placeholder_only \
  docker compose config --quiet

echo "=== TEST 1: Default image without 'api' DNS alias ==="
docker network create "$NET_DEFAULT" >/dev/null
docker run -d --name "$CONTAINER_DEFAULT" --network "$NET_DEFAULT" -p 18080:8080 "$DEFAULT_IMAGE" >/dev/null
wait_for_port 127.0.0.1 18080
sleep 2

assert_status "default /healthz" "http://127.0.0.1:18080/healthz" 200
assert_status "default /" "http://127.0.0.1:18080/" 200
assert_status "default /dashboard/settings SPA" "http://127.0.0.1:18080/dashboard/settings" 200
assert_status "default /metrics" "http://127.0.0.1:18080/metrics" 404
assert_status "default /api/" "http://127.0.0.1:18080/api/" 404
assert_status "default /api/v1/monitors (no proxy -> 404)" "http://127.0.0.1:18080/api/v1/monitors" 404

ASSET_PATH="$(docker run --rm --network "$NET_DEFAULT" "$DEFAULT_IMAGE" \
  sh -c 'ls /usr/share/nginx/html/assets/index-*.js 2>/dev/null | head -1')"
ASSET_URL="http://127.0.0.1:18080/assets/$(basename "$ASSET_PATH")"
assert_status "default static asset" "$ASSET_URL" 200

echo "=== TEST 2: Compose image with mock 'api' API service ==="
docker network create "$NET_COMPOSE" >/dev/null

# Mock API named 'api' on port 8000; echoes back the request path.
docker run -d --name "$MOCK_API" --network "$NET_COMPOSE" --network-alias api -p 18000:8000 \
  python:3.13-slim \
  python3 -c "
import http.server
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        body = b'MOCK_API_OK:' + self.path.encode()
        self.send_response(200)
        self.end_headers()
        self.wfile.write(body)
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('0.0.0.0', 8000), H).serve_forever()
" >/dev/null
wait_for_port 127.0.0.1 18000

docker run -d --name "$CONTAINER_COMPOSE" --network "$NET_COMPOSE" -p 18081:8080 "$COMPOSE_IMAGE" >/dev/null
wait_for_port 127.0.0.1 18081
sleep 2

assert_status "compose /healthz" "http://127.0.0.1:18081/healthz" 200
assert_status "compose /api/v1/test reaches mock" "http://127.0.0.1:18081/api/v1/test" 200
assert_contains "compose /api/v1/test exact path" "http://127.0.0.1:18081/api/v1/test" "MOCK_API_OK:/api/v1/test"
assert_status "compose /metrics" "http://127.0.0.1:18081/metrics" 404

echo "ALL FRONTEND CONTAINER SMOKE TESTS PASSED"
