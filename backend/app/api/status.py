"""Public status page routes."""

from fastapi import APIRouter, HTTPException, status
from sqlmodel import select

from app.core.database import SessionDep
from app.models.db import Incident, Monitor, User
from app.schemas import (
    PublicStatusDirectory,
    PublicStatusDirectoryEntry,
    PublicStatusIncident,
    PublicStatusPage,
)

router = APIRouter(prefix="/status", tags=["status"])


@router.get("", response_model=PublicStatusDirectory)
def status_directory(session: SessionDep, offset: int = 0, limit: int = 50):
    users = session.exec(
        select(User).where(User.status_page_enabled.is_(True), User.status_page_slug.is_not(None))  # noqa: E712
    ).all()
    items = []
    for user in users:
        public_monitors = session.exec(
            select(Monitor).where(Monitor.user_id == user.id, Monitor.is_public.is_(True))  # noqa: E712
        ).all()
        if not public_monitors:
            continue
        items.append(
            PublicStatusDirectoryEntry(
                slug=user.status_page_slug,
                title=user.status_page_title or user.full_name or user.email.split("@")[0],
                owner_name=user.full_name,
                monitor_count=len(public_monitors),
            )
        )
    return PublicStatusDirectory(items=items[offset : offset + limit], total=len(items))


@router.get("/{slug}", response_model=PublicStatusPage)
def public_status_by_slug(slug: str, session: SessionDep):
    user = session.exec(select(User).where(User.status_page_slug == slug)).first()
    if not user or not user.status_page_enabled:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Status page not found")

    monitors = session.exec(
        select(Monitor).where(Monitor.user_id == user.id, Monitor.is_public.is_(True))  # noqa: E712
    ).all()
    if not monitors:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Status page not found")

    monitor_ids = [monitor.id for monitor in monitors]
    incidents = session.exec(
        select(Incident)
        .where(Incident.monitor_id.in_(monitor_ids))
        .order_by(Incident.created_at.desc())
        .limit(20)
    ).all()

    overall = "operational"
    if any(monitor.current_status == "down" for monitor in monitors):
        overall = "major_outage"
    elif any(monitor.current_status in {"degraded", "unknown"} for monitor in monitors):
        overall = "degraded"
    elif all(monitor.current_status == "pending" for monitor in monitors):
        overall = "pending"

    return PublicStatusPage(
        slug=user.status_page_slug,
        title=user.status_page_title or user.full_name or user.email.split("@")[0],
        monitor_id=monitors[0].id,
        name=user.status_page_title or user.full_name or "Status",
        status=overall,
        last_checked_at=max((monitor.last_checked_at for monitor in monitors if monitor.last_checked_at), default=None),
        incidents=[
            PublicStatusIncident(
                id=incident.id,
                title=incident.title,
                state=incident.state,
                started_at=incident.started_at,
                resolved_at=incident.resolved_at,
            )
            for incident in incidents
        ],
    )
