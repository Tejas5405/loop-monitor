"""Monitor CRUD routes."""

from fastapi import APIRouter, HTTPException, Query, status

from app.api.deps import CurrentUser
from app.core.database import SessionDep
from app.schemas import MonitorCreate, MonitorList, MonitorRead, MonitorUpdate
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
