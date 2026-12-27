import os, subprocess, threading, time, socket, sys, signal, faulthandler
from datetime import UTC, datetime, timedelta

PORT = 8123
DB_URL = "postgresql+psycopg2://loop_b9:loop_b9@127.0.0.1:5439/loop_b9"
SECRET = "ci-test-secret-key-minimum-thirty-two-chars-long"

# migrations
env = dict(os.environ)
env["DATABASE_URL"] = DB_URL
env["DATABASE_TEST_URL"] = DB_URL
env["SECRET_KEY"] = SECRET
env["MONITORING_INTERVAL_SECONDS"] = "1"
env["PYTHONUNBUFFERED"] = "1"
env["SSRF_ALLOW_LOOPBACK"] = "true"
env["ALLOWED_PORTS"] = f"80,443,{PORT}"
subprocess.run(["python3", "-m", "alembic", "upgrade", "head"], cwd=".", env=env, check=True)

# local slow server
received = threading.Event()
def server():
    s = socket.socket(socket.AF_INET6, socket.SOCK_STREAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s.bind(("::1", PORT))
    s.listen(1)
    conn, _ = s.accept()
    received.set()
    time.sleep(8)
    conn.sendall(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok")
    conn.close(); s.close()
threading.Thread(target=server, daemon=True).start()
print('SERVER_STARTED', flush=True)

# insert monitor
import psycopg2
conn = psycopg2.connect("postgresql://loop_b9:loop_b9@127.0.0.1:5439/loop_b9")
cur = conn.cursor()
cur.execute("TRUNCATE monitors, users, check_results, incidents, notifications, worker_heartbeats, deployments CASCADE;")
cur.execute("INSERT INTO users (email, hashed_password, is_active, created_at, updated_at) VALUES ('smoke@x.com','x',true,now(),now()) RETURNING id;")
uid = cur.fetchone()[0]
cur.execute("""INSERT INTO monitors (user_id, name, url, monitor_type, http_method, expected_status_code, interval_seconds, timeout_seconds, failure_threshold, current_status, next_check_at, enabled, created_at, updated_at)
    VALUES (%s,'smoke','http://localhost:%s/health','website','GET',200,60,5,3,'unknown',now() - interval '1 minute',true,now(),now())""", (uid, PORT))
conn.commit(); conn.close()

# start worker
print('WORKER_STARTING', flush=True)
proc = subprocess.Popen(["python3", "-m", "app.workers.monitor_worker"], cwd=".", env=env, stdout=open("/tmp/worker.log","w"), stderr=subprocess.STDOUT)
# wait for request received
assert received.wait(timeout=15), "server never received request"
time.sleep(0.5)
proc.send_signal(__import__("signal").SIGTERM)
try:
    proc.wait(timeout=25)
except subprocess.TimeoutExpired:
    proc.kill(); print("TIMEOUT"); sys.exit(1)

# assertions
conn = psycopg2.connect("postgresql://loop_b9:loop_b9@127.0.0.1:5439/loop_b9")
cur = conn.cursor()
cur.execute("SELECT count(*) FROM check_results;")
n = cur.fetchone()[0]
cur.execute("SELECT claimed_by, lease_expires_at FROM monitors;")
row = cur.fetchone()
conn.close()
print("exit_code", proc.returncode, "results", n, "claimed_by", row[0])
assert proc.returncode == 0
assert n == 1
assert row[0] is None
print("PASS scenario1")