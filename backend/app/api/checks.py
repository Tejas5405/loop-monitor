"""Check results and on-demand check scheduling routes."""

from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Query, status
from sqlmodel import func, select

from app.api.deps import CurrentUser
from app.core.database import SessionDep
from app.models.db import Monitor
from app.schemas import CheckResultList
from app.services import monitor as monitor_service

router = APIRouter(prefix="/checks", tags=["checks"])


@router.post("/{monitor_id}/run", status_code=status.HTTP_202_ACCEPTED)
def run_check(monitor_id: int, current_user: CurrentUser, session: SessionDep):
    """Schedule an immediate check for a monitor.

    The API never performs outbound HTTP itself. It marks the monitor as due
    so the independent background worker claims it and runs a genuine HTTPX
    check asynchronously.
    """
    monitor = session.get(Monitor, monitor_id)
    if not monitor:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Monitor not found")
    if not monitor_service.owns_monitor(monitor, current_user.id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enough permissions")

    monitor.next_check_at = datetime.now(UTC)
    session.add(monitor)
    session.commit()
    session.refresh(monitor)
    return {"status": "scheduled", "monitor_id": monitor.id, "next_check_at": monitor.next_check_at}


@router.get("/{monitor_id}/results", response_model=CheckResultList)
def list_check_results(
    monitor_id: int,
    current_user: CurrentUser,
    session: SessionDep,
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
):
    from app.models.db import CheckResult, Monitor

    monitor = session.get(Monitor, monitor_id)
    if not monitor:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Monitor not found")
    if not monitor_service.owns_monitor(monitor, current_user.id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enough permissions")

    statement = (
        select(CheckResult)
        .where(CheckResult.monitor_id == monitor_id)
        .order_by(CheckResult.checked_at.desc())
        .offset(offset)
        .limit(limit)
    )
    items = session.exec(statement).all()
    total = session.exec(select(func.count(CheckResult.id)).where(CheckResult.monitor_id == monitor_id)).one()
    return CheckResultList(items=items, total=total)
