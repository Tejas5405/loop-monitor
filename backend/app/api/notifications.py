"""Notification routes."""

from fastapi import APIRouter, HTTPException, Query, status
from sqlmodel import select

from app.api.deps import CurrentUser
from app.core.config import settings
from app.core.database import SessionDep
from app.models.db import Incident, Monitor, Notification
from app.schemas import NotificationList, NotificationRetryResponse, NotificationTestResponse
from app.services import monitor as monitor_service
from app.services import notification as notification_service

router = APIRouter(prefix="/notifications", tags=["notifications"])


def _owned_notifications(session, user_id: int):
    statement = (
        select(Notification)
        .join(Monitor, Notification.monitor_id == Monitor.id)
        .where(Monitor.user_id == user_id)
        .order_by(Notification.created_at.desc())
    )
    return statement


@router.get("", response_model=NotificationList)
def list_notifications(
    current_user: CurrentUser,
    session: SessionDep,
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
):
    statement = _owned_notifications(session, current_user.id).offset(offset).limit(limit)
    items = session.exec(statement).all()
    total = session.exec(
        select(Notification.id)
        .join(Monitor, Notification.monitor_id == Monitor.id)
        .where(Monitor.user_id == current_user.id)
    ).all()
    smtp_configured = bool(settings.smtp_host and settings.smtp_user and settings.smtp_password)
    return NotificationList(items=items, total=len(total), smtp_configured=smtp_configured)


@router.post("/test", response_model=NotificationTestResponse, status_code=status.HTTP_201_CREATED)
def test_notification(current_user: CurrentUser, session: SessionDep):
    monitor = session.exec(select(Monitor).where(Monitor.user_id == current_user.id).limit(1)).first()
    if monitor is None:
        raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Create a monitor before sending a test notification",
    )
    recipient = current_user.email
    notification = notification_service.send_email(
        session,
        monitor=monitor,
        incident=None,
        recipient=recipient,
        subject=f"Loop test alert for {monitor.name}",
        body=f"This is a test alert for monitor {monitor.name} ({monitor.url}).",
    )
    return NotificationTestResponse(notification=notification, delivery_status=notification.status)


@router.post("/{notification_id}/retry", response_model=NotificationRetryResponse)
def retry_notification(notification_id: int, current_user: CurrentUser, session: SessionDep):
    notification = session.get(Notification, notification_id)
    if not notification:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    monitor = session.get(Monitor, notification.monitor_id)
    if not monitor or not monitor_service.owns_monitor(monitor, current_user.id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not enough permissions")
    if notification.attempts >= settings.notification_max_attempts and notification.status == "failed":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Maximum retry attempts reached")
    incident = session.get(Incident, notification.incident_id) if notification.incident_id else None
    retried = notification_service._attempt_send(
        session,
        notification,
        monitor=monitor,
        incident=incident,
        recipient=notification.recipient,
        subject=notification.subject,
        body=f"Manual retry for {monitor.name} ({monitor.url}).",
    )
    return NotificationRetryResponse(notification=retried)
