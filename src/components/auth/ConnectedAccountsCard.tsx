import { useCallback, useEffect, useState } from 'react';
import { KeyRound } from 'lucide-react';
import { apiFetch } from '../../api';
import { classifyApiError } from '../../utils/ux';
import type { ConnectedAccountsResponse, LinkedIdentity, User } from '../../types';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  StatusLabel,
  formatDateTime,
  useToast,
} from '../ui';
import { GoogleLogo, GoogleSignInButton } from './GoogleSignInButton';

interface ConnectedAccountsCardProps {
  user: User;
  theme: 'light' | 'dark';
  onUserUpdated: (user: User) => void;
}

export function ConnectedAccountsCard({
  user,
  theme,
  onUserUpdated,
}: ConnectedAccountsCardProps) {
  const [hasPassword, setHasPassword] = useState<boolean>(user.hasPassword ?? true);
  const [identities, setIdentities] = useState<LinkedIdentity[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [unlinkOpen, setUnlinkOpen] = useState(false);
  const [unlinkError, setUnlinkError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  const loadIdentities = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<ConnectedAccountsResponse>('/api/account/identities');
      setHasPassword(res.hasPassword);
      setIdentities(res.identities);
      setError(null);
    } catch (err) {
      const classified = classifyApiError(err, {
        fallbackMessage: 'Unable to load connected accounts.',
      });
      setError(classified.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadIdentities();
  }, [loadIdentities]);

  const googleIdentity = identities.find((item) => item.provider === 'google');

  async function handleLinkGoogle(credential: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await apiFetch<ConnectedAccountsResponse & { user?: User }>(
        '/api/account/identities/google',
        {
          method: 'POST',
          headers: { 'X-Requested-With': 'Loop' },
          body: JSON.stringify({ credential }),
        }
      );
      setHasPassword(res.hasPassword);
      setIdentities(res.identities);
      if (res.user) onUserUpdated(res.user);
      setMessage('Google account linked successfully.');
      toast({
        title: 'Google account linked',
        description: 'You can now sign in with either Google or your password.',
        variant: 'success',
      });
    } catch (err) {
      const classified = classifyApiError(err, {
        fallbackMessage: 'Unable to link Google account.',
      });
      setError(classified.message);
      toast({ title: 'Could not link Google account', description: classified.message, variant: 'error' });
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmUnlinkGoogle() {
    if (!hasPassword) {
      setUnlinkError('Google is your only usable sign-in method and cannot be unlinked.');
      return;
    }
    setBusy(true);
    setUnlinkError(null);
    setError(null);
    setMessage(null);
    try {
      const res = await apiFetch<ConnectedAccountsResponse & { user?: User }>(
        '/api/account/identities/google',
        {
          method: 'DELETE',
          headers: { 'X-Requested-With': 'Loop' },
        }
      );
      setHasPassword(res.hasPassword);
      setIdentities(res.identities);
      if (res.user) onUserUpdated(res.user);
      setUnlinkOpen(false);
      setMessage('Google account unlinked.');
      toast({
        title: 'Google account unlinked',
        description: 'Sign in with your email and password going forward.',
        variant: 'info',
      });
    } catch (err) {
      const classified = classifyApiError(err, {
        fallbackMessage: 'Unable to unlink Google account.',
      });
      setUnlinkError(classified.message);
      toast({ title: 'Unlink failed', description: classified.message, variant: 'error' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Connected sign-in methods</CardTitle>
        <CardDescription>
          Manage how you sign in to Loop. Accounts are never merged automatically by email address.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {message ? (
          <p
            role="status"
            className="rounded-[var(--radius-md)] border border-[var(--status-up-border)] bg-[var(--status-up-bg)] px-3 py-2 text-xs text-[var(--status-up)]"
          >
            {message}
          </p>
        ) : null}
        {error ? (
          <p
            role="alert"
            className="rounded-[var(--radius-md)] border border-[var(--status-down-border)] bg-[var(--status-down-bg)] px-3 py-2 text-xs text-[var(--status-down)]"
          >
            {error}
          </p>
        ) : null}

        <div className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-md)] border border-[var(--border-default)]">
          {/* Email & Password row */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <KeyRound className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--text-primary)]">Email &amp; password</p>
                <p className="truncate text-xs text-[var(--text-muted)]">{user.email}</p>
              </div>
            </div>
            <StatusLabel status={hasPassword ? 'up' : 'paused'} label={hasPassword ? 'Active' : 'Not set'} />
          </div>

          {/* Google row */}
          <div className="space-y-3 px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <GoogleLogo className="h-4 w-4 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--text-primary)]">Google account</p>
                  {loading ? (
                    <p className="text-xs text-[var(--text-muted)]">Checking link status…</p>
                  ) : googleIdentity ? (
                    <p className="truncate text-xs text-[var(--text-muted)]">
                      {googleIdentity.providerEmail} · Linked {formatDateTime(googleIdentity.createdAt)}
                    </p>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)]">Not connected to this account</p>
                  )}
                </div>
              </div>

              {googleIdentity ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy || !hasPassword}
                  onClick={() => {
                    setUnlinkError(null);
                    setUnlinkOpen(true);
                  }}
                  title={
                    !hasPassword
                      ? 'Google is your only sign-in method and cannot be unlinked.'
                      : undefined
                  }
                >
                  Unlink
                </Button>
              ) : null}
            </div>

            {googleIdentity && !hasPassword ? (
              <p className="text-xs text-[var(--text-muted)]">
                Google is currently your only sign-in method, so it cannot be unlinked.
              </p>
            ) : null}

            {!loading && !googleIdentity ? (
              <div className="max-w-sm">
                <GoogleSignInButton
                  mode="link"
                  theme={theme}
                  disabled={busy}
                  onCredential={(credential) => void handleLinkGoogle(credential)}
                  onError={(msg) => {
                    setError(msg);
                    toast({ title: 'Google link error', description: msg, variant: 'error' });
                  }}
                />
              </div>
            ) : null}
          </div>
        </div>
      </CardContent>

      <ConfirmDialog
        open={unlinkOpen}
        onClose={() => {
          if (!busy) setUnlinkOpen(false);
        }}
        onConfirm={() => void handleConfirmUnlinkGoogle()}
        title="Unlink Google account?"
        description="You will no longer be able to sign in with Google unless you explicitly link it again."
        confirmLabel="Unlink Google"
        cancelLabel="Cancel"
        variant="destructive"
        loading={busy}
        error={unlinkError}
      >
        <p className="text-sm text-[var(--text-primary)]">
          Your existing email and password sign-in (
          <span className="font-medium">{user.email}</span>) will remain active so you keep full access to your Loop workspace.
        </p>
      </ConfirmDialog>
    </Card>
  );
}
