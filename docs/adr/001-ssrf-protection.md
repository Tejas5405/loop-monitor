# ADR-001: Pinned-IP SSRF Protection & Redirect Validation

- **Status:** Accepted
- **Date:** 2026-12-24

## Context

Loop accepts arbitrary HTTP/HTTPS URLs from authenticated users and initiates outbound requests from the monitoring worker. Naive URL regex validation is vulnerable to private-network scanning, cloud metadata theft (`169.254.169.254`), IPv4-mapped IPv6 bypasses (`::ffff:127.0.0.1`), DNS rebinding (TOCTOU between validation and connection), and open-redirect pivots.

## Decision

Implement a dedicated probe module (`server/ssrf.ts`) that:
1. Permits only `http:` and `https:` schemes on ports `80` and `443`.
2. Rejects embedded credentials and local/internal domain suffixes.
3. Resolves all A and AAAA records and rejects the entire request if any returned IP falls inside non-public CIDR ranges (including IPv4-mapped IPv6 and NAT64 prefixes).
4. Passes a custom `lookup` callback to `node:http` / `node:https` returning the pre-validated IP address to defeat DNS rebinding.
5. Re-validates every redirect destination up to 3 hops.
6. Enforces strict timeouts (`1–15s`) and a 64 KB response body cap.

## Consequences

- Prevents internal network pivoting and metadata access from the monitoring worker.
- Restricts MVP targets to standard HTTP/HTTPS ports (`80`/`443`); non-standard ports can be added later behind explicit administrative policy.
