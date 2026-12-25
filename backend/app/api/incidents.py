"""Incident routes."""

from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Query, status
from sqlmodel import func, select

from app.api.deps import CurrentUser
from app.core.database import SessionDep
from app.models.db import Incident, IncidentState, Monitor
from app.schemas import IncidentActionUpdate, IncidentList, IncidentRead, IncidentStateUpdate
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


@router.patch("/{incident_id}", response_model=IncidentRead)
def update_incident(
    incident_id: int,
    incident_in: IncidentActionUpdate,
    current_user: CurrentUser,
    session: SessionDep,
):
    incident = session.get(Incident, incident_id)
    if not incident:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found")
    monitor = session.get(Monitor, incident.monitor_id)
    if not monitor or not monitor_service.owns_monitor(monitor, current_user.id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enough permissions")


    action = (incident_in.action or "").lower()
    if action == "acknowledge":
        if incident.state != IncidentState.open:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Only open incidents can be acknowledged")
        incident.state = IncidentState.resolving
        incident.acknowledged_at = datetime.now(UTC)
    elif action == "resolve":
        if incident.state == IncidentState.resolved:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Incident is already resolved")
        incident.state = IncidentState.resolved
        incident.resolved_at = datetime.now(UTC)
        if incident.started_at:
            started_at = incident.started_at
            if started_at.tzinfo is None:
                started_at = started_at.replace(tzinfo=UTC)
            incident.resolution_duration_seconds = (datetime.now(UTC) - started_at).total_seconds()
        if incident_in.note is not None:
            incident.resolution_note = incident_in.note
    elif incident_in.state is not None:
        if incident.state == IncidentState.resolved and incident_in.state != IncidentState.resolved:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Resolved incidents cannot be reopened")
        incident.state = incident_in.state
        if incident_in.state == IncidentState.resolved and incident.resolved_at is None:
            incident.resolved_at = datetime.now(UTC)
    else:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="An action or state is required")

    session.add(incident)
    session.commit()
    session.refresh(incident)
    return incident
