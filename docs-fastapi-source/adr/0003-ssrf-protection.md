# ADR-003: SSRF protection (reject non-public destinations)

## Status
Accepted

## Context
Pulse accepts user-supplied URLs and makes outbound requests, creating SSRF risk (pulseback, private IPs, cloud metadata, DNS rebinding, redirects).

## Decision
Defense-in-depth SSRF: only http/https, ports 80/443, no literal IPs, DNS resolution required, every resolved IP must be globally routable public, redirects disabled, strict timeouts, per-user quotas, security-failure logging. If safeguards prove insufficient, fall back to a configured domain allowlist.

## Consequences
- Strong protection aligned with OWASP SSRF cheat sheet.
- Some legitimate targets (private/internal services) cannot be monitored — acceptable for public-facing uptime monitoring MVP.
