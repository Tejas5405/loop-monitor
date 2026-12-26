"""Uptime and response-time analytics computed from persisted check results."""

from datetime import UTC, datetime, timedelta

from sqlmodel import Session, func, select

from app.models.db import CheckResult
from app.schemas import LatencyPoint, UptimeStats


def compute_uptime_stats(
    session: Session,
    monitor_id: int,
    period_hours: int = 24,
) -> UptimeStats:
    """Calculate uptime statistics from actual persisted check results.

    Uptime formula: successful_checks / total_checks * 100.
    Missing checks are not counted as successful.
    """
    since = datetime.now(UTC) - timedelta(hours=period_hours)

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
            CheckResult.success == 1,
        )
    ).one()
    failed = total - successful

    uptime_percentage = (successful / total * 100) if total else 0.0

    avg_latency = session.exec(
        select(func.avg(CheckResult.latency_ms)).where(
            CheckResult.monitor_id == monitor_id,
            CheckResult.checked_at >= since,
            CheckResult.latency_ms.is_not(None),
        )
    ).one()
    min_latency = session.exec(
        select(func.min(CheckResult.latency_ms)).where(
            CheckResult.monitor_id == monitor_id,
            CheckResult.checked_at >= since,
            CheckResult.latency_ms.is_not(None),
        )
    ).one()
    max_latency = session.exec(
        select(func.max(CheckResult.latency_ms)).where(
            CheckResult.monitor_id == monitor_id,
            CheckResult.checked_at >= since,
            CheckResult.latency_ms.is_not(None),
        )
    ).one()

    return UptimeStats(
        monitor_id=monitor_id,
        period_hours=period_hours,
        total_checks=total,
        successful_checks=successful,
        failed_checks=failed,
        uptime_percentage=round(uptime_percentage, 2),
        avg_latency_ms=round(avg_latency, 2) if avg_latency else None,
        min_latency_ms=round(min_latency, 2) if min_latency else None,
        max_latency_ms=round(max_latency, 2) if max_latency else None,
    )


def get_latency_history(
    session: Session,
    monitor_id: int,
    period_hours: int = 24,
) -> list[LatencyPoint]:
    since = datetime.now(UTC) - timedelta(hours=period_hours)
    statement = (
        select(CheckResult.checked_at, CheckResult.latency_ms, CheckResult.success)
        .where(CheckResult.monitor_id == monitor_id, CheckResult.checked_at >= since)
        .order_by(CheckResult.checked_at.asc())
    )
    rows = session.exec(statement).all()
    return [LatencyPoint(checked_at=r[0], latency_ms=r[1], success=r[2]) for r in rows]
