"""Public status page routes."""

from fastapi import APIRouter, HTTPException, status
from sqlmodel import select

from app.core.database import SessionDep
from app.models.db import Monitor, User
from app.schemas import (
    PublicStatusDirectory,
    PublicStatusDirectoryEntry,
    PublicStatusPage,
)
from app.services.public_status import get_public_status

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
    page = get_public_status(session, slug)
    if page is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Status page not found")
    return page
