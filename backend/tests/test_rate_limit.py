"""Rate limiting tests.

The middleware writes to the shared application engine; these tests point it at
a dedicated database so they are not blocked by the per-test transaction used by
the API session fixture.
"""

import pytest
from app.core import rate_limit
from sqlmodel import SQLModel, create_engine


@pytest.fixture
def rate_limit_engine(tmp_path, monkeypatch):
    engine = create_engine(
        f"sqlite:///{tmp_path / 'rate_limits.db'}",
        connect_args={"check_same_thread": False},
    )
    SQLModel.metadata.create_all(engine)
    monkeypatch.setattr(rate_limit, "engine", engine)
    monkeypatch.setattr(rate_limit.settings, "rate_limit_auth", 2, raising=False)
    yield engine
    engine.dispose()


def test_login_rate_limited_after_threshold(client, rate_limit_engine, test_user):
    payload = {"email": "user@example.com", "password": "wrongpassword"}

    for _ in range(2):
        assert client.post("/api/v1/auth/login", json=payload).status_code == 401

    response = client.post("/api/v1/auth/login", json=payload)
    assert response.status_code == 429
    assert response.headers["x-ratelimit-limit"] == "2"
    assert int(response.headers["x-ratelimit-remaining"]) == 0
    assert int(response.headers["retry-after"]) > 0


def test_forwarded_for_ignored_without_trusted_proxies(client, rate_limit_engine, test_user):
    payload = {"email": "user@example.com", "password": "wrongpassword"}

    for _ in range(2):
        client.post("/api/v1/auth/login", json=payload)

    # A spoofed X-Forwarded-For must not create a fresh bucket.
    response = client.post(
        "/api/v1/auth/login",
        json=payload,
        headers={"X-Forwarded-For": "203.0.113.9"},
    )
    assert response.status_code == 429


def test_429_includes_cors_headers(client, rate_limit_engine, test_user):
    payload = {"email": "user@example.com", "password": "wrongpassword"}

    for _ in range(2):
        client.post("/api/v1/auth/login", json=payload)

    response = client.post(
        "/api/v1/auth/login",
        json=payload,
        headers={"Origin": "http://localhost:5173"},
    )
    assert response.status_code == 429
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_counters_are_per_key(rate_limit_engine):

    from app.core.rate_limit import _hit, _Rule

    rule = _Rule("test", limit=3, window=60)
    key = "user:1"
    results = [_hit(key, rule) for _ in range(3)]
    assert [allowed for allowed, *_ in results] == [True, True, True]
    assert results[-1][2] == 0

    allowed, limit, remaining, _reset = _hit(key, rule)
    assert not allowed
    assert limit == 3
    assert remaining == 0

    # A different window/key is independent.
    allowed2, _, remaining2, _ = _hit("user:2", rule)
    assert allowed2 and remaining2 == 2