"""Pytest configuration and test database fixtures."""

# ruff: noqa: I001 -- app imports must follow the test environment setup.

import os
import socket
from pathlib import Path

import pytest
from sqlalchemy import delete
from fastapi.testclient import TestClient
from sqlmodel import Session, SQLModel, create_engine

from app.models.db import RateLimit

TEST_DATABASE_URL = os.environ.get("DATABASE_TEST_URL") or "sqlite:///./test_pulse.db"
os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ.setdefault("SECRET_KEY", "test-secret-key-do-not-use-in-production")

from app.core.database import get_session  # noqa: E402
from app.main import app  # noqa: E402
from app.schemas import UserCreate  # noqa: E402
from app.services import auth as auth_service  # noqa: E402

connect_args = {"check_same_thread": False} if TEST_DATABASE_URL.startswith("sqlite") else {}
test_engine = create_engine(TEST_DATABASE_URL, connect_args=connect_args)


@pytest.fixture(autouse=True)
def deterministic_public_dns(monkeypatch):
    """Keep documentation-host tests deterministic without allowing private IPs."""
    real_getaddrinfo = socket.getaddrinfo

    def fake_getaddrinfo(host, port, *args, **kwargs):
        if host in {"example.com", "example.org"}:
            return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", port))]
        return real_getaddrinfo(host, port, *args, **kwargs)

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)


@pytest.fixture(scope="session", autouse=True)
def prepare_test_database():
    if TEST_DATABASE_URL.startswith("postgres"):
        # Exercise Alembic as the schema authority for PostgreSQL runs.
        from alembic import command
        from alembic.config import Config

        backend_root = Path(__file__).resolve().parents[1]
        config = Config(str(backend_root / "alembic.ini"))
        config.set_main_option("script_location", str(backend_root / "migrations"))
        config.set_main_option("sqlalchemy.url", TEST_DATABASE_URL)
        command.upgrade(config, "head")
        yield
    else:
        SQLModel.metadata.drop_all(test_engine)
        SQLModel.metadata.create_all(test_engine)
        yield
        SQLModel.metadata.drop_all(test_engine)


@pytest.fixture(autouse=True)
def clean_rate_limits():
    with Session(test_engine) as session:
        session.exec(delete(RateLimit))
        session.commit()


@pytest.fixture()
def session(prepare_test_database):
    connection = test_engine.connect()
    transaction = connection.begin()
    session = Session(bind=connection)

    def get_session_override():
        return session

    app.dependency_overrides[get_session] = get_session_override
    yield session
    app.dependency_overrides.clear()
    session.close()
    transaction.rollback()
    connection.close()


@pytest.fixture()
def client(session):
    return TestClient(app)


@pytest.fixture()
def test_user(session):
    return auth_service.create_user(session, UserCreate(email="user@example.com", password="securepass123"))


@pytest.fixture()
def auth_token(client, test_user):
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": "user@example.com", "password": "securepass123"},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


@pytest.fixture()
def auth_headers(auth_token):
    return {"Authorization": f"Bearer {auth_token}"}
