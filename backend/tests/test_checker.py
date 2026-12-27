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

import threading
import time

def test_total_timeout_slow_dns(monkeypatch):
    def slow_dns(host, port, *a, **k):
        time.sleep(5)
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", port))]
    monkeypatch.setattr(socket, "getaddrinfo", slow_dns)
    original = "https://example.com/health"
    checker = MonitorChecker(timeout_seconds=1)
    checker.total_timeout = 1.0
    start = time.monotonic()
    result = checker.check(original)
    elapsed = time.monotonic() - start
    assert elapsed < 2.0
    assert result.success is False
    assert "timed out" in (result.error_message or "").lower() or "timeout" in (result.error_message or "").lower()


def test_total_timeout_slow_drip_server(monkeypatch):
    _fake_dns(monkeypatch, {"example.com": "127.0.0.1"})
    # local server
    srv = socket.socket()
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind(("127.0.0.1", 0))
    port = srv.getsockname()[1]
    srv.listen(1)

    def serve():
        conn, _ = srv.accept()
        conn.sendall(b"HTTP/1.1 200 OK\r\nContent-Length: 100\r\n\r\n")
        for _ in range(100):
            time.sleep(0.5)
            try:
                conn.sendall(b"x")
            except Exception:
                break
        conn.close()

    t = threading.Thread(target=serve, daemon=True)
    t.start()
    original = f"http://example.com:{port}/health"
    # bypass SSRF? example.com resolves to 127.0.0.1 which SSRF blocks. Use direct IP not allowed. Instead monkeypatch resolve_and_validate to return target.
    from app.core.ssrf import PinnedTarget
    def fake_resolve(url):
        return PinnedTarget(scheme="http", hostname="example.com", port=port, url=f"http://127.0.0.1:{port}/health", ips=("127.0.0.1",))
    monkeypatch.setattr("app.monitoring.checker.resolve_and_validate", fake_resolve)

    checker = MonitorChecker(timeout_seconds=10)
    checker.total_timeout = 1.0
    start = time.monotonic()
    result = checker.check(original)
    elapsed = time.monotonic() - start
    srv.close()
    assert elapsed < 2.0
    assert result.success is False


def test_hung_dns_does_not_pile_up(monkeypatch):
    def slow_dns(host, port, *a, **k):
        time.sleep(10)
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", port))]
    monkeypatch.setattr(socket, "getaddrinfo", slow_dns)

    checker = MonitorChecker(timeout_seconds=1)
    checker.total_timeout = 0.5
    results = []
    def run():
        results.append(checker.check("https://example.com/health"))
    threads = [threading.Thread(target=run) for _ in range(10)]
    start = time.monotonic()
    for th in threads:
        th.start()
    for th in threads:
        th.join(timeout=2)
    elapsed = time.monotonic() - start
    assert elapsed < 5.0
    assert len(results) == 10
    assert all(r.success is False for r in results)
