import React, { useEffect, useState } from 'react';
import { Check, Eye, EyeOff, Info, Moon, Sun } from 'lucide-react';
import { apiFetch } from '../api';
import { AuthBrandPanel } from '../components/auth/AuthBrandPanel';
import { GoogleSignInButton } from '../components/auth/GoogleSignInButton';
import { Button, Input, LoopLogo, cn, useToast } from '../components/ui';
import { classifyApiError, validateAuthFields } from '../utils/ux';
import type { User } from '../types';

interface AuthPageProps {
  mode: 'login' | 'register';
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSuccess: (token: string, user: User, context?: { isRegister?: boolean; provider?: 'google' | 'password' }) => void;
  onNavigate: (path: string) => void;
}

export function AuthPage({
  mode,
  theme,
  onToggleTheme,
  onSuccess,
  onNavigate,
}: AuthPageProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [statusPageSlug, setStatusPageSlug] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { toast } = useToast();

  const isRegister = mode === 'register';
  const busy = submitting || googleSubmitting;

  // Clear transient errors and confirmPassword when switching between login and register
  useEffect(() => {
    setError(null);
    setInfoNotice(null);
    setFieldErrors({});
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  }, [mode]);

  const hasMinLength = password.length >= 8;
  const withinMaxLength = password.length <= 128;
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  function focusFirstAuthError(errors: Record<string, string>) {
    const order: Array<[string, string]> = [
      ['fullName', 'auth-fullname'],
      ['email', 'auth-email'],
      ['password', 'auth-password'],
      ['confirmPassword', 'auth-confirm-password'],
      ['statusPageSlug', 'auth-slug'],
    ];
    for (const [key, id] of order) {
      if (errors[key]) {
        document.getElementById(id)?.focus();
        break;
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setInfoNotice(null);

    const validation = validateAuthFields(mode, {
      fullName,
      email,
      password,
      confirmPassword,
      statusPageSlug,
    });
    setFieldErrors(validation);
    if (Object.keys(validation).length > 0) {
      focusFirstAuthError(validation);
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
      const body = isRegister
        ? {
            fullName: fullName.trim(),
            email: email.trim(),
            password,
            ...(statusPageSlug.trim() ? { statusPageSlug: statusPageSlug.trim() } : {}),
          }
        : {
            email: email.trim(),
            password,
          };

      const res = await apiFetch<{ token: string; user: User }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      onSuccess(res.token, res.user, { isRegister, provider: 'password' });
    } catch (err) {
      const classified = classifyApiError(err, {
        fallbackMessage: 'Unable to reach Loop right now. Please check your connection and try again.',
      });
      setError(classified.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleCredential(credential: string) {
    if (busy) return;
    setError(null);
    setGoogleSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/google', {
        method: 'POST',
        headers: { 'X-Requested-With': 'Loop' },
        body: JSON.stringify({ credential }),
      });
      onSuccess(res.token, res.user, { provider: 'google' });
    } catch (err) {
      const classified = classifyApiError(err, {
        fallbackMessage: 'Unable to complete Google sign-in right now. Please try again.',
      });
      setError(classified.message);
      toast({
        title: 'Google sign-in failed',
        description: classified.message,
        variant: 'error',
        dedupeKey: 'google-auth-error',
      });
    } finally {
      setGoogleSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-[minmax(420px,46%)_1fr] bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      <AuthBrandPanel onNavigate={onNavigate} />

      <div className="flex min-h-screen flex-col">
        {/* Top bar (logo visible on mobile/tablet; theme toggle always available) */}
        <header className="flex h-16 shrink-0 items-center justify-between px-4 sm:px-8">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-md)] font-display text-lg font-bold tracking-tight text-[var(--text-primary)] lg:invisible focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
          >
            <LoopLogo className="h-6 w-6 shrink-0" />
            <span>Loop</span>
          </button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onToggleTheme}
            className="h-10 w-10 p-0"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
        </header>

        <main id="main-content" tabIndex={-1} className="flex flex-1 items-center justify-center px-4 pb-8 pt-1 sm:px-8 focus:outline-none">
          <div className="w-full max-w-[440px]">
            <div className={cn(
              'rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] shadow-[var(--shadow-sm)]',
              isRegister ? 'p-5 sm:p-7' : 'p-6 sm:p-8'
            )}>
              <div className="space-y-1.5">
                <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                  {isRegister ? 'Start monitoring with Loop.' : 'Welcome back to Loop.'}
                </h1>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  {isRegister
                    ? 'Create your account and gain better visibility into the health of your services.'
                    : 'Sign in to monitor your services, track uptime and stay ahead of incidents.'}
                </p>
              </div>

              {error ? (
                <div
                  role="alert"
                  aria-live="polite"
                  className="mt-5 rounded-[var(--radius-md)] border border-[var(--status-down-border)] bg-[var(--status-down-bg)] px-3.5 py-2.5 text-sm leading-snug text-[var(--status-down)]"
                >
                  {error}
                </div>
              ) : infoNotice ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-5 flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-subtle)]/70 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-secondary)]"
                >
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  <span>{infoNotice}</span>
                </div>
              ) : null}

              {/* Google Sign-In option (uses official GIS widget when configured) */}
              <div className={isRegister ? 'mt-4' : 'mt-6'}>
                <GoogleSignInButton
                  mode={mode}
                  theme={theme}
                  disabled={busy}
                  showFallbackButton
                  onCredential={(credential) => void handleGoogleCredential(credential)}
                  onUnavailable={(msg) => {
                    setError(null);
                    setInfoNotice(msg);
                  }}
                  onError={(msg) => {
                    setInfoNotice(null);
                    setError(msg);
                    toast({
                      title: 'Google sign-in unavailable',
                      description: msg,
                      variant: 'error',
                      dedupeKey: 'google-auth-error',
                    });
                  }}
                />
                {googleSubmitting ? (
                  <p className="mt-2 text-center text-xs text-[var(--text-muted)]" aria-live="polite">
                    Verifying your Google sign-in…
                  </p>
                ) : null}
              </div>

              <div
                className={cn('relative flex items-center', isRegister ? 'my-4' : 'my-6')}
                role="separator"
                aria-label="or"
              >
                <div className="flex-1 border-t border-[var(--border-default)]" />
                <span className="px-3 text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  or
                </span>
                <div className="flex-1 border-t border-[var(--border-default)]" />
              </div>

              <form onSubmit={handleSubmit} className={isRegister ? 'space-y-3' : 'space-y-4'} noValidate>
                {isRegister ? (
                  <Input
                    id="auth-fullname"
                    label="Full name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (fieldErrors.fullName) setFieldErrors((p) => ({ ...p, fullName: '' }));
                    }}
                    error={fieldErrors.fullName || undefined}
                    placeholder="Alex Rivera"
                    autoComplete="name"
                    disabled={busy}
                  />
                ) : null}

                <Input
                  id="auth-email"
                  label="Work email"
                  type="email"
                  required
                  maxLength={255}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
                  }}
                  error={fieldErrors.email || undefined}
                  placeholder="you@company.com"
                  autoComplete="email"
                  disabled={busy}
                />

                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-password"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    Password
                    <span className="ml-0.5 text-[var(--status-down)]" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={isRegister ? 8 : 1}
                      maxLength={128}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: '' }));
                      }}
                      placeholder={isRegister ? 'At least 8 characters' : 'Enter your password'}
                      autoComplete={isRegister ? 'new-password' : 'current-password'}
                      disabled={busy}
                      aria-invalid={fieldErrors.password ? true : undefined}
                      aria-describedby={fieldErrors.password ? 'auth-password-error' : undefined}
                      className={cn(
                        'min-h-11 w-full rounded-[var(--radius-md)] border bg-[var(--surface-input)] pl-3.5 pr-11 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:bg-[var(--surface-elevated)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-60',
                        fieldErrors.password
                          ? 'border-[var(--status-down)]'
                          : 'border-[var(--border-default)] hover:border-[var(--border-strong)] focus:border-[var(--brand-primary)]'
                      )}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      disabled={busy}
                      className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-r-[var(--radius-md)] text-[var(--text-muted)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-ring)]"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.password ? (
                    <p id="auth-password-error" role="alert" className="text-xs font-medium text-[var(--status-down)]">
                      {fieldErrors.password}
                    </p>
                  ) : null}
                </div>

                {isRegister ? (
                  <>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="auth-confirm-password"
                        className="block text-sm font-medium text-[var(--text-primary)]"
                      >
                        Confirm password
                        <span className="ml-0.5 text-[var(--status-down)]" aria-hidden="true">
                          *
                        </span>
                      </label>
                      <div className="relative">
                        <input
                          id="auth-confirm-password"
                          type={showConfirmPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          maxLength={128}
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            if (fieldErrors.confirmPassword) {
                              setFieldErrors((p) => ({ ...p, confirmPassword: '' }));
                            }
                          }}
                          placeholder="Re-enter your password"
                          autoComplete="new-password"
                          disabled={busy}
                          aria-invalid={
                            Boolean(fieldErrors.confirmPassword) ||
                            (confirmPassword.length > 0 && !passwordsMatch)
                          }
                          aria-describedby={
                            fieldErrors.confirmPassword ? 'auth-confirm-password-error' : undefined
                          }
                          className={cn(
                            'min-h-11 w-full rounded-[var(--radius-md)] border bg-[var(--surface-input)] pl-3.5 pr-11 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:bg-[var(--surface-elevated)] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-60',
                            fieldErrors.confirmPassword || (confirmPassword.length > 0 && !passwordsMatch)
                              ? 'border-[var(--status-down)]'
                              : 'border-[var(--border-default)] hover:border-[var(--border-strong)] focus:border-[var(--brand-primary)]'
                          )}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((v) => !v)}
                          disabled={busy}
                          className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-r-[var(--radius-md)] text-[var(--text-muted)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-ring)]"
                          aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {fieldErrors.confirmPassword ? (
                        <p id="auth-confirm-password-error" role="alert" className="text-xs font-medium text-[var(--status-down)]">
                          {fieldErrors.confirmPassword}
                        </p>
                      ) : null}
                    </div>

                    {/* Password requirements matching backend schema (min 8, max 128) */}
                    <ul
                      aria-label="Password requirements"
                      className="grid grid-cols-1 gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2.5 text-xs sm:grid-cols-2"
                    >
                      <li
                        className={cn(
                          'flex items-center gap-1.5',
                          hasMinLength ? 'text-[var(--status-up)]' : 'text-[var(--text-muted)]'
                        )}
                      >
                        <Check
                          className={cn('h-3.5 w-3.5 shrink-0', !hasMinLength && 'opacity-40')}
                          aria-hidden="true"
                        />
                        At least 8 characters
                      </li>
                      <li
                        className={cn(
                          'flex items-center gap-1.5',
                          passwordsMatch ? 'text-[var(--status-up)]' : 'text-[var(--text-muted)]'
                        )}
                      >
                        <Check
                          className={cn('h-3.5 w-3.5 shrink-0', !passwordsMatch && 'opacity-40')}
                          aria-hidden="true"
                        />
                        Passwords match
                      </li>
                      {!withinMaxLength ? (
                        <li className="col-span-full text-[var(--status-down)]">
                          Maximum 128 characters
                        </li>
                      ) : null}
                    </ul>

                    <Input
                      id="auth-slug"
                      label="Status page slug (optional)"
                      type="text"
                      maxLength={48}
                      value={statusPageSlug}
                      onChange={(e) => {
                        setStatusPageSlug(e.target.value);
                        if (fieldErrors.statusPageSlug) {
                          setFieldErrors((p) => ({ ...p, statusPageSlug: '' }));
                        }
                      }}
                      error={fieldErrors.statusPageSlug || undefined}
                      placeholder="acme-platform"
                      className="font-mono"
                      disabled={busy}
                    />
                  </>
                ) : null}

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={submitting}
                  disabled={googleSubmitting}
                  className="mt-2 w-full"
                >
                  {isRegister
                    ? submitting
                      ? 'Creating account…'
                      : 'Create account'
                    : submitting
                      ? 'Signing in…'
                      : 'Sign in'}
                </Button>
              </form>

              <p className={cn('text-center text-sm text-[var(--text-secondary)]', isRegister ? 'mt-4' : 'mt-6')}>
                {isRegister ? 'Already have an account? ' : 'New to Loop? '}
                <button
                  type="button"
                  onClick={() => onNavigate(isRegister ? '/login' : '/register')}
                  className="min-h-8 font-medium text-[var(--brand-primary)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                >
                  {isRegister ? 'Sign in' : 'Create an account'}
                </button>
              </p>
            </div>

            <p className="mt-4 text-center text-xs text-[var(--text-muted)]">
              Session tokens remain in memory and expire automatically after 24 hours.
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
