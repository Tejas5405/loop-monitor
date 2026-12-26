# Security — Pulse

## Threat model

Pulse accepts user-supplied URLs and initiates outbound HTTP requests from the
backend/worker. This is a classic Server-Side Request Forgery (SSRF) attack
surface. Implementation follows the
[OWASP SSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).

## SSRF safeguards

1. Scheme validation — only `http` and `https`.
2. Port restriction — 80 and 443 only (MVP).
3. No literal IP addresses — DNS resolution required.
4. Every resolved IP inspected — must be globally routable and public.
5. Blocked address classes: pulseback (127/8, ::1), private (RFC1918),
   link-local (169.254/10, IPv6 link-local), multicast, reserved, unspecified,
   site-local.
6. Cloud metadata endpoints blocked (e.g. 169.254.169.254).
7. Redirects disabled — no redirect-based SSRF.
8. DNS rebinding — destination validated before connect.
9. Strict timeouts and concurrency limits.
10. Per-user quotas and security failure logging.

A URL is rejected unless all checks pass. If secure monitoring cannot be
guaranteed, the fallback is a configured domain allowlist.

## Authentication & authorization

- Passwords hashed with bcrypt.
- JWT (`HS256`) access tokens with expiry.
- Protected routes require a valid bearer token.
- Resources are scoped to the owning user; cross-user access → 403.

## Secrets

Never commit secrets. Use `.env` locally (gitignored) and AWS Secrets Manager
/ ECS container secrets in production. GitHub Actions uses OIDC — no long-lived
AWS credentials are stored in the repository.

## Container & supply chain

- Multi-stage Docker builds, non-root container execution.
- Trivy container image scanning in CI (CRITICAL/HIGH severity gate).
- Dependency vulnerability scanning.

## Testing

Security tests cover SSRF (private IP, pulseback, IPv6, metadata, bad scheme,
disallowed port), unauthorized access, and secret exposure.
