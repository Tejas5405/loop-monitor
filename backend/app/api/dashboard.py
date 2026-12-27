"""Dashboard routes."""

from fastapi import APIRouter

from app.api.deps import CurrentUser
from app.core.database import SessionDep
from app.schemas import DashboardResponse
from app.services import dashboard as dashboard_service

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("", response_model=DashboardResponse)
def get_dashboard(current_user: CurrentUser, session: SessionDep):
    return dashboard_service.get_dashboard(session, current_user.id)
