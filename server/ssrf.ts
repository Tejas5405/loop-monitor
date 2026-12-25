/**
 * Loop – OWASP-aligned SSRF Protection Engine
 *
 * Safeguards implemented:
 * 1. Scheme allowlist (http:, https: only)
 * 2. Port restriction (80, 443 only for MVP)
 * 3. Rejects embedded credentials and local/internal hostname suffixes
 * 4. Resolves all A and AAAA DNS records and validates every IP is globally routable
 * 5. Pins outbound TCP connection to the pre-validated IP to prevent DNS rebinding (TOCTOU)
 * 6. Validates every redirect destination independently (max 3 hops)
 * 7. Enforces strict timeout and maximum response size
 */
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

export interface UrlValidationResult {
  valid: boolean;
  reason?: string;
  normalizedUrl?: string;
  hostname?: string;
  port?: number;
  protocol?: 'http:' | 'https:';
}

export interface HostValidationResult {
  valid: boolean;
  reason?: string;
  addresses: Array<{ address: string; family: 4 | 6 }>;
}

export interface ProbeResult {
  ok: boolean;
  statusCode: number | null;
  latencyMs: number;
  errorType: string | null;
  errorMessage: string | null;
  resolvedIp: string | null;
  redirectCount: number;
  securityBlocked: boolean;
}

const ALLOWED_PORTS = new Set([80, 443]);

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata.goog',
]);

const BLOCKED_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.home.arpa',
  '.arpa',
];

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    value = (value << 8) | n;
  }
  return value >>> 0;
}

function inCidr4(ipInt: number, baseIp: string, prefixLen: number): boolean {
  const base = ipv4ToInt(baseIp);
  if (base === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (base & mask);
}

export function isBlockedIpv4(ip: string): boolean {
  const ipInt = ipv4ToInt(ip);
  if (ipInt === null) return true;

  const blockedRanges: Array<[string, number]> = [
    ['0.0.0.0', 8],       // "This host on this network" (RFC 1122)
    ['10.0.0.0', 8],      // Private-Use (RFC 1918)
    ['100.64.0.0', 10],   // Shared Address Space / CGNAT (RFC 6598)
    ['127.0.0.0', 8],     // Loopback (RFC 1122)
    ['169.254.0.0', 16],  // Link-Local & Cloud Metadata (169.254.169.254)
    ['172.16.0.0', 12],   // Private-Use (RFC 1918)
    ['192.0.0.0', 24],    // IETF Protocol Assignments
    ['192.0.2.0', 24],    // Documentation TEST-NET-1
    ['192.88.99.0', 24],  // 6to4 Relay Anycast (deprecated)
    ['192.168.0.0', 16],  // Private-Use (RFC 1918)
    ['198.18.0.0', 15],   // Benchmarking
    ['198.51.100.0', 24], // Documentation TEST-NET-2
    ['203.0.113.0', 24],  // Documentation TEST-NET-3
    ['224.0.0.0', 4],     // Multicast
    ['240.0.0.0', 4],     // Reserved & Broadcast
  ];

  return blockedRanges.some(([base, prefix]) => inCidr4(ipInt, base, prefix));
}

function expandIpv6(rawIp: string): number[] | null {
  const ip = rawIp.split('%')[0].toLowerCase();
  if (!ip) return null;

  // Handle trailing dotted IPv4 segment (e.g. ::ffff:127.0.0.1)
  let work = ip;
  const lastColon = ip.lastIndexOf(':');
  if (lastColon !== -1 && ip.slice(lastColon + 1).includes('.')) {
    const v4Int = ipv4ToInt(ip.slice(lastColon + 1));
    if (v4Int === null) return null;
    const hi = ((v4Int >>> 16) & 0xffff).toString(16);
    const lo = (v4Int & 0xffff).toString(16);
    work = `${ip.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const sides = work.split('::');
  if (sides.length > 2) return null;

  const parseGroups = (part: string): number[] | null => {
    if (!part) return [];
    const tokens = part.split(':');
    const out: number[] = [];
    for (const token of tokens) {
      if (!/^[0-9a-f]{1,4}$/.test(token)) return null;
      out.push(parseInt(token, 16));
    }
    return out;
  };

  const left = parseGroups(sides[0]);
  if (left === null) return null;

  if (sides.length === 1) {
    return left.length === 8 ? left : null;
  }

  const right = parseGroups(sides[1]);
  if (right === null) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 0) return null;
  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

function embeddedIpv4FromGroups(g6: number, g7: number): string {
  return `${(g6 >>> 8) & 0xff}.${g6 & 0xff}.${(g7 >>> 8) & 0xff}.${g7 & 0xff}`;
}

export function isBlockedIpv6(ip: string): boolean {
  const g = expandIpv6(ip);
  if (g === null) return true;

  // Unspecified ::/128
  if (g.every((v) => v === 0)) return true;
  // Loopback ::1/128
  if (g.slice(0, 7).every((v) => v === 0) && g[7] === 1) return true;

  // IPv4-mapped ::ffff:0:0/96
  if (
    g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff
  ) {
    return isBlockedIpv4(embeddedIpv4FromGroups(g[6], g[7]));
  }

  // IPv4-compatible ::/96 (deprecated)
  if (g.slice(0, 6).every((v) => v === 0)) {
    return true;
  }

  // NAT64 well-known prefix 64:ff9b::/96
  if (
    g[0] === 0x0064 && g[1] === 0xff9b &&
    g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0
  ) {
    return isBlockedIpv4(embeddedIpv4FromGroups(g[6], g[7]));
  }

  // 6to4 prefix 2002::/16 — inspect embedded IPv4
  if (g[0] === 0x2002) {
    return isBlockedIpv4(embeddedIpv4FromGroups(g[1], g[2]));
  }

  // Unique Local Addresses fc00::/7
  if ((g[0] & 0xfe00) === 0xfc00) return true;
  // Link-Local fe80::/10
  if ((g[0] & 0xffc0) === 0xfe80) return true;
  // Multicast ff00::/8
  if ((g[0] & 0xff00) === 0xff00) return true;
  // Documentation 2001:db8::/32
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true;
  // Discard prefix 100::/64
  if (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return true;
  // Teredo 2001:0000::/32
  if (g[0] === 0x2001 && g[1] === 0x0000) return true;

  return false;
}

export function isBlockedIp(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return isBlockedIpv4(ip);
  if (family === 6) return isBlockedIpv6(ip);
  return true;
}

export function validateMonitorUrlSyntax(rawUrl: string): UrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, reason: 'URL is required.' };
  }
  if (trimmed.length > 2048) {
    return { valid: false, reason: 'URL exceeds maximum length of 2048 characters.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Enter a valid absolute URL including https:// or http://.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      valid: false,
      reason: `Scheme "${parsed.protocol}" is not permitted. Only http:// and https:// are allowed.`,
    };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'URLs containing embedded credentials are not allowed.' };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (!hostname) {
    return { valid: false, reason: 'URL hostname is missing.' };
  }

  if (BLOCKED_HOSTNAMES.has(hostname) || BLOCKED_SUFFIXES.some((s) => hostname.endsWith(s))) {
    return {
      valid: false,
      reason: `Hostname "${hostname}" is blocked because internal and local targets are not permitted.`,
    };
  }

  const effectivePort = parsed.port ? Number(parsed.port) : parsed.protocol === 'https:' ? 443 : 80;
  if (!Number.isInteger(effectivePort) || !ALLOWED_PORTS.has(effectivePort)) {
    return {
      valid: false,
      reason: `Port ${effectivePort} is not permitted. Only ports 80 and 443 are allowed.`,
    };
  }

  // Literal IP validation before DNS lookup
  if (net.isIP(hostname) !== 0 && isBlockedIp(hostname)) {
    return {
      valid: false,
      reason: `Destination address ${hostname} is in a private, loopback, link-local, or reserved range.`,
    };
  }

  // Remove hash fragment for outbound monitoring
  parsed.hash = '';

  return {
    valid: true,
    normalizedUrl: parsed.toString(),
    hostname,
    port: effectivePort,
    protocol: parsed.protocol,
  };
}

export async function resolveAndValidateHost(
  hostname: string,
  lookupFn: (host: string) => Promise<Array<{ address: string; family: number }>> = (h) =>
    dns.promises.lookup(h, { all: true, verbatim: true })
): Promise<HostValidationResult> {
  const cleanHost = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');

  const literalFamily = net.isIP(cleanHost);
  if (literalFamily === 4 || literalFamily === 6) {
    if (isBlockedIp(cleanHost)) {
      return {
        valid: false,
        reason: `Address ${cleanHost} is blocked by SSRF protection policy.`,
        addresses: [],
      };
    }
    return {
      valid: true,
      addresses: [{ address: cleanHost, family: literalFamily }],
    };
  }

  let resolved: Array<{ address: string; family: number }>;
  try {
    resolved = await lookupFn(cleanHost);
  } catch {
    return {
      valid: false,
      reason: `DNS resolution failed for ${cleanHost}. Verify the domain name and DNS records.`,
      addresses: [],
    };
  }

  if (!resolved.length) {
    return {
      valid: false,
      reason: `DNS resolution returned no addresses for ${cleanHost}.`,
      addresses: [],
    };
  }

  const safeAddresses: Array<{ address: string; family: 4 | 6 }> = [];
  for (const record of resolved) {
    if (isBlockedIp(record.address)) {
      return {
        valid: false,
        reason: `Resolved IP ${record.address} for ${cleanHost} is blocked (non-public address range).`,
        addresses: [],
      };
    }
    safeAddresses.push({
      address: record.address,
      family: record.family === 6 ? 6 : 4,
    });
  }

  return { valid: true, addresses: safeAddresses };
}

export interface SafeProbeOptions {
  method?: 'GET' | 'HEAD';
  timeoutMs?: number;
  expectedStatusMin?: number;
  expectedStatusMax?: number;
  maxRedirects?: number;
  followRedirects?: boolean;
}

const MAX_RESPONSE_BYTES = 64 * 1024;

function singlePinnedRequest(
  urlObj: URL,
  pinned: { address: string; family: 4 | 6 },
  method: 'GET' | 'HEAD',
  timeoutMs: number
): Promise<{ statusCode: number; location?: string }> {
  return new Promise((resolve, reject) => {
    const client = urlObj.protocol === 'https:' ? https : http;
    let settled = false;

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      fn();
    };

    const req = client.request(
      {
        protocol: urlObj.protocol,
        hostname: urlObj.hostname,
        port: urlObj.port || (urlObj.protocol === 'https:' ? 443 : 80),
        path: `${urlObj.pathname}${urlObj.search}`,
        method,
        servername: net.isIP(urlObj.hostname) === 0 ? urlObj.hostname : undefined,
        headers: {
          Host: urlObj.host,
          'User-Agent': 'LoopMonitor/1.0 (+https://github.com/loop-monitor)',
          Accept: '*/*',
          Connection: 'close',
        },
        timeout: timeoutMs,
        // Pin DNS resolution to the pre-validated IP to prevent DNS rebinding (TOCTOU)
        // Supports both single-address and Node 22 `{ all: true }` Happy Eyeballs lookups.
        lookup: (_host, opts, cb) => {
          if (opts && typeof opts === 'object' && 'all' in opts && opts.all) {
            (cb as unknown as (err: NodeJS.ErrnoException | null, addresses: Array<{ address: string; family: number }>) => void)(
              null,
              [{ address: pinned.address, family: pinned.family }]
            );
            return;
          }
          cb(null, pinned.address, pinned.family);
        },
      },
      (res) => {
        let bytesRead = 0;
        const statusCode = res.statusCode ?? 0;
        const locationHeader = res.headers.location;
        const location = Array.isArray(locationHeader) ? locationHeader[0] : locationHeader;

        res.on('data', (chunk: Buffer) => {
          bytesRead += chunk.length;
          if (bytesRead >= MAX_RESPONSE_BYTES) {
            res.destroy();
          }
        });
        res.on('end', () => finish(() => resolve({ statusCode, location })));
        res.on('close', () => finish(() => resolve({ statusCode, location })));
        res.on('error', (err) => finish(() => reject(err)));
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Request timed out after ${timeoutMs}ms`));
    });
    req.on('error', (err) => finish(() => reject(err)));
    req.end();
  });
}

export async function performSafeHttpProbe(
  targetUrl: string,
  options: SafeProbeOptions = {}
): Promise<ProbeResult> {
  const start = performance.now();
  const method = options.method ?? 'GET';
  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? 8000, 1000), 15000);
  const expectedMin = options.expectedStatusMin ?? 200;
  const expectedMax = options.expectedStatusMax ?? 299;
  const maxRedirects = options.maxRedirects ?? 3;
  const followRedirects = options.followRedirects ?? true;

  let currentUrl = targetUrl;
  let redirectCount = 0;
  let lastIp: string | null = null;

  while (true) {
    const syntax = validateMonitorUrlSyntax(currentUrl);
    if (!syntax.valid || !syntax.normalizedUrl || !syntax.hostname) {
      return {
        ok: false,
        statusCode: null,
        latencyMs: Math.round(performance.now() - start),
        errorType: 'SSRF_BLOCKED',
        errorMessage: syntax.reason ?? 'Blocked by SSRF URL validation.',
        resolvedIp: lastIp,
        redirectCount,
        securityBlocked: true,
      };
    }

    const hostCheck = await resolveAndValidateHost(syntax.hostname);
    if (!hostCheck.valid || hostCheck.addresses.length === 0) {
      const isDnsFailure = hostCheck.reason?.startsWith('DNS resolution');
      return {
        ok: false,
        statusCode: null,
        latencyMs: Math.round(performance.now() - start),
        errorType: isDnsFailure ? 'DNS_ERROR' : 'SSRF_BLOCKED',
        errorMessage: hostCheck.reason ?? 'Host validation failed.',
        resolvedIp: lastIp,
        redirectCount,
        securityBlocked: !isDnsFailure,
      };
    }

    const pinned = hostCheck.addresses[0];
    lastIp = pinned.address;

    try {
      const remainingTimeout = Math.max(500, timeoutMs - Math.round(performance.now() - start));
      const res = await singlePinnedRequest(
        new URL(syntax.normalizedUrl),
        pinned,
        method,
        remainingTimeout
      );

      const isRedirect = [301, 302, 303, 307, 308].includes(res.statusCode);
      if (isRedirect && res.location && followRedirects) {
        if (redirectCount >= maxRedirects) {
          return {
            ok: false,
            statusCode: res.statusCode,
            latencyMs: Math.round(performance.now() - start),
            errorType: 'TOO_MANY_REDIRECTS',
            errorMessage: `Exceeded maximum redirect limit (${maxRedirects}).`,
            resolvedIp: lastIp,
            redirectCount,
            securityBlocked: false,
          };
        }
        let nextUrl: string;
        try {
          nextUrl = new URL(res.location, syntax.normalizedUrl).toString();
        } catch {
          return {
            ok: false,
            statusCode: res.statusCode,
            latencyMs: Math.round(performance.now() - start),
            errorType: 'INVALID_REDIRECT',
            errorMessage: 'Server returned a malformed redirect Location header.',
            resolvedIp: lastIp,
            redirectCount,
            securityBlocked: true,
          };
        }
        redirectCount += 1;
        currentUrl = nextUrl;
        continue;
      }

      const latencyMs = Math.round(performance.now() - start);
      const ok = res.statusCode >= expectedMin && res.statusCode <= expectedMax;
      return {
        ok,
        statusCode: res.statusCode,
        latencyMs,
        errorType: ok ? null : 'UNEXPECTED_STATUS',
        errorMessage: ok
          ? null
          : `Expected HTTP ${expectedMin}-${expectedMax}, received ${res.statusCode}.`,
        resolvedIp: lastIp,
        redirectCount,
        securityBlocked: false,
      };
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message.toLowerCase() : '';
      const isTimeout = rawMsg.includes('timed out') || rawMsg.includes('timeout') || rawMsg.includes('etimedout');
      let safeMessage = 'Unable to reach target endpoint.';
      if (isTimeout) {
        safeMessage = `Request timed out after ${timeoutMs}ms.`;
      } else if (rawMsg.includes('econnrefused')) {
        safeMessage = 'Connection refused by target endpoint.';
      } else if (rawMsg.includes('econnreset') || rawMsg.includes('socket hang up')) {
        safeMessage = 'Connection closed unexpectedly by target endpoint.';
      } else if (rawMsg.includes('cert') || rawMsg.includes('tls') || rawMsg.includes('ssl')) {
        safeMessage = 'TLS certificate verification failed.';
      } else if (rawMsg.includes('enotfound') || rawMsg.includes('eai_again')) {
        safeMessage = 'Host address could not be resolved.';
      }
      return {
        ok: false,
        statusCode: null,
        latencyMs: Math.round(performance.now() - start),
        errorType: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
        errorMessage: safeMessage,
        resolvedIp: lastIp,
        redirectCount,
        securityBlocked: false,
      };
    }
  }
}
