/**
 * Loop API client — keeps the Bearer session token in JS memory (never localStorage).
 */
import { parseRetryAfterSeconds } from './utils/ux';

let accessToken: string | null = null;
let onUnauthorizedHandler: ((reason?: string) => void) | null = null;
let unauthorizedDispatched = false;

export function setAccessToken(token: string | null): void {
  accessToken = token;
  if (token) {
    unauthorizedDispatched = false;
  }
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setOnUnauthorized(handler: (reason?: string) => void): void {
  onUnauthorizedHandler = handler;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly retryAfterSec: number | null;
  public readonly isNetworkError: boolean;

  constructor(
    message: string,
    status: number,
    options?: { retryAfterSec?: number | null; isNetworkError?: boolean }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryAfterSec = options?.retryAfterSec ?? null;
    this.isNetworkError = Boolean(options?.isNetworkError);
  }
}

function sanitizeResponseMessage(data: unknown, status: number): string {
  if (typeof data === 'object' && data !== null && 'error' in data) {
    const raw = String((data as { error: unknown }).error ?? '').trim();
    if (raw && !raw.startsWith('<!') && !/\n\s*at\s+/.test(raw)) {
      return raw;
    }
  }
  if (status === 429) return 'Rate limit exceeded.';
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return 'You do not have permission to perform this action.';
  if (status === 404) return 'The requested resource was not found.';
  if (status === 409) return 'This request conflicts with existing data.';
  if (status >= 500) return 'The server encountered an error while processing your request.';
  return `Request failed (${status})`;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      headers,
    });
  } catch (err) {
    // Allow explicit aborts to propagate unchanged
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    throw new ApiError(
      isOffline
        ? 'You appear to be offline. Check your connection and try again.'
        : 'Unable to reach Loop right now. Please check your connection.',
      0,
      { isNetworkError: true }
    );
  }

  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  let data: unknown = null;
  try {
    data = isJson ? await res.json() : await res.text();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const retryAfterSec = parseRetryAfterSeconds(res.headers.get('retry-after'));
    const msg = sanitizeResponseMessage(data, res.status);

    // Single-flight redirect guard so concurrent 401s never emit duplicate alerts.
    if (
      res.status === 401 &&
      accessToken &&
      !path.startsWith('/api/auth/') &&
      !unauthorizedDispatched
    ) {
      unauthorizedDispatched = true;
      accessToken = null;
      onUnauthorizedHandler?.(msg);
    }

    throw new ApiError(msg, res.status, { retryAfterSec });
  }

  return data as T;
}
