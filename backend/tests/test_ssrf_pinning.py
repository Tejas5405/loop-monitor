"""SSRF pinning tests: resolution happens once and the connection uses a validated IP."""

import socket

import pytest
from app.core.config import settings
from app.core.ssrf import SSRFError, resolve_and_validate


def _fake_dns(monkeypatch, mapping: dict[str, str]):
    def fake_getaddrinfo(host, port, *args, **kwargs):
        ip = mapping[host]
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, port))]

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)


def test_pins_validated_ip_and_preserves_hostname(monkeypatch):
    _fake_dns(monkeypatch, {"example.com": "93.184.216.34"})

    target = resolve_and_validate("https://example.com/path?q=1")

    assert target.hostname == "example.com"
    assert target.ips == ("93.184.216.34",)
    assert target.url == "https://93.184.216.34/path?q=1"
    assert target.port == 443


def test_rejects_when_any_resolved_address_is_private(monkeypatch):
    def fake_getaddrinfo(host, port, *args, **kwargs):
        return [
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", port)),
            (socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", port)),
        ]

    monkeypatch.setattr(socket, "getaddrinfo", fake_getaddrinfo)

    with pytest.raises(SSRFError, match="not a globally routable"):
        resolve_and_validate("https://example.com/")


def test_loopback_blocked_by_default(monkeypatch):
    _fake_dns(monkeypatch, {"localhost": "127.0.0.1"})

    with pytest.raises(SSRFError):
        resolve_and_validate("http://localhost/")


def test_loopback_allowed_only_when_explicitly_enabled(monkeypatch):
    _fake_dns(monkeypatch, {"localhost": "127.0.0.1"})

    with pytest.raises(SSRFError):
        resolve_and_validate("http://localhost/")

    monkeypatch.setattr(settings, "ssrf_allow_loopback", True)
    target = resolve_and_validate("http://localhost/")
    assert target.url.startswith("http://127.0.0.1")