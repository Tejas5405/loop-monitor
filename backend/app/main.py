"""Main FastAPI application."""

import asyncio
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Response
from fastapi import status as http_status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.api import (
    account,
    analytics,
    auth,
    checks,
    dashboard,
    deployments,
    incidents,
    monitors,
    notifications,
    status,
    webhooks,
)
from app.core.config import settings
from app.core.database import engine
from app.core.metrics import CONTENT_TYPE, metrics_page
from app.core.rate_limit import RateLimitMiddleware, rate_limit_cleanup_loop


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Schema changes are applied by Alembic (see docker-compose migrate service
    # or `alembic upgrade head`), never by application startup.
    cleanup_task = asyncio.create_task(rate_limit_cleanup_loop())
    try:
        yield
    finally:
        cleanup_task.cancel()
        with suppress(asyncio.CancelledError):
            await cleanup_task


app = FastAPI(
    title="Pulse — Uptime & Deployment Monitoring Platform",
    version=settings.app_version,
    lifespan=lifespan,
)

# Rate limiting is applied inside CORS so 429 responses still carry CORS headers.
app.add_middleware(RateLimitMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials="*" not in settings.cors_origin_list,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

from starlette.middleware.trustedhost import TrustedHostMiddleware as _TrustedHostMiddleware


class TrustedHostMiddleware(_TrustedHostMiddleware):
    async def __call__(self, scope, receive, send):
        if scope.get("type") == "http" and scope.get("path") in {"/health", "/ready"}:
            await self.app(scope, receive, send)
            return
        await super().__call__(scope, receive, send)


if settings.trusted_host_list:
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.trusted_host_list)

app.include_router(auth.router, prefix="/api/v1/auth")
app.include_router(account.router, prefix="/api/v1")
app.include_router(monitors.router, prefix="/api/v1")
app.include_router(status.router, prefix="/api/v1")
app.include_router(notifications.router, prefix="/api/v1")
app.include_router(checks.router, prefix="/api/v1")
app.include_router(dashboard.router, prefix="/api/v1")
app.include_router(incidents.router, prefix="/api/v1")
app.include_router(analytics.router, prefix="/api/v1")
app.include_router(deployments.router, prefix="/api/v1")
app.include_router(webhooks.router, prefix="/api/v1")


@app.get("/health")
def health():
    """Liveness: confirms the application process is alive."""
    return {"status": "ok", "service": "pulse-backend"}


@app.get("/ready")
def ready():
    """Readiness: confirms the application can reach PostgreSQL."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {"status": "ready", "service": "pulse-backend"}
    except Exception:
        return JSONResponse(
            status_code=http_status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"status": "not_ready", "service": "pulse-backend"},
        )


@app.get("/metrics")
def metrics():
    return Response(content=metrics_page(), media_type=CONTENT_TYPE)
