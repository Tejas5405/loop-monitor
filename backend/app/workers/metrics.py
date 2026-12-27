"""Metrics registered only in the monitoring worker process.

Keeping these out of the API's registry prevents duplicate series (the API
would otherwise export zero-valued gauges alongside the worker's real values).
"""

from prometheus_client import Gauge

worker_up = Gauge("pulse_worker_up", "1 if the worker process is alive")
worker_active_jobs = Gauge("pulse_worker_active_jobs", "Checks running in this worker process")
worker_queued_monitors = Gauge("pulse_worker_queued_monitors", "Monitors currently due for checking")
worker_last_success_timestamp = Gauge(
    "pulse_worker_last_success_timestamp",
    "Unix timestamp of the last successful check in this worker",
)
monitors_up = Gauge("pulse_monitors_up", "Monitors currently up")
monitors_total = Gauge("pulse_monitors_total", "Total configured monitors")