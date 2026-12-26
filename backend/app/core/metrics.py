"""Prometheus metrics for Pulse.

Cardinality rule: no monitor IDs, user IDs, URLs, or error strings are used as
labels. High-cardinality identifiers live in logs/traces, not in metrics.
"""

from prometheus_client import CONTENT_TYPE_LATEST, Counter, Histogram, generate_latest

# Check outcome counters (aggregate, not per monitor).
checks_total = Counter("pulse_checks_total", "Total monitoring checks performed", ["outcome"])
check_latency_seconds = Histogram(
    "pulse_check_latency_seconds",
    "Check latency in seconds",
    buckets=(0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30),
)

# Incident counts by state transition.
incidents_total = Counter("pulse_incidents_total", "Total incidents created", ["state"])


def record_check(monitor_id: str, outcome: str, latency_ms: float | None) -> None:
    """Record an aggregate check outcome. ``monitor_id`` is intentionally unused."""
    checks_total.labels(outcome=outcome).inc()
    if latency_ms is not None:
        check_latency_seconds.observe(latency_ms / 1000)


def set_monitor_status(monitor_id: str, is_up: bool) -> None:  # noqa: ARG001
    """Kept for API compatibility; per-monitor gauges are intentionally avoided."""


def record_incident(monitor_id: str, state: str = "open") -> None:  # noqa: ARG001
    incidents_total.labels(state=state).inc()


def metrics_page() -> str:
    return generate_latest().decode("utf-8")


CONTENT_TYPE = CONTENT_TYPE_LATEST