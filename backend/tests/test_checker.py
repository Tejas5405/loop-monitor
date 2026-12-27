"""Checker behavior for HTTP method, expected status, and timeouts."""

import socket

import httpx
import respx
from app.core.ssrf import resolve_and_validate
from app.monitoring.checker import MonitorChecker


def _fake_dns(monkeypatch, mapping: dict[str, str]) -> None:
    def fake_getaddrinfo(host, port, *args, **kwargs):
        ip = mapping[host]
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, port))]

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)


def _targets(monkeypatch) -> tuple[str, str]:
    _fake_dns(monkeypatch, {"example.com": "93.184.216.34"})
    original = "https://example.com/health"
    return original, resolve_and_validate(original).url


def test_checker_respects_method_and_expected_status(monkeypatch):
    original, pinned = _targets(monkeypatch)

    with respx.mock:
        route = respx.request("POST", pinned).mock(return_value=httpx.Response(204))
        result = MonitorChecker().check(original, method="post", expected_status_code=204)

        assert result.success is True
        assert result.status_code == 204
        assert route.call_count == 1


def test_checker_fails_on_unexpected_status(monkeypatch):
    original, pinned = _targets(monkeypatch)

    with respx.mock:
        respx.get(pinned).mock(return_value=httpx.Response(200))
        result = MonitorChecker().check(original, expected_status_code=201)

        assert result.success is False
        assert result.status_code == 200
        assert result.error_message is not None
        assert "expected 201" in result.error_message


def test_checker_does_not_treat_redirects_as_success_by_default(monkeypatch):
    original, pinned = _targets(monkeypatch)

    with respx.mock:
        respx.get(pinned).mock(return_value=httpx.Response(302))
        result = MonitorChecker().check(original, expected_status_code=200)

        assert result.success is False
        assert result.status_code == 302


def test_checker_reports_timeouts(monkeypatch):
    original, pinned = _targets(monkeypatch)

    with respx.mock:
        respx.get(pinned).mock(side_effect=httpx.TimeoutException("slow"))
        result = MonitorChecker().check(original, timeout_seconds=1)

        assert result.success is False
        assert result.status_code is None
        assert result.error_message is not None
        assert "timed out" in result.error_message


def test_checker_rejects_unsupported_method(monkeypatch):
    original, _ = _targets(monkeypatch)

    result = MonitorChecker().check(original, method="TRACE")

    assert result.success is False
    assert result.status_code is None
    assert "Unsupported HTTP method" in (result.error_message or "")