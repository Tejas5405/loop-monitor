"""Dashboard aggregation from persisted monitoring data."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import func
from sqlmodel import Session, select

from app.core.config import settings
from app.models.db import CheckResult, Deployment, Incident, Monitor, WorkerHeartbeat
from app.schemas import (
    DashboardDeploymentSummary,
    DashboardIncidentSummary,
    DashboardMonitorSummary,
    DashboardResponse,
    DashboardStats,
    LatencyPoint,
)


def get_dashboard(session: Session, user_id: int) -> DashboardResponse:
    monitors = session.exec(select(Monitor).where(Monitor.user_id == user_id)).all()
    monitor_ids = [monitor.id for monitor in monitors]

    counts = {"up": 0, "degraded": 0, "down": 0, "pending": 0}
    for monitor in monitors:
        status = monitor.current_status
        if status in counts:
            counts[status] += 1
        else:
            counts["pending"] += 1

    def aggregate(hours: int) -> dict[str, object]:
        since = datetime.now(UTC) - timedelta(hours=hours)
        if not monitor_ids:
            return {"uptime": 0.0, "total": 0, "successful": 0, "failed": 0, "avg": None, "min": None, "max": None}
        total = session.exec(
            select(func.count(CheckResult.id)).where(
                CheckResult.monitor_id.in_(monitor_ids),
                CheckResult.checked_at >= since,
            )
        ).one()
        successful = session.exec(
            select(func.count(CheckResult.id)).where(
                CheckResult.monitor_id.in_(monitor_ids),
                CheckResult.checked_at >= since,
                CheckResult.success == 1,
            )
        ).one()
        failed = total - successful
        avg_latency = session.exec(
            select(func.avg(CheckResult.latency_ms)).where(
                CheckResult.monitor_id.in_(monitor_ids),
                CheckResult.checked_at >= since,
                CheckResult.latency_ms.is_not(None),
            )
        ).one()
        min_latency = session.exec(
            select(func.min(CheckResult.latency_ms)).where(
                CheckResult.monitor_id.in_(monitor_ids),
                CheckResult.checked_at >= since,
                CheckResult.latency_ms.is_not(None),
            )
        ).one()
        max_latency = session.exec(
            select(func.max(CheckResult.latency_ms)).where(
                CheckResult.monitor_id.in_(monitor_ids),
                CheckResult.checked_at >= since,
                CheckResult.latency_ms.is_not(None),
            )
        ).one()
        uptime = (successful / total * 100) if total else 0.0
        return {
            "uptime": round(uptime, 2),
            "total": total,
            "successful": successful,
            "failed": failed,
            "avg": round(avg_latency, 2) if avg_latency is not None else None,
            "min": round(min_latency, 2) if min_latency is not None else None,
            "max": round(max_latency, 2) if max_latency is not None else None,
        }

    stats_24 = aggregate(24)
    stats_7 = aggregate(24 * 7)
    stats_30 = aggregate(24 * 30)
    uptime_24 = stats_24["uptime"]

    latency_rows = session.exec(
        select(CheckResult.checked_at, CheckResult.latency_ms, CheckResult.success)
        .where(
            CheckResult.monitor_id.in_(monitor_ids),
            CheckResult.checked_at >= datetime.now(UTC) - timedelta(hours=24),
        )
        .order_by(CheckResult.checked_at.asc())
    ).all() if monitor_ids else []
    latency_history = [LatencyPoint(checked_at=row[0], latency_ms=row[1], success=bool(row[2])) for row in latency_rows]

    recent_incidents = session.exec(
        select(Incident)
        .join(Monitor, Incident.monitor_id == Monitor.id)
        .where(Monitor.user_id == user_id)
        .order_by(Incident.created_at.desc())
        .limit(10)
    ).all()
    recent_deployments = session.exec(
        select(Deployment)
        .where(Deployment.monitor_id.in_(monitor_ids) if monitor_ids else False)
        .order_by(Deployment.created_at.desc())
        .limit(10)
    ).all() if monitor_ids else []

    heartbeats = session.exec(select(WorkerHeartbeat)).all()
    worker = {
        "running": len(heartbeats) > 0,
        "workers": len(heartbeats),
        "monitor_quota": settings.max_monitors_per_user,
        "last_seen_at": max((heartbeat.last_seen_at for heartbeat in heartbeats), default=None),
    }

    return DashboardResponse(
        monitors=DashboardMonitorSummary(
            total=len(monitors),
            up=counts["up"],
            degraded=counts["degraded"],
            down=counts["down"],
            pending=counts["pending"],
        ),
        stats=DashboardStats(
            uptime_24h=uptime_24,
            uptime_7d=stats_7["uptime"],
            uptime_30d=stats_30["uptime"],
            avg_latency_ms=stats_24["avg"],
            min_latency_ms=stats_24["min"],
            max_latency_ms=stats_24["max"],
            p95_latency_ms=None,
            total_checks_24h=stats_24["total"],
            successful_checks_24h=stats_24["successful"],
            failed_checks_24h=stats_24["failed"],
        ),
        latency_history=latency_history,
        availability_buckets=[],
        recent_incidents=[
            DashboardIncidentSummary(
                id=incident.id,
                monitor_id=incident.monitor_id,
                title=incident.title,
                state=incident.state,
                started_at=incident.started_at,
                resolved_at=incident.resolved_at,
            )
            for incident in recent_incidents
        ],
        recent_deployments=[
            DashboardDeploymentSummary(
                id=deployment.id,
                application_name=deployment.application_name,
                environment=deployment.environment,
                version=deployment.version,
                result=deployment.result,
                deployed_at=deployment.deployed_at,
            )
            for deployment in recent_deployments
        ],
        worker=worker,
        smtp_configured=bool(settings.smtp_host and settings.smtp_user and settings.smtp_password),
    )
