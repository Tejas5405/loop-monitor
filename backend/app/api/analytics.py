"""Analytics routes (uptime, latency history)."""

from fastapi import APIRouter, HTTPException, Query, status

from app.api.deps import CurrentUser
from app.core.database import SessionDep
from app.models.db import Monitor
from app.schemas import AnalyticsRead
from app.services import analytics as analytics_service
from app.services import monitor as monitor_service

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/{monitor_id}/uptime", response_model=AnalyticsRead)
def get_uptime(
    monitor_id: int,
    current_user: CurrentUser,
    session: SessionDep,
    period_hours: int = Query(24, ge=1, le=720),
):
    monitor = session.get(Monitor, monitor_id)
    if not monitor:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Monitor not found")
    if not monitor_service.owns_monitor(monitor, current_user.id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enough permissions")

    stats = analytics_service.compute_uptime_stats(session, monitor_id, period_hours)
    history = analytics_service.get_latency_history(session, monitor_id, period_hours)
    return AnalyticsRead(uptime=stats, latency_history=history)
