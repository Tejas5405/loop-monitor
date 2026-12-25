"""Incident routes."""

from fastapi import APIRouter, HTTPException, Query, status
from sqlmodel import func, select

from app.api.deps import CurrentUser
from app.core.database import SessionDep
from app.models.db import Incident, Monitor
from app.schemas import IncidentList, IncidentRead, IncidentStateUpdate
from app.services import monitor as monitor_service

router = APIRouter(prefix="/incidents", tags=["incidents"])


@router.get("", response_model=IncidentList)
def list_incidents(
    current_user: CurrentUser,
    session: SessionDep,
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
):
    statement = (
        select(Incident)
        .join(Monitor, Incident.monitor_id == Monitor.id)
        .where(Monitor.user_id == current_user.id)
        .order_by(Incident.created_at.desc())
        .offset(offset)
        .limit(limit)
    )
    items = session.exec(statement).all()
    total = session.exec(
        select(func.count(Incident.id))
        .join(Monitor, Incident.monitor_id == Monitor.id)
        .where(Monitor.user_id == current_user.id)
    ).one()
    return IncidentList(items=items, total=total)


@router.get("/{incident_id}", response_model=IncidentRead)
def get_incident(incident_id: int, current_user: CurrentUser, session: SessionDep):
    incident = session.get(Incident, incident_id)
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found")
    monitor = session.get(Monitor, incident.monitor_id)
    if not monitor or not monitor_service.owns_monitor(monitor, current_user.id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enough permissions")
    return incident


@router.patch("/{incident_id}/state", response_model=IncidentRead)
def update_incident_state(
    incident_id: int,
    state_in: IncidentStateUpdate,
    current_user: CurrentUser,
    session: SessionDep,
):
    incident = session.get(Incident, incident_id)
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found")
    monitor = session.get(Monitor, incident.monitor_id)
    if not monitor or not monitor_service.owns_monitor(monitor, current_user.id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enough permissions")
    incident.state = state_in.state
    session.add(incident)
    session.commit()
    session.refresh(incident)
    return incident
