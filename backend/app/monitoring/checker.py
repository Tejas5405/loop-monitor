"""HTTP monitoring checker with SSRF protection and real outbound requests."""

import concurrent.futures
import time
from datetime import UTC, datetime
from urllib.parse import urlparse

import httpx

from app.core.config import settings
from app.core.ssrf import SSRFError, resolve_and_validate


class CheckResult:
    """Outcome of a single monitoring check."""

    def __init__(
        self,
        *,
        status_code: int | None,
        latency_ms: float | None,
        success: bool,
        error_message: str | None = None,
        response_size_bytes: int | None = None,
        resolved_ips: list[str] | None = None,
    ) -> None:
        self.status_code = status_code
        self.latency_ms = latency_ms
        self.success = success
        self.error_message = error_message
        self.response_size_bytes = response_size_bytes
        self.resolved_ips = resolved_ips or []


# Bounded pool so stuck lookups/requests cannot pile up without limit.
_CHECK_POOL = concurrent.futures.ThreadPoolExecutor(max_workers=4)


class MonitorChecker:
    """Performs real HTTP checks against monitored targets."""

    ALLOWED_METHODS = {"GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"}

    def __init__(self, timeout_seconds: int | None = None) -> None:
        self.timeout_seconds = timeout_seconds or settings.monitoring_timeout_seconds
        self.total_timeout = settings.check_total_timeout_seconds

    def check(
        self,
        url: str,
        *,
        method: str = "GET",
        expected_status_code: int = 200,
        timeout_seconds: int | None = None,
    ) -> CheckResult:
        timeout = timeout_seconds or self.timeout_seconds
        method = method.upper()
        if method not in self.ALLOWED_METHODS:
            return CheckResult(status_code=None, latency_ms=None, success=False,
                              error_message=f"Unsupported HTTP method: {method}")
        if timeout < 1:
            return CheckResult(status_code=None, latency_ms=None, success=False,
                              error_message=f"Invalid timeout: {timeout}s")

        deadline = time.monotonic() + self.total_timeout
        future = _CHECK_POOL.submit(self._run, url, method, expected_status_code, timeout, deadline)
        try:
            return future.result(timeout=self.total_timeout)
        except concurrent.futures.TimeoutError:
            return CheckResult(status_code=None, latency_ms=None, success=False,
                              error_message="check timed out")

    def _run(self, url, method, expected_status_code, timeout, deadline) -> CheckResult:
        try:
            target = resolve_and_validate(url)
        except SSRFError as exc:
            return CheckResult(status_code=None, latency_ms=None, success=False,
                              error_message=f"SSRF validation failed: {exc}")

        original = urlparse(url)
        original_hostname = original.hostname
        if original_hostname:
            try:
                original_hostname = original_hostname.encode("idna").decode("ascii")
            except (UnicodeError, UnicodeDecodeError):
                original_hostname = original.hostname

        headers = {"User-Agent": "Pulse-Monitor/0.1 (+https://pulse.local)"}
        host_header = original_hostname or target.hostname
        if original.port is not None:
            host_header = f"{host_header}:{original.port}"
        headers["Host"] = host_header
        extensions = {"sni_hostname": target.hostname} if target.scheme == "https" else None

        start = datetime.now(UTC)
        try:
            with httpx.Client(timeout=timeout, follow_redirects=False, headers=headers) as client:
                with client.stream(method, target.url, extensions=extensions) as response:
                    response_size_bytes = 0
                    max_bytes = settings.max_response_body_bytes
                    for chunk in response.iter_bytes(chunk_size=8192):
                        if time.monotonic() > deadline:
                            return CheckResult(status_code=None, latency_ms=None, success=False,
                                              error_message="check timed out", resolved_ips=list(target.ips))
                        response_size_bytes += len(chunk)
                        if response_size_bytes >= max_bytes:
                            break
                    latency_ms = (datetime.now(UTC) - start).total_seconds() * 1000
                    success = response.status_code == expected_status_code
                    error_message = None
                    if not success:
                        error_message = f"HTTP {response.status_code} returned, expected {expected_status_code}"
                    return CheckResult(
                        status_code=response.status_code,
                        latency_ms=round(latency_ms, 2),
                        success=success,
                        error_message=error_message,
                        response_size_bytes=response_size_bytes,
                        resolved_ips=list(target.ips),
                    )
        except httpx.TimeoutException:
            latency_ms = (datetime.now(UTC) - start).total_seconds() * 1000
            return CheckResult(status_code=None, latency_ms=round(latency_ms, 2), success=False,
                              error_message="check timed out", resolved_ips=list(target.ips))
        except Exception as exc:
            return CheckResult(status_code=None, latency_ms=None, success=False,
                              error_message=str(exc), resolved_ips=list(target.ips))
