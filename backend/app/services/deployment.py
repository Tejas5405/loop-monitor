"""Deployment tracking service with HMAC-signed webhook ingestion."""

import hashlib
import hmac
from datetime import UTC, datetime

from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from app.core.config import settings
from app.models.db import Deployment, WebhookEvent
from app.schemas import DeploymentCreate


class DuplicateDeliveryError(Exception):
    """Raised when a webhook delivery ID has already been processed."""


def verify_deployment_webhook_signature(
    payload: bytes,
    signature: str,
    timestamp: str,
) -> None:
    """Verify an HMAC-SHA256 signed GitHub Actions deployment webhook.

    Raises ValueError on invalid signature, expired timestamp, or replay.
    """
    secret = settings.deployment_webhook_secret.encode()
    if not secret:
        raise ValueError("Deployment webhook secret is not configured")

    # Timestamp validation: reject skew > 5 minutes.
    try:
        ts = int(timestamp)
    except ValueError:
        raise ValueError("Invalid timestamp") from None
    now = int(datetime.now(UTC).timestamp())
    if abs(now - ts) > 300:
        raise ValueError("Timestamp outside tolerance window")

    # HMAC verification over timestamp + payload.
    message = f"{ts}.{payload.decode()}".encode()
    expected = hmac.new(secret, message, hashlib.sha256).hexdigest()
    provided = signature.removeprefix("sha256=")
    if not hmac.compare_digest(expected, provided):
        raise ValueError("Invalid signature")


def record_deployment(session: Session, deployment_in: DeploymentCreate) -> Deployment:
    deployment = Deployment(
        monitor_id=deployment_in.monitor_id,
        application_name=deployment_in.application_name,
        environment=deployment_in.environment,
        version=deployment_in.version,
        commit_sha=deployment_in.commit_sha,
        result=deployment_in.result,
    )
    session.add(deployment)
    session.commit()
    session.refresh(deployment)
    return deployment


def record_deployment_idempotent(
    session: Session,
    deployment_in: DeploymentCreate,
    delivery_id: str,
) -> Deployment:
    """Record a deployment and its webhook delivery atomically.

    The ``delivery_id`` (GitHub's ``X-GitHub-Delivery``) makes replays of the
    same delivery a no-op instead of creating duplicate deployments.
    """
    existing = session.exec(select(WebhookEvent).where(WebhookEvent.delivery_id == delivery_id)).first()
    if existing is not None:
        raise DuplicateDeliveryError

    deployment = Deployment(
        monitor_id=deployment_in.monitor_id,
        application_name=deployment_in.application_name,
        environment=deployment_in.environment,
        version=deployment_in.version,
        commit_sha=deployment_in.commit_sha,
        result=deployment_in.result,
    )
    session.add(deployment)
    session.add(WebhookEvent(delivery_id=delivery_id, event_type="deployment"))
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise DuplicateDeliveryError from exc
    session.refresh(deployment)
    return deployment


def get_deployments(
    session: Session,
    monitor_id: int | None = None,
    offset: int = 0,
    limit: int = 100,
) -> list[Deployment]:
    statement = select(Deployment)
    if monitor_id is not None:
        statement = statement.where(Deployment.monitor_id == monitor_id)
    statement = statement.order_by(Deployment.deployed_at.desc()).offset(offset).limit(limit)
    return session.exec(statement).all()
