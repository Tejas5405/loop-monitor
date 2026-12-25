# Security Policy — Loop (`loop-monitor`)

## Outbound Probing & SSRF Protections

Because Loop accepts target URLs from users and performs outbound HTTP requests, `server/ssrf.ts` enforces:

1. **Scheme allowlist**: Only `http:` and `https:` are accepted.
2. **Port restriction**: Only ports `80` and `443` are permitted.
3. **Credential & local hostname rejection**: Embedded `user:pass@` URLs and `.localhost`, `.local`, `.internal`, `.home.arpa`, and metadata hostnames are rejected.
4. **IPv4 & IPv6 CIDR filtering**: Blocks loopback (`127.0.0.0/8`, `::1`), RFC 1918 private (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local & cloud metadata (`169.254.0.0/16`, `fe80::/10`), CGNAT (`100.64.0.0/10`), ULA (`fc00::/7`), IPv4-mapped IPv6 (`::ffff:0:0/96`), NAT64 (`64:ff9b::/96`), multicast, and reserved ranges.
5. **DNS rebinding mitigation**: Resolves all A/AAAA records, verifies every IP is public, and pins the outbound socket's `lookup` callback to the pre-validated IP address.
6. **Redirect validation**: Follows up to 3 redirects and re-runs syntax, port, DNS, and IP checks on every hop.
7. **Response bounds**: Enforces strict timeouts (`1s–15s`) and caps response body reads to 64 KB.

## Authentication & Authorization

- Passwords hashed with `crypto.scrypt` using a unique 16-byte random salt per user and verified via `crypto.timingSafeEqual`.
- Bearer tokens signed with HMAC-SHA256 (`JWT_SECRET` env var or ephemeral in-memory `crypto.randomBytes(32)` fallback).
- Client holds session tokens in JavaScript memory (never `localStorage` or `sessionStorage`).
- Server-side token revocation table invalidates tokens on logout.
- Every resource query filters by authenticated `user_id`.

## Webhook Security

- `POST /api/webhooks/github` validates HMAC-SHA256 signature (`X-Loop-Signature-256` / `X-Hub-Signature-256`) using timing-safe comparison.
- Enforces timestamp skew window (`±300s`) via `X-Loop-Timestamp`.
- Persists delivery IDs in `webhook_deliveries` to reject replays with HTTP `409`.

## Reporting a Vulnerability

Do not open public issues with exploit details. Contact the repository maintainers privately with reproduction steps and impact assessment.
