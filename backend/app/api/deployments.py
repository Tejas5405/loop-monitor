"""Deployment tracking routes + public status page routes."""

from fastapi import APIRouter, HTTPException, Query, status
from sqlmodel import func, select

from app.api.deps import CurrentUser
from app.core.database import SessionDep
from app.models.db import Deployment, Incident, Monitor
from app.schemas import (
    DeploymentCreate,
    DeploymentList,
    DeploymentRead,
    IncidentState,
    PublicStatus,
    PublicStatusIncident,
)
from app.services import deployment as deployment_service
from app.services import monitor as monitor_service

router = APIRouter(prefix="/deployments", tags=["deployments"])


@router.post("", response_model=DeploymentRead, status_code=status.HTTP_201_CREATED)
def create_deployment(
    deployment_in: DeploymentCreate,
    current_user: CurrentUser,
    session: SessionDep,
):
    if deployment_in.monitor_id is not None:
        monitor = session.get(Monitor, deployment_in.monitor_id)
        if not monitor or not monitor_service.owns_monitor(monitor, current_user.id):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enough permissions")
    return deployment_service.record_deployment(session, deployment_in)


@router.get("", response_model=DeploymentList)
def list_deployments(
    current_user: CurrentUser,
    session: SessionDep,
    monitor_id: int | None = Query(None),
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=200),
):
    if monitor_id is not None:
        monitor = session.get(Monitor, monitor_id)
        if not monitor or not monitor_service.owns_monitor(monitor, current_user.id):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enough permissions")
    items = deployment_service.get_deployments(session, monitor_id, offset, limit)
    total_stmt = select(func.count(Deployment.id))
    if monitor_id is not None:
        total_stmt = total_stmt.where(Deployment.monitor_id == monitor_id)
    total = session.exec(total_stmt).one()
    return DeploymentList(items=items, total=total)


# Public status endpoint (no authentication). Returns structured data only:
# monitor names and incident states, never internal URLs, resolved addresses,
# credentials, or monitor descriptions.
@router.get("/status/{monitor_id}", response_model=PublicStatus, tags=["status"])
def public_status(monitor_id: int, session: SessionDep):
    monitor = session.get(Monitor, monitor_id)
    if not monitor:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Monitor not found")
    incidents = session.exec(
        select(Incident)
        .where(Incident.monitor_id == monitor_id)
        .order_by(Incident.created_at.desc())
        .limit(10)
    ).all()
    return PublicStatus(
        monitor_id=monitor.id,
        name=monitor.name,
        status=monitor.current_status,
        last_checked_at=monitor.last_checked_at,
        incidents=[
            PublicStatusIncident(
                id=incident.id,
                title=incident.title,
                state=IncidentState(incident.state),
                started_at=incident.started_at,
                resolved_at=incident.resolved_at,
            )
            for incident in incidents
        ],
    )
