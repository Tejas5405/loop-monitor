import { useEffect, useRef, useState } from 'react';
import { Info, Loader2 } from 'lucide-react';
import { apiFetch } from '../../api';
import type { GoogleAuthConfigResponse } from '../../types';

export function GoogleLogo({ className = 'h-4 w-4 shrink-0' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

interface GoogleCredentialResponse {
  credential?: string;
  select_by?: string;
}

interface GoogleAccountsId {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    cancel_on_tap_outside?: boolean;
    context?: 'signin' | 'signup' | 'use';
    ux_mode?: 'popup';
    auto_select?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      logo_alignment?: 'left' | 'center';
      width?: number;
    }
  ) => void;
  cancel: () => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

let gisScriptPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Sign-In is unavailable in this environment.'));
  }
  if (window.google?.accounts?.id) {
    return Promise.resolve();
  }
  if (gisScriptPromise) {
    return gisScriptPromise;
  }

  gisScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      if (existing.dataset.loaded === 'true' && window.google?.accounts?.id) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gisScriptPromise = null;
          reject(new Error('Unable to load Google Sign-In. Check your network connection or content blocker.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      if (window.google?.accounts?.id) {
        resolve();
      } else {
        gisScriptPromise = null;
        reject(new Error('Google Sign-In initialized without expected API.'));
      }
    };
    script.onerror = () => {
      gisScriptPromise = null;
      reject(new Error('Unable to load Google Sign-In. Check your network connection or content blocker.'));
    };
    document.head.appendChild(script);
  });

  return gisScriptPromise;
}

export interface GoogleSignInButtonProps {
  mode: 'login' | 'register' | 'link';
  theme: 'light' | 'dark';
  disabled?: boolean;
  hideUnconfiguredNotice?: boolean;
  showFallbackButton?: boolean;
  onConfigStateChange?: (state: 'loading' | 'configured' | 'unconfigured' | 'error') => void;
  onCredential: (credential: string) => void;
  onUnavailable?: (message: string) => void;
  onError: (message: string) => void;
}

/**
 * Renders the official Google Identity Services (GIS) button using
 * `google.accounts.id.renderButton()`. When no Google Web Client ID is configured,
 * shows either an honest configuration notice or an explicit disabled-auth button
 * with the Google mark that informs the user without simulating sign-in.
 */
export function GoogleSignInButton({
  mode,
  theme,
  disabled = false,
  hideUnconfiguredNotice = false,
  showFallbackButton = false,
  onConfigStateChange,
  onCredential,
  onUnavailable,
  onError,
}: GoogleSignInButtonProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const credentialHandlerRef = useRef(onCredential);
  const unavailableHandlerRef = useRef(onUnavailable);
  const errorHandlerRef = useRef(onError);
  const stateHandlerRef = useRef(onConfigStateChange);
  credentialHandlerRef.current = onCredential;
  unavailableHandlerRef.current = onUnavailable;
  errorHandlerRef.current = onError;
  stateHandlerRef.current = onConfigStateChange;

  const [clientId, setClientId] = useState<string | null>(null);
  const [configState, setConfigState] = useState<'loading' | 'configured' | 'unconfigured' | 'error'>('loading');
  const [scriptReady, setScriptReady] = useState(false);

  useEffect(() => {
    stateHandlerRef.current?.(configState);
  }, [configState]);

  // Resolve public Web Client ID from backend runtime config, falling back to Vite env
  useEffect(() => {
    let cancelled = false;
    const envClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '';

    async function loadConfig() {
      try {
        const res = await apiFetch<GoogleAuthConfigResponse>('/api/auth/google/config');
        if (cancelled) return;
        const resolved = res.clientId?.trim() || envClientId || null;
        setClientId(resolved);
        setConfigState(resolved ? 'configured' : 'unconfigured');
      } catch {
        if (cancelled) return;
        if (envClientId) {
          setClientId(envClientId);
          setConfigState('configured');
        } else {
          setClientId(null);
          setConfigState('unconfigured');
        }
      }
    }

    void loadConfig();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load GIS script only when configured
  useEffect(() => {
    if (configState !== 'configured' || !clientId) return;
    let cancelled = false;

    loadGoogleIdentityScript()
      .then(() => {
        if (!cancelled) setScriptReady(true);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setConfigState('error');
          errorHandlerRef.current(
            err instanceof Error ? err.message : 'Unable to load Google Sign-In.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [configState, clientId]);

  // Render official GIS button when script is ready or theme/mode changes
  useEffect(() => {
    if (configState !== 'configured' || !scriptReady || !clientId || !containerRef.current) {
      return;
    }

    const googleId = window.google?.accounts?.id;
    if (!googleId) return;

    const host = containerRef.current;
    host.replaceChildren();

    const containerWidth = host.parentElement?.clientWidth || 340;
    const buttonWidth = Math.max(220, Math.min(400, Math.floor(containerWidth)));

    googleId.initialize({
      client_id: clientId,
      ux_mode: 'popup',
      auto_select: false,
      cancel_on_tap_outside: true,
      context: mode === 'register' ? 'signup' : mode === 'link' ? 'use' : 'signin',
      callback: (response) => {
        if (!response.credential) {
          errorHandlerRef.current('Google sign-in was cancelled or returned no credential.');
          return;
        }
        credentialHandlerRef.current(response.credential);
      },
    });

    googleId.renderButton(host, {
      type: 'standard',
      theme: theme === 'dark' ? 'filled_black' : 'outline',
      size: 'large',
      text: mode === 'register' ? 'signup_with' : mode === 'link' ? 'continue_with' : 'signin_with',
      shape: 'rectangular',
      logo_alignment: 'left',
      width: buttonWidth,
    });

    return () => {
      googleId.cancel();
    };
  }, [clientId, configState, mode, scriptReady, theme]);

  const buttonLabel =
    mode === 'register'
      ? 'Sign up with Google'
      : mode === 'link'
        ? 'Continue with Google'
        : 'Sign in with Google';

  if (configState === 'loading') {
    if (showFallbackButton) {
      return (
        <button
          type="button"
          disabled
          className="flex h-10 w-full items-center justify-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-4 text-sm font-medium text-[var(--text-muted)] opacity-75"
          aria-live="polite"
        >
          <GoogleLogo className="h-[18px] w-[18px] shrink-0" />
          <span>{buttonLabel}</span>
        </button>
      );
    }
    if (hideUnconfiguredNotice) return null;
    return (
      <div
        className="flex h-10 w-full items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-subtle)] text-xs text-[var(--text-muted)]"
        aria-live="polite"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        Checking sign-in options…
      </div>
    );
  }

  if (configState === 'unconfigured') {
    if (showFallbackButton) {
      return (
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            const msg =
              'Google Sign-In is unavailable in this preview workspace. Please continue with your email and password.';
            if (unavailableHandlerRef.current) {
              unavailableHandlerRef.current(msg);
            } else {
              errorHandlerRef.current(msg);
            }
          }}
          className="flex h-10 w-full items-center justify-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-elevated)] px-4 text-sm font-medium text-[var(--text-primary)] shadow-[var(--shadow-xs)] transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-subtle)]/60 disabled:pointer-events-none disabled:opacity-60 cursor-pointer"
        >
          <GoogleLogo className="h-[18px] w-[18px] shrink-0" />
          <span>{buttonLabel}</span>
        </button>
      );
    }
    if (hideUnconfiguredNotice) return null;
    return (
      <div
        className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]"
        role="note"
      >
        <GoogleLogo className="mt-0.5 h-4 w-4 shrink-0" />
        <p className="leading-relaxed">
          <span className="font-medium text-[var(--text-primary)]">Google Sign-In is unavailable</span>{' '}
          in this environment. Continue with your email and password.
        </p>
      </div>
    );
  }

  if (configState === 'error') {
    return (
      <div
        className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--status-degraded-border)] bg-[var(--status-degraded-bg)] px-3.5 py-2.5 text-xs text-[var(--status-degraded)]"
        role="status"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p className="leading-relaxed">
          Google Sign-In could not be loaded right now. You can continue using your email and password.
        </p>
      </div>
    );
  }

  return (
    <div
      className={
        disabled
          ? 'pointer-events-none flex min-h-10 w-full justify-center opacity-60'
          : 'flex min-h-10 w-full justify-center'
      }
      aria-busy={disabled || !scriptReady}
    >
      <div ref={containerRef} className="flex w-full justify-center overflow-hidden" />
    </div>
  );
}
