"""Incident state machine tests."""

from datetime import UTC


def test_incident_creation_and_resolution(client, auth_headers, session, test_user):
    from datetime import datetime

    from app.schemas import MonitorCreate
    from app.services import incident as incident_service
    from app.services.monitor import create_monitor, update_monitor_after_check

    monitor = create_monitor(
        session,
        user_id=test_user.id,
        monitor_in=MonitorCreate(
            name="Flaky",
            url="https://example.com",
            failure_threshold=2,
        ),
    )

    now = datetime.now(UTC)

    # First failure below threshold -> no incident
    update_monitor_after_check(
        session,
        monitor,
        status_code=500,
        latency_ms=100.0,
        success=False,
        error_message=None,
        response_size_bytes=None,
        now=now,
    )
    inc = incident_service.process_incident_state(
        session, monitor, success=False, check_error=None, now=now, recipient=None
    )
    assert inc is None  # below threshold

    # Second failure reaches threshold -> incident opened
    session.refresh(monitor)
    update_monitor_after_check(
        session,
        monitor,
        status_code=500,
        latency_ms=100.0,
        success=False,
        error_message=None,
        response_size_bytes=None,
        now=now,
    )
    inc = incident_service.process_incident_state(
        session, monitor, success=False, check_error=None, now=now, recipient=None
    )
    assert inc is not None
    assert inc.state == "open"

    # Recovery -> resolved
    session.refresh(monitor)
    update_monitor_after_check(
        session,
        monitor,
        status_code=200,
        latency_ms=50.0,
        success=True,
        error_message=None,
        response_size_bytes=None,
        now=now,
    )
    inc = incident_service.process_incident_state(
        session, monitor, success=True, check_error=None, now=now, recipient=None
    )
    assert inc is not None
    assert inc.state == "resolved"
    assert inc.resolution_duration_seconds is not None
