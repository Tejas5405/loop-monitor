"""Deployment webhook idempotency / replay protection tests."""

import hashlib
import hmac
import json
import time

from app.core.config import settings


def _sign(secret: str, body: bytes, timestamp: str) -> str:
    mac = hmac.new(secret.encode(), f"{timestamp}.{body.decode()}".encode(), hashlib.sha256).hexdigest()
    return f"sha256={mac}"


def _post(client, payload: dict, delivery_id: str, secret: str):
    body = json.dumps(payload).encode()
    timestamp = str(int(time.time()))
    return client.post(
        "/api/v1/webhooks/deployment",
        content=body,
        headers={
            "Content-Type": "application/json",
            "x-hub-signature-256": _sign(secret, body, timestamp),
            "x-github-timestamp": timestamp,
            "x-github-delivery": delivery_id,
        },
    )


def test_webhook_replay_returns_conflict(client, monkeypatch):
    secret = "test-webhook-secret"
    monkeypatch.setattr(settings, "deployment_webhook_secret", secret)
    payload = {
        "application_name": "pulse",
        "environment": "production",
        "version": "1.2.3",
        "commit_sha": "abc123",
        "result": "success",
        "monitor_id": None,
    }

    first = _post(client, payload, "delivery-123", secret)
    assert first.status_code == 200, first.text
    assert first.json()["status"] == "recorded"

    second = _post(client, payload, "delivery-123", secret)
    assert second.status_code == 409
    assert "Duplicate" in second.json()["detail"]


def test_webhook_rejects_oversized_payload(client, monkeypatch):
    monkeypatch.setattr(settings, "deployment_webhook_secret", "test-webhook-secret")
    response = client.post(
        "/api/v1/webhooks/deployment",
        content=b"x" * (settings.webhook_max_bytes + 1),
        headers={"Content-Type": "application/json", "x-github-delivery": "delivery-big"},
    )
    assert response.status_code == 413