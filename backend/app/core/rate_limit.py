"""Database-backed fixed-window rate limiting.

Limits are shared across API processes (and the worker, if it ever serves HTTP)
by storing counters in PostgreSQL/SQLite. Each bucket key is either an authenticated
subject (``user:<id>``) or a client IP (``ip:<address>``), so a single abusive
client cannot exhaust another user's quota.

The middleware is pure ASGI so response headers can be added without buffering
the response body.
"""

import asyncio
import ipaddress
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from fastapi.responses import PlainTextResponse
from prometheus_client import Counter
from sqlalchemy import text
from sqlmodel import Session

from app.core.config import settings
from app.core.database import engine
from app.core.security import decode_access_token

_SKIP_PREFIXES = ("/health", "/metrics", "/docs", "/openapi.json", "/redoc")
_SKIP_EXACT = {"/favicon.ico", "/static"}

rate_limited_total = Counter(
    "pulse_rate_limited_total",
    "Requests rejected by rate limiting",
    ["rule"],
)

_WRITE_PREFIXES = (
    "/api/v1/monitors",
    "/api/v1/checks",
    "/api/v1/deployments",
)


@dataclass(frozen=True)
class _Rule:
    name: str
    limit: int
    window: int


def _rule_for(path: str, method: str) -> _Rule:
    if path in ("/api/v1/auth/login", "/api/v1/auth/register"):
        return _Rule("auth", settings.rate_limit_auth, settings.rate_limit_auth_window)
    if path.startswith("/api/v1/webhooks/"):
        return _Rule("webhook", settings.rate_limit_webhook, settings.rate_limit_webhook_window)
    if path.startswith("/api/v1/analytics"):
        return _Rule("analytics", settings.rate_limit_analytics, settings.rate_limit_analytics_window)
    if method in {"POST", "PUT", "PATCH", "DELETE"} and path.startswith(_WRITE_PREFIXES):
        return _Rule("writes", settings.rate_limit_writes, settings.rate_limit_writes_window)
    return _Rule("default", settings.rate_limit_default, settings.rate_limit_default_window)


def _client_ip(scope: dict) -> str:
    client = scope.get("client")
    ip = client[0] if client else "unknown"
    if not settings.trusted_proxy_list:
        return ip
    forwarded = scope.get("headers")
    candidates: list[str] = []
    for raw_key, raw_value in forwarded or []:
        if raw_key.lower() == b"x-forwarded-for":
            candidates = [part.strip() for part in raw_value.decode("latin-1").split(",") if part.strip()]
            break
    if not candidates:
        return ip
    trusted = {ipaddress.ip_network(entry, strict=False) for entry in settings.trusted_proxy_list}
    # Walk right-to-left, skipping trusted proxies; the first untrusted address
    # is the closest to the original client and can be spoofed only if the
    # client already controls the socket (not the case behind a trusted proxy).
    for candidate in reversed(candidates):
        try:
            addr = ipaddress.ip_address(candidate)
        except ValueError:
            continue
        if not any(addr in network for network in trusted):
            return str(addr)
    return candidates[0]


def _subject(scope: dict) -> str:
    headers = dict(scope.get("headers") or [])
    authorization = headers.get(b"authorization", b"").decode("latin-1")
    if authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
        payload = decode_access_token(token)
        if payload and payload.get("sub"):
            return f"user:{payload['sub']}"
    return f"ip:{_client_ip(scope)}"


def _hit(key: str, rule: _Rule) -> tuple[bool, int, int, int]:
    """Increment the counter for ``key`` and return (allowed, limit, remaining, reset)."""
    now = datetime.now(UTC)
    epoch = int(now.timestamp())
    window_start = datetime.fromtimestamp(epoch - (epoch % rule.window), tz=UTC)
    reset = int(window_start.timestamp()) + rule.window

    statement = text(
        """
        INSERT INTO rate_limits (key, window_start, count)
        VALUES (:key, :window_start, 1)
        ON CONFLICT (key, window_start) DO UPDATE SET count = rate_limits.count + 1
        RETURNING count
        """
    )
    with Session(engine) as session:
        row = session.execute(
            statement,
            {"key": key, "window_start": window_start},
        ).first()
        session.commit()
        count = int(row[0]) if row is not None else 1

    allowed = count <= rule.limit
    remaining = max(0, rule.limit - count)
    return allowed, rule.limit, remaining, reset


class RateLimitMiddleware:
    """Pure ASGI middleware enforcing per-subject fixed-window limits."""

    def __init__(self, app: Callable) -> None:
        self.app = app

    async def __call__(self, scope: dict, receive, send) -> None:  # noqa: ANN001, ANN202
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path = scope.get("path", "")
        if path.startswith(_SKIP_PREFIXES) or path in _SKIP_EXACT:
            await self.app(scope, receive, send)
            return

        if not settings.rate_limit_enabled:
            await self.app(scope, receive, send)
            return

        method = scope.get("method", "GET")
        rule = _rule_for(path, method)
        key = _subject(scope)

        try:
            allowed, limit, remaining, reset = await asyncio.to_thread(_hit, key, rule)
        except Exception:  # noqa: BLE001 - availability first; do not block the API
            await self.app(scope, receive, send)
            return

        headers = [
            (b"x-ratelimit-limit", str(limit).encode()),
            (b"x-ratelimit-remaining", str(remaining).encode()),
            (b"x-ratelimit-reset", str(reset).encode()),
        ]

        if not allowed:
            retry_after = max(1, reset - int(time.time()))
            rate_limited_total.labels(rule=rule.name).inc()
            extra = [
                (b"retry-after", str(retry_after).encode()),
                (b"x-ratelimit-limit", str(limit).encode()),
                (b"x-ratelimit-remaining", b"0"),
                (b"x-ratelimit-reset", str(reset).encode()),
            ]

            async def send_429(message: dict) -> None:
                if message["type"] == "http.response.start":
                    message["headers"] = list(message.get("headers", [])) + extra
                await send(message)

            response = PlainTextResponse("Too many requests", status_code=429)
            await response(scope, receive, send_429)
            return

        async def send_with_headers(message: dict) -> None:
            if message["type"] == "http.response.start":
                message["headers"] = list(message.get("headers", [])) + headers
            await send(message)

        await self.app(scope, receive, send_with_headers)


async def cleanup_old_rate_limits(retention_seconds: int = 86_400) -> None:
    """Delete rate-limit windows older than the retention period."""
    cutoff = datetime.now(UTC) - timedelta(seconds=retention_seconds)
    statement = text("DELETE FROM rate_limits WHERE window_start < :cutoff")
    with Session(engine) as session:
        session.execute(statement, {"cutoff": cutoff})
        session.commit()


async def rate_limit_cleanup_loop() -> None:
    while True:
        try:
            await asyncio.sleep(600)
            await cleanup_old_rate_limits()
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001
            continue