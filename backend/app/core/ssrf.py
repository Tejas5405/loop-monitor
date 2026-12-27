"""SSRF (Server-Side Request Forgery) protections for outbound monitoring requests.

Implements OWASP SSRF Prevention Cheat Sheet guidance:
https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html

Pulse accepts user-supplied URLs and makes outbound HTTP requests, so every
resolved destination IP is inspected before a connection is made. To close the
DNS-rebinding window, resolution happens once and the checker connects to the
validated IP while preserving the original hostname for SNI, certificate
verification, and the ``Host`` header.
"""

import ipaddress
import socket
from dataclasses import dataclass
from urllib.parse import urlparse, urlunparse

from app.core.config import settings

# Allowed schemes and ports for the MVP.
ALLOWED_SCHEMES = {"http", "https"}
ALLOWED_PORTS = {int(p.strip()) for p in settings.allowed_ports.split(",") if p.strip()}

# Cloud metadata endpoints that must never be reachable.
CLOUD_METADATA_HOSTS = {
    "169.254.169.254",  # AWS / Azure / GCP metadata  # NOSONAR
}


class SSRFError(ValueError):
    """Raised when a URL fails SSRF validation."""


@dataclass(frozen=True)
class PinnedTarget:
    """A URL whose host has been resolved and validated to a specific IP."""

    url: str
    hostname: str
    port: int
    ips: tuple[str, ...]
    scheme: str


def _is_private_or_reserved(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    """Return True if the address is not globally routable public."""
    # Loopback is exempt only when explicitly enabled (test/dev opt-in).
    if ip.is_loopback and settings.ssrf_allow_loopback:
        return False
    # Central public-routability check using is_global.
    if not ip.is_global:
        return True
    return False


def _replace_host(url: str, ip: str, port: int) -> str:
    parsed = urlparse(url)
    host = f"[{ip}]" if ":" in ip else ip
    # Keep an explicitly-set port; omit the port for implicit defaults so the
    # pinned URL stays canonical.
    port_suffix = f":{port}" if parsed.port is not None else ""
    netloc = f"{host}{port_suffix}"
    return urlunparse((parsed.scheme, netloc, parsed.path or "/", parsed.params, parsed.query, parsed.fragment))


def resolve_and_validate(url: str) -> PinnedTarget:
    """Validate a URL and pin it to a validated public IP.

    Returns a :class:`PinnedTarget` whose ``url`` uses the pinned IP as host.
    The original hostname is retained for SNI/Host header use by the caller.
    Raises :class:`SSRFError` if any resolved address is disallowed.
    """
    parsed = urlparse(url)

    # 1. Scheme validation — only http/https.
    scheme = parsed.scheme.lower()
    if scheme not in ALLOWED_SCHEMES:
        raise SSRFError(f"Scheme '{scheme}' is not allowed. Allowed: {sorted(ALLOWED_SCHEMES)}")

    # 2. Hostname must be present.
    hostname = parsed.hostname
    if not hostname:
        raise SSRFError("URL must include a hostname")

    # Reject URLs with embedded credentials.
    if parsed.username is not None or parsed.password is not None:
        raise SSRFError("URLs with embedded credentials are not permitted")

    # Normalize IDN hostname.
    try:
        hostname = hostname.encode("idna").decode("ascii")
    except (UnicodeError, UnicodeDecodeError):
        raise SSRFError(f"Invalid hostname: {hostname}") from None

    # 3. Reject literal IP addresses as hostnames (force DNS resolution).
    try:
        ipaddress.ip_address(hostname)
    except ValueError:
        pass  # not an IP address — good, proceed to DNS resolution
    else:
        raise SSRFError("Literal IP addresses are not permitted as monitor targets")

    # 4. Port validation — restrict to allowed ports.
    port = parsed.port
    default_port = 443 if scheme == "https" else 80
    effective_port = port if port is not None else default_port
    if effective_port not in ALLOWED_PORTS:
        raise SSRFError(f"Port {effective_port} is not allowed. Allowed: {sorted(ALLOWED_PORTS)}")

    # 5. Resolve once and validate every returned address.
    try:
        infos = socket.getaddrinfo(hostname, effective_port, type=socket.SOCK_STREAM)
    except OSError as exc:
        raise SSRFError(f"DNS resolution failed for {hostname}: {exc}") from exc

    resolved_ips: list[str] = []
    for info in infos:
        address = info[4][0]
        try:
            ip = ipaddress.ip_address(address)
        except ValueError:
            raise SSRFError(f"Resolved address {address} is not a valid IP") from None
        if str(ip) in CLOUD_METADATA_HOSTS:
            raise SSRFError(f"Resolved address {address} is a cloud metadata endpoint")
        if _is_private_or_reserved(ip):
            raise SSRFError(f"Resolved address {address} for {hostname} is not a globally routable public address")
        if str(ip) not in resolved_ips:
            resolved_ips.append(str(ip))

    if not resolved_ips:
        raise SSRFError(f"DNS resolution for {hostname} returned no addresses")

    # 6. Return a target pinned to the first validated address. The caller keeps
    #    the original hostname for SNI, cert verification, and the Host header.
    return PinnedTarget(
        url=_replace_host(url, resolved_ips[0], effective_port),
        hostname=hostname,
        port=effective_port,
        ips=tuple(resolved_ips),
        scheme=scheme,
    )


def validate_url_for_monitoring(url: str) -> str:
    """Validate a URL before it is used for an outbound check.

    Returns the normalized URL string if safe, otherwise raises SSRFError.
    """
    resolve_and_validate(url)
    return url


def get_validated_ips(url: str) -> list[str]:
    """Return the validated public IPs for a URL (compatibility helper)."""
    return list(resolve_and_validate(url).ips)