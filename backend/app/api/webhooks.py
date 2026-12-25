"""GitHub Actions deployment webhook with HMAC verification and replay protection."""

import hashlib
import logging

from fastapi import APIRouter, HTTPException, Request, status

from app.core.config import settings
from app.core.database import SessionDep
from app.services import deployment as deployment_service

router = APIRouter(prefix="/webhooks", tags=["webhooks"])

logger = logging.getLogger("pulse.webhooks")


@router.post("/deployment")
async def deployment_webhook(request: Request, session: SessionDep):
    signature = request.headers.get("x-hub-signature-256", "")
    # GitHub sends X-Hub-Timestamp; fall back to the delivery ID for legacy
    # producers that signed with it.
    timestamp = request.headers.get("x-github-timestamp") or request.headers.get("x-github-delivery", "")
    delivery_id = request.headers.get("x-github-delivery")

    body = await request.body()
    if len(body) > settings.webhook_max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Payload exceeds {settings.webhook_max_bytes} bytes",
        )

    try:
        deployment_service.verify_deployment_webhook_signature(body, signature, timestamp)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    # GitHub always sends X-GitHub-Delivery. If a caller omits it, fall back to
    # the body hash so exact replays are still rejected (signed bodies only).
    if delivery_id is None:
        delivery_id = hashlib.sha256(body).hexdigest()
        logger.warning("Webhook without X-GitHub-Delivery; using body hash as delivery id")
    try:
        payload = await request.json()
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid JSON payload") from None

    deployment_in = {
        "application_name": payload.get("application_name", "pulse"),
        "environment": payload.get("environment", "production"),
        "version": payload.get("version", "unknown"),
        "commit_sha": payload.get("commit_sha", "unknown"),
        "result": payload.get("result", "pending"),
        "monitor_id": payload.get("monitor_id"),
    }
    from app.schemas import DeploymentCreate

    try:
        deployment = deployment_service.record_deployment_idempotent(
            session,
            DeploymentCreate(**deployment_in),
            delivery_id,
        )
    except deployment_service.DuplicateDeliveryError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Duplicate webhook delivery") from None
    return {"status": "recorded", "id": deployment.id}
