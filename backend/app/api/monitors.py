"""Monitor CRUD routes."""

from fastapi import APIRouter, HTTPException, Query, status
from sqlmodel import func, select

from app.api.deps import CurrentUser
from app.core.config import settings
from app.core.database import SessionDep
from app.core.ssrf import SSRFError, validate_url_for_monitoring
from app.models.db import Monitor
from app.schemas import (
    MonitorCreate,
    MonitorList,
    MonitorRead,
    MonitorUpdate,
    MonitorValidationRequest,
    MonitorValidationResponse,
    StarterMonitorResponse,
)
from app.services import monitor as monitor_service

router = APIRouter(prefix="/monitors", tags=["monitors"])


@router.post("", response_model=MonitorRead, status_code=status.HTTP_201_CREATED)
def create_monitor(monitor_in: MonitorCreate, current_user: CurrentUser, session: SessionDep):
    try:
        monitor = monitor_service.create_monitor(session, current_user.id, monitor_in)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return monitor_service.monitor_to_read(monitor)


@router.get("", response_model=MonitorList)
def list_monitors(
    current_user: CurrentUser,
    session: SessionDep,
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
):
    items = monitor_service.get_monitors_by_user(session, current_user.id, offset, limit)
    total = monitor_service.count_monitors_by_user(session, current_user.id)
    return MonitorList(items=items, total=total)


@router.get("/{monitor_id}", response_model=MonitorRead)
def get_monitor(monitor_id: int, current_user: CurrentUser, session: SessionDep):
    monitor = monitor_service.get_monitor(session, monitor_id)
    if not monitor:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Monitor not found")
    if not monitor_service.owns_monitor(monitor, current_user.id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enough permissions")
    return monitor_service.monitor_to_read(monitor)


@router.patch("/{monitor_id}", response_model=MonitorRead)
def update_monitor(
    monitor_id: int,
    monitor_in: MonitorUpdate,
    current_user: CurrentUser,
    session: SessionDep,
):
    monitor = monitor_service.get_monitor(session, monitor_id)
    if not monitor:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Monitor not found")
    if not monitor_service.owns_monitor(monitor, current_user.id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enough permissions")
    try:
        updated = monitor_service.update_monitor(session, monitor, monitor_in)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return monitor_service.monitor_to_read(updated)


@router.delete("/{monitor_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_monitor(monitor_id: int, current_user: CurrentUser, session: SessionDep):
    monitor = monitor_service.get_monitor(session, monitor_id)
    if not monitor:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Monitor not found")
    if not monitor_service.owns_monitor(monitor, current_user.id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enough permissions")
    monitor_service.delete_monitor(session, monitor)
    return None


@router.post("/validate-url", response_model=MonitorValidationResponse, tags=["monitors"])
def validate_monitor_url(payload: MonitorValidationRequest, current_user: CurrentUser):
    try:
        normalized = validate_url_for_monitoring(str(payload.url))
    except SSRFError as exc:
        return MonitorValidationResponse(valid=False, reason=str(exc))
    return MonitorValidationResponse(valid=True, normalized_url=normalized)


@router.post("/starter", response_model=StarterMonitorResponse, status_code=status.HTTP_201_CREATED)
def create_starter_monitors(current_user: CurrentUser, session: SessionDep):
    existing_count = session.exec(select(func.count(Monitor.id)).where(Monitor.user_id == current_user.id)).one()
    quota = settings.max_monitors_per_user
    if existing_count >= quota:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Monitor quota reached")
    targets = [
        ("Example Website", "https://example.com", "website"),
        ("Example API", "https://example.com", "api"),
    ]
    created_ids: list[int] = []
    for name, url, monitor_type in targets:
        if existing_count + len(created_ids) >= quota:
            break
        try:
            validate_url_for_monitoring(url)
        except SSRFError:
            continue
        monitor = monitor_service.create_monitor(
            session,
            current_user.id,
            MonitorCreate(
                name=name,
                url=url,
                monitor_type=monitor_type,
                interval_seconds=300,
                http_method="GET",
                timeout_seconds=10,
                expected_status_code=200,
            ),
        )
        created_ids.append(monitor.id)
    return StarterMonitorResponse(created=len(created_ids), monitor_ids=created_ids)
