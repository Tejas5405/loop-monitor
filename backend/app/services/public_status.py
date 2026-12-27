"""Public status page aggregation from persisted monitoring data."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import func
from sqlmodel import Session, select

from app.models.db import CheckResult, Incident, Monitor, User
from app.schemas import (
    AvailabilityBucket,
    PublicStatusIncidentDetail,
    PublicStatusPage,
    PublicStatusService,
)


def _uptime(session: Session, monitor_id: int, hours: int) -> tuple[float | None, float | None]:
    since = datetime.now(UTC) - timedelta(hours=hours)
    total = session.exec(
        select(func.count(CheckResult.id)).where(
            CheckResult.monitor_id == monitor_id,
            CheckResult.checked_at >= since,
        )
    ).one()
    successful = session.exec(
        select(func.count(CheckResult.id)).where(
            CheckResult.monitor_id == monitor_id,
            CheckResult.checked_at >= since,
            CheckResult.success == 1,  # noqa: E712
        )
    ).one()
    avg_latency = session.exec(
        select(func.avg(CheckResult.latency_ms)).where(
            CheckResult.monitor_id == monitor_id,
            CheckResult.checked_at >= since,
            CheckResult.latency_ms.is_not(None),
        )
    ).one()
    uptime = round(successful / total * 100, 2) if total else None
    average = round(avg_latency, 2) if avg_latency is not None else None
    return uptime, average


def _availability_buckets(session: Session, monitor_id: int) -> list[AvailabilityBucket]:
    now = datetime.now(UTC)
    rows = session.exec(
        select(CheckResult.checked_at, CheckResult.success)
        .where(
            CheckResult.monitor_id == monitor_id,
            CheckResult.checked_at >= now - timedelta(hours=24),
        )
        .order_by(CheckResult.checked_at.asc())
    ).all()
    buckets: list[AvailabilityBucket] = []
    for index in range(12):
        start = now - timedelta(hours=24 - (index + 1) * 2)
        end = now - timedelta(hours=24 - index * 2)
        bucket_rows = [
            row
            for row in rows
            if start
            <= (row[0].replace(tzinfo=UTC) if row[0].tzinfo is None else row[0])
            < end
        ]
        total = len(bucket_rows)
        successful = sum(1 for row in bucket_rows if row[1])
        buckets.append(
            AvailabilityBucket(
                period=f"{start:%H:%M}-{end:%H:%M}",
                checks=total,
                successful=successful,
                uptime_percentage=round(successful / total * 100, 2) if total else 0.0,
            )
        )
    return buckets


def get_public_status(session: Session, slug: str) -> PublicStatusPage | None:
    user = session.exec(select(User).where(User.status_page_slug == slug)).first()
    if not user or not user.status_page_enabled:
        return None

    monitors = session.exec(
        select(Monitor).where(Monitor.user_id == user.id, Monitor.is_public.is_(True))  # noqa: E712
    ).all()
    if not monitors:
        return None

    services: list[PublicStatusService] = []
    for monitor in monitors:
        uptime_24, avg_24 = _uptime(session, monitor.id, 24)
        uptime_7, _ = _uptime(session, monitor.id, 24 * 7)
        uptime_30, _ = _uptime(session, monitor.id, 24 * 30)
        status = monitor.current_status
        if status == "paused":
            status = "pending"
        services.append(
            PublicStatusService(
                id=monitor.id,
                name=monitor.name,
                service_type=monitor.monitor_type,
                status=status,
                last_checked_at=monitor.last_checked_at,
                avg_latency_24h_ms=avg_24,
                uptime_24h_pct=uptime_24,
                uptime_7d_pct=uptime_7,
                uptime_30d_pct=uptime_30,
                availability_buckets=_availability_buckets(session, monitor.id),
            )
        )

    monitor_ids = [monitor.id for monitor in monitors]
    incidents = session.exec(
        select(Incident).where(Incident.monitor_id.in_(monitor_ids)).order_by(Incident.created_at.desc())
    ).all()
    incident_details = [
        PublicStatusIncidentDetail(
            id=incident.id,
            monitor_id=incident.monitor_id,
            title=incident.title,
            state=incident.state,
            started_at=incident.started_at,
            resolved_at=incident.resolved_at,
            resolution_duration_seconds=incident.resolution_duration_seconds,
        )
        for incident in incidents
    ]

    statuses = [service.status for service in services]
    if any(status == "down" for status in statuses):
        overall_status = "major_outage"
    elif any(status in {"degraded", "unknown"} for status in statuses):
        overall_status = "degraded"
    elif statuses and all(status == "pending" for status in statuses):
        overall_status = "pending"
    else:
        overall_status = "operational"

    return PublicStatusPage(
        slug=user.status_page_slug,
        title=user.status_page_title or user.full_name or user.email.split("@")[0],
        overall_status=overall_status,
        updated_at=max(
            (service.last_checked_at for service in services if service.last_checked_at),
            default=datetime.now(UTC),
        ),
        services=services,
        active_incidents=[item for item in incident_details if item.state != "resolved"],
        incident_history=[item for item in incident_details if item.state == "resolved"],
    )
