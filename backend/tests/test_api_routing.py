"""End-to-end API-through-Nginx contract test (requires nginx)."""

import os
import shutil
import socket
import subprocess
import sys
import time
from pathlib import Path

import httpx
import pytest
from app.models.db import Monitor
from app.schemas import UserCreate
from app.services import auth as auth_service
from sqlmodel import Session, SQLModel, create_engine

BACKEND_ROOT = Path(__file__).resolve().parents[1]


def _free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _wait_for_http(url: str, timeout: float = 15.0) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            response = httpx.get(url, timeout=1.0)
            if response.status_code < 500:
                return
        except httpx.HTTPError:
            pass
        time.sleep(0.1)
    raise RuntimeError(f"Timed out waiting for {url}")


@pytest.mark.skipif(shutil.which("nginx") is None, reason="nginx is not installed")
def test_authenticated_request_through_nginx(tmp_path):
    database_path = tmp_path / "routing.db"
    engine = create_engine(
        f"sqlite:///{database_path}",
        connect_args={"check_same_thread": False},
    )
    SQLModel.metadata.create_all(engine)
    with Session(engine) as session:
        user = auth_service.create_user(
            session,
            UserCreate(email="routing@example.com", password="securepass123"),
        )
        session.add(
            Monitor(
                user_id=user.id,
                name="Nginx Routing",
                url="https://example.com",
                interval_seconds=60,
                current_status="up",
            )
        )
        session.commit()

    backend_port = _free_port()
    frontend_port = _free_port()
    env = os.environ.copy()
    env["DATABASE_URL"] = f"sqlite:///{database_path}"
    env["SECRET_KEY"] = "test-secret-key-do-not-use-in-production"
    env["ENVIRONMENT"] = "development"

    uvicorn = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            str(backend_port),
        ],
        cwd=BACKEND_ROOT,
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    temp_dir = tmp_path / "nginx"
    temp_dir.mkdir()
    for name in ("client_temp", "proxy_temp", "fastcgi_temp", "uwsgi_temp", "scgi_temp"):
        (temp_dir / name).mkdir()

    nginx_conf = temp_dir / "nginx.conf"
    nginx_conf.write_text(
        f"""
worker_processes 1;
error_log {temp_dir / 'error.log'} warn;
pid {temp_dir / 'nginx.pid'};
events {{ worker_connections 128; }}
http {{
    access_log {temp_dir / 'access.log'};
    client_body_temp_path {temp_dir / 'client_temp'};
    proxy_temp_path {temp_dir / 'proxy_temp'};
    fastcgi_temp_path {temp_dir / 'fastcgi_temp'};
    uwsgi_temp_path {temp_dir / 'uwsgi_temp'};
    scgi_temp_path {temp_dir / 'scgi_temp'};
    server {{
        listen 127.0.0.1:{frontend_port};
        location /api/v1/ {{
            proxy_pass http://127.0.0.1:{backend_port};
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
        }}
    }}
}}
""".strip()
        + "\n"
    )

    nginx = subprocess.Popen(
        ["nginx", "-c", str(nginx_conf), "-p", str(temp_dir), "-g", "daemon off;"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    try:
        _wait_for_http(f"http://127.0.0.1:{backend_port}/health")
        _wait_for_http(f"http://127.0.0.1:{frontend_port}/api/v1/health")

        client = httpx.Client(base_url=f"http://127.0.0.1:{frontend_port}", timeout=5.0)
        login = client.post(
            "/api/v1/auth/login",
            json={"email": "routing@example.com", "password": "securepass123"},
        )
        assert login.status_code == 200, login.text
        token = login.json()["access_token"]

        monitors = client.get(
            "/api/v1/monitors",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert monitors.status_code == 200, monitors.text
        assert any(item["name"] == "Nginx Routing" for item in monitors.json()["items"])

        missing = client.get(
            "/api/v1/monitors/999999",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert missing.status_code == 404
    finally:
        nginx.terminate()
        uvicorn.terminate()
        for process in (nginx, uvicorn):
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=5)