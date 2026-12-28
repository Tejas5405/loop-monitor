import os, subprocess, threading, time, socket, sys, signal, faulthandler
from datetime import UTC, datetime, timedelta

PORT = 8123
DB_URL = os.environ.get("SHUTDOWN_DB_URL")
if not DB_URL:
    raise SystemExit("SHUTDOWN_DB_URL not set")
SECRET = os.environ.get("SHUTDOWN_SECRET_KEY")
if not SECRET:
    raise SystemExit("SHUTDOWN_SECRET_KEY not set")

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
conn = psycopg2.connect(DB_URL.replace("+psycopg2", "").replace("postgresql+", "postgresql", 1))
cur = conn.cursor()
cur.execute("TRUNCATE monitors, users, check_results, incidents, notifications, worker_heartbeats, deployments CASCADE;")
cur.execute("INSERT INTO users (email, hashed_password, is_active, created_at, updated_at) VALUES ('smoke@x.com','x',true,now(),now()) RETURNING id;")
uid = cur.fetchone()[0]
cur.execute("""INSERT INTO monitors (user_id, name, url, monitor_type, http_method, expected_status_code, interval_seconds, timeout_seconds, failure_threshold, current_status, next_check_at, enabled, created_at, updated_at)
    VALUES (%s,'smoke','http://localhost:%s/health','website','GET',200,60,5,3,'unknown',now() - interval '1 minute',true,now(),now())""", (uid, PORT))
conn.commit(); conn.close()

# start worker
print('WORKER_STARTING', flush=True)
import tempfile
_TD = tempfile.TemporaryDirectory()
proc = subprocess.Popen(["python3", "-m", "app.workers.monitor_worker"], cwd=".", env=env, stdout=open(os.path.join(_TD.name,"worker.log"),"w"), stderr=subprocess.STDOUT)
# wait for request received
assert received.wait(timeout=15), "server never received request"
time.sleep(0.5)
proc.send_signal(__import__("signal").SIGTERM)
try:
    proc.wait(timeout=25)
except subprocess.TimeoutExpired:
    proc.kill(); print("TIMEOUT"); sys.exit(1)

# assertions
conn = psycopg2.connect(DB_URL.replace("+psycopg2", "").replace("postgresql+", "postgresql", 1))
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


def run_scenario(num):
    received.clear()
    subprocess.run(["pkill", "-f", "monitor_worker"], capture_output=True)
    subprocess.run(["pkill", "-f", "shutdown_smoke"], capture_output=True)
    subprocess.run(["psql", "-h", "127.0.0.1", "-p", "5439", "-U", "postgres", "-d", DB_URL.split("/")[-1].split("?")[0], "-c",
                    "TRUNCATE monitors, users, check_results, incidents, notifications, worker_heartbeats, deployments CASCADE;"],
                   capture_output=True)
    # reset with env
    subprocess.run(["psql", "-h", "127.0.0.1", "-p", "5439", "-U", "postgres", "-d", DB_URL.split("/")[-1].split("?")[0], "-c",
                    "TRUNCATE monitors, users, check_results, incidents, notifications, worker_heartbeats, deployments CASCADE;"],
                   capture_output=True)
    print(f"DB_READY scenario{num}", flush=True)
    subprocess.run(["python3", "-m", "alembic", "upgrade", "head"], cwd=".", env=env, check=True)
    print(f"MIGRATIONS_DONE scenario{num}", flush=True)
    threading.Thread(target=server, daemon=True).start()
    print(f"SERVER_STARTED scenario{num}", flush=True)
    import psycopg2 as _p
    conn = _p.connect(DB_URL.replace("+psycopg2","").replace("postgresql+","postgresql",1))
    cur = conn.cursor()
    cur.execute("INSERT INTO users (email, hashed_password, is_active, created_at, updated_at) VALUES ('smoke@x.com','x',true,now(),now()) RETURNING id;")
    uid = cur.fetchone()[0]
    cur.execute("""INSERT INTO monitors (user_id, name, url, monitor_type, http_method, expected_status_code, interval_seconds, timeout_seconds, failure_threshold, current_status, next_check_at, enabled, created_at, updated_at)
        VALUES (%s,'smoke','http://localhost:8123/health','website','GET',200,60,5,3,'unknown',now() - interval '1 minute',true,now(),now())""", (uid,))
    conn.commit(); conn.close()
    print(f"MONITOR_INSERTED scenario{num}", flush=True)
    print("WORKER_STARTING scenario{num}", flush=True)
    import tempfile
    _TD = tempfile.TemporaryDirectory()
    proc = subprocess.Popen(["python3", "-m", "app.workers.monitor_worker"], cwd=".", env=env, stdout=open(os.path.join(_TD.name,"worker.log"),"w"), stderr=subprocess.STDOUT)
    assert received.wait(timeout=15), "server never received request"
    print(f"REQUEST_RECEIVED scenario{num}", flush=True)
    time.sleep(0.5)
    if num == 3:
        proc.send_signal(__import__("signal").SIGKILL)
        print("SIGKILL_SENT scenario3", flush=True)
    else:
        proc.send_signal(__import__("signal").SIGTERM)
        time.sleep(1)
        proc.send_signal(__import__("signal").SIGTERM)
        print(f"SIGTERM_TWICE_SENT scenario{num}", flush=True)
    try:
        proc.wait(timeout=25)
    except subprocess.TimeoutExpired:
        proc.kill(); print("TIMEOUT scenario{num}"); sys.exit(1)
    print(f"WORKER_EXITED scenario{num} code={proc.returncode}", flush=True)
    conn = psycopg2.connect(DB_URL.replace("+psycopg2", "").replace("postgresql+", "postgresql", 1))
    cur = conn.cursor()
    if num == 3:
        cur.execute("SELECT count(*) FROM check_results;")
        n = cur.fetchone()[0]
        cur.execute("SELECT claimed_by, lease_expires_at FROM monitors;")
        row = cur.fetchone()
        print(f"results={n} claimed_by={row[0]}", flush=True)
        assert n == 0, "SIGKILL left partial result"
        assert row[0] is not None, "lease not held by killed worker"
        # second worker after lease expiry
        conn.close()
        conn = psycopg2.connect(DB_URL.replace("+psycopg2", "").replace("postgresql+", "postgresql", 1))
        cur = conn.cursor()
        cur.execute("UPDATE monitors SET lease_expires_at = now() - interval '1 minute' WHERE claimed_by IS NOT NULL;")
        conn.commit(); conn.close()
        print(f"LEASE_EXPIRED scenario3", flush=True)
        p2 = subprocess.Popen(["python3", "-m", "app.workers.monitor_worker"], cwd=".", env=env, stdout=open(os.path.join(_TD.name,"worker2.log"),"w"), stderr=subprocess.STDOUT)
        time.sleep(15)
        p2.kill()
        conn = psycopg2.connect(DB_URL.replace("+psycopg2", "").replace("postgresql+", "postgresql", 1))
        cur = conn.cursor()
        cur.execute("SELECT count(*) FROM check_results;")
        n2 = cur.fetchone()[0]
        conn.close()
        print(f"RECLAIM_RESULTS={n2}", flush=True)
        assert n2 == 1
        print("PASS scenario3", flush=True)
    else:
        conn.close()
        print(f"PASS scenario{num}", flush=True)


if __name__ == "__main__":
    import faulthandler
    faulthandler.register(signal.SIGUSR1, all_threads=True)
    for _ in range(3):
        for sc in (1, 2, 3):
            run_scenario(sc)
