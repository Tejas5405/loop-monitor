import React, { useState } from 'react';
import { Copy, ExternalLink, Eye, EyeOff, Moon, RefreshCw, Sun } from 'lucide-react';
import { apiFetch } from '../api';
import { ConnectedAccountsCard } from '../components/auth/ConnectedAccountsCard';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Input,
  PageHeader,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useToast,
} from '../components/ui';
import {
  classifyApiError,
  validateAccountFields,
  validatePasswordChangeFields,
} from '../utils/ux';
import type { User } from '../types';

interface SettingsPageProps {
  user: User;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onUserUpdated: (user: User) => void;
  onNavigate: (path: string) => void;
}

export function SettingsPage({
  user,
  theme,
  onToggleTheme,
  onUserUpdated,
  onNavigate,
}: SettingsPageProps) {
  const [fullName, setFullName] = useState(user.fullName);
  const [statusPageSlug, setStatusPageSlug] = useState(user.statusPageSlug);
  const [statusPageTitle, setStatusPageTitle] = useState(user.statusPageTitle);
  const [saving, setSaving] = useState(false);
  const [profileErr, setProfileErr] = useState<string | null>(null);
  const [profileFieldErrs, setProfileFieldErrs] = useState<Record<string, string>>({});

  const [revealSecret, setRevealSecret] = useState(false);
  const [copied, setCopied] = useState(false);
  const [rotateConfirmOpen, setRotateConfirmOpen] = useState(false);
  const [rotateErr, setRotateErr] = useState<string | null>(null);
  const [rotating, setRotating] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [pwFieldErrs, setPwFieldErrs] = useState<Record<string, string>>({});

  const { toast } = useToast();

  const quotaPct = Math.min(100, Math.round((user.monitorsUsed / Math.max(1, user.monitorQuota)) * 100));

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setProfileErr(null);

    const validation = validateAccountFields({ fullName, statusPageTitle, statusPageSlug });
    setProfileFieldErrs(validation);
    if (Object.keys(validation).length > 0) {
      const firstId = validation.fullName
        ? 'settings-fullname'
        : validation.statusPageTitle
          ? 'settings-status-title'
          : 'settings-status-slug';
      document.getElementById(firstId)?.focus();
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch<{ user: User }>('/api/account', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          statusPageSlug: statusPageSlug.trim(),
          statusPageTitle: statusPageTitle.trim(),
        }),
      });
      onUserUpdated(res.user);
      setStatusPageSlug(res.user.statusPageSlug);
      toast({
        title: 'Settings saved',
        description: 'Profile and status page settings updated.',
        variant: 'success',
      });
    } catch (err) {
      const classified = classifyApiError(err, { fallbackMessage: 'Unable to save settings.' });
      setProfileErr(classified.message);
      toast({ title: 'Save failed', description: classified.message, variant: 'error' });
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmRotateSecret() {
    if (rotating) return;
    setRotating(true);
    setRotateErr(null);
    try {
      const res = await apiFetch<{ user: User }>('/api/account/rotate-webhook-secret', {
        method: 'POST',
      });
      onUserUpdated(res.user);
      setRotateConfirmOpen(false);
      setRevealSecret(true);
      toast({
        title: 'Webhook secret rotated',
        description: 'Existing integrations must be updated with the new signing secret.',
        variant: 'warning',
      });
    } catch (err) {
      const classified = classifyApiError(err, {
        fallbackMessage: 'Unable to rotate webhook secret.',
      });
      setRotateErr(classified.message);
      toast({ title: 'Rotation failed', description: classified.message, variant: 'error' });
    } finally {
      setRotating(false);
    }
  }

  async function handleCopySecret() {
    if (!user.webhookSecret) return;
    try {
      await navigator.clipboard.writeText(user.webhookSecret);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      toast({ title: 'Secret copied to clipboard', variant: 'info' });
    } catch {
      toast({ title: 'Clipboard unavailable', description: 'Reveal the secret and copy manually.', variant: 'error' });
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pwSaving) return;
    setPwErr(null);

    const validation = validatePasswordChangeFields({ currentPassword, newPassword });
    setPwFieldErrs(validation);
    if (Object.keys(validation).length > 0) {
      document.getElementById(validation.currentPassword ? 'settings-pw-current' : 'settings-pw-new')?.focus();
      return;
    }

    setPwSaving(true);
    try {
      await apiFetch('/api/account/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setPwFieldErrs({});
      toast({
        title: 'Password updated',
        description: 'Your account password has been changed.',
        variant: 'success',
      });
    } catch (err) {
      const classified = classifyApiError(err, { fallbackMessage: 'Unable to update password.' });
      setPwErr(classified.message);
      toast({ title: 'Update failed', description: classified.message, variant: 'error' });
    } finally {
      setPwSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader
        title="Settings"
        description="Manage your account profile, sign-in methods, appearance, webhook integrations, and monitoring quota."
      />

      <Tabs defaultValue="account">
        <TabsList label="Settings categories">
          <TabsTrigger value="account">Account</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
          <TabsTrigger value="appearance">Appearance</TabsTrigger>
          <TabsTrigger value="integrations">Integrations</TabsTrigger>
          <TabsTrigger value="monitoring">Monitoring</TabsTrigger>
        </TabsList>

        {/* Account */}
        <TabsContent value="account">
          <Card>
            <CardHeader>
              <CardTitle>Profile &amp; public status page</CardTitle>
              <CardDescription>
                Control your display name and the public URL slug for your status page.
              </CardDescription>
            </CardHeader>
            <form onSubmit={handleSaveProfile} noValidate>
              <CardContent className="space-y-4">
                {profileErr ? (
                  <p role="alert" className="text-xs font-medium text-[var(--status-down)]">
                    {profileErr}
                  </p>
                ) : null}
                <Input
                  label="Email address"
                  type="email"
                  value={user.email}
                  disabled
                  helperText="Primary account email associated with your Loop workspace."
                />
                <Input
                  id="settings-fullname"
                  label="Full name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (profileFieldErrs.fullName) setProfileFieldErrs((p) => ({ ...p, fullName: '' }));
                  }}
                  error={profileFieldErrs.fullName || undefined}
                />
                <Input
                  id="settings-status-title"
                  label="Status page title"
                  type="text"
                  required
                  value={statusPageTitle}
                  onChange={(e) => {
                    setStatusPageTitle(e.target.value);
                    if (profileFieldErrs.statusPageTitle) {
                      setProfileFieldErrs((p) => ({ ...p, statusPageTitle: '' }));
                    }
                  }}
                  error={profileFieldErrs.statusPageTitle || undefined}
                />
                <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                  <Input
                    id="settings-status-slug"
                    label="Status page slug"
                    type="text"
                    required
                    value={statusPageSlug}
                    onChange={(e) => {
                      setStatusPageSlug(e.target.value);
                      if (profileFieldErrs.statusPageSlug) {
                        setProfileFieldErrs((p) => ({ ...p, statusPageSlug: '' }));
                      }
                    }}
                    error={profileFieldErrs.statusPageSlug || undefined}
                    helperText={`Public URL: /status/${statusPageSlug || 'your-slug'}`}
                    className="font-mono"
                    containerClassName="flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onNavigate(`/status/${user.statusPageSlug}`)}
                    className="shrink-0 sm:mb-[22px]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open page</span>
                  </Button>
                </div>
              </CardContent>
              <div className="flex items-center justify-end px-5 py-4 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)]/40 rounded-b-[var(--radius-lg)]">
                <Button type="submit" variant="primary" loading={saving}>
                  Save changes
                </Button>
              </div>
            </form>
          </Card>
        </TabsContent>

        {/* Security & Authentication */}
        <TabsContent value="security" className="space-y-6">
          <ConnectedAccountsCard user={user} theme={theme} onUserUpdated={onUserUpdated} />

          <Card>
            <CardHeader>
              <CardTitle>Change password</CardTitle>
              <CardDescription>
                Update the local password used to sign in with email and password.
              </CardDescription>
            </CardHeader>
            {user.hasPassword === false ? (
              <CardContent>
                <p className="text-sm text-[var(--text-muted)]">
                  This account currently signs in exclusively with Google and does not have a local password configured.
                </p>
              </CardContent>
            ) : (
              <form onSubmit={handleChangePassword} noValidate>
                <CardContent className="space-y-4">
                  {pwErr ? (
                    <p role="alert" className="text-xs font-medium text-[var(--status-down)]">
                      {pwErr}
                    </p>
                  ) : null}
                  <Input
                    id="settings-pw-current"
                    label="Current password"
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      if (pwFieldErrs.currentPassword) {
                        setPwFieldErrs((p) => ({ ...p, currentPassword: '' }));
                      }
                    }}
                    error={pwFieldErrs.currentPassword || undefined}
                    autoComplete="current-password"
                  />
                  <Input
                    id="settings-pw-new"
                    label="New password"
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (pwFieldErrs.newPassword) {
                        setPwFieldErrs((p) => ({ ...p, newPassword: '' }));
                      }
                    }}
                    error={pwFieldErrs.newPassword || undefined}
                    placeholder="At least 8 characters"
                    helperText="Use a unique passphrase of at least 8 characters."
                    autoComplete="new-password"
                  />
                </CardContent>
                <div className="flex items-center justify-end px-5 py-4 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)]/40 rounded-b-[var(--radius-lg)]">
                  <Button type="submit" variant="primary" loading={pwSaving}>
                    Update password
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </TabsContent>

        {/* Appearance */}
        <TabsContent value="appearance">
          <Card>
            <CardHeader>
              <CardTitle>Appearance</CardTitle>
              <CardDescription>
                Choose the color scheme for your Loop workspace. Preference is saved locally in this browser.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Current theme: {theme === 'dark' ? 'Dark' : 'Light'}
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Semantic design tokens maintain WCAG contrast in both modes.
                </p>
              </div>
              <Button variant="outline" onClick={onToggleTheme}>
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-4 h-4" aria-hidden="true" />
                    <span>Switch to light mode</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-4 h-4" aria-hidden="true" />
                    <span>Switch to dark mode</span>
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Integrations */}
        <TabsContent value="integrations">
          <Card>
            <CardHeader>
              <CardTitle>GitHub webhook signing secret</CardTitle>
              <CardDescription>
                Used to verify signed deployment events sent from your CI/CD pipelines to your workspace.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/60 p-3.5 text-xs text-[var(--text-secondary)] space-y-1">
                <p>
                  Each workspace uses its own unique signing secret (shown masked below) to authenticate release webhooks. Keep it private and rotate it anytime if compromised.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <code className="flex-1 min-w-[200px] min-h-10 px-3 flex items-center text-xs font-mono bg-[var(--surface-subtle)] border border-[var(--border-default)] rounded-[var(--radius-md)] overflow-x-auto text-[var(--text-primary)]">
                  {revealSecret ? user.webhookSecret || '—' : '••••••••••••••••••••••••••••••••'}
                </code>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setRevealSecret((v) => !v)}
                  aria-label={revealSecret ? 'Hide webhook secret' : 'Reveal webhook secret'}
                  title={revealSecret ? 'Hide secret' : 'Reveal secret'}
                >
                  {revealSecret ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </Button>
                <Button variant="outline" size="sm" onClick={() => void handleCopySecret()}>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={rotating}
                  onClick={() => {
                    setRotateErr(null);
                    setRotateConfirmOpen(true);
                  }}
                  className="text-[var(--status-degraded)] border-[var(--status-degraded-border)] hover:bg-[var(--status-degraded-bg)]"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Rotate</span>
                </Button>
              </div>

              <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between gap-4 text-xs">
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">Email alert delivery</p>
                  <p className="text-[var(--text-muted)] mt-0.5">
                    View email delivery status and retry alert history on the Notifications page.
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => onNavigate('/notifications')}>
                  Open Notifications
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Monitoring */}
        <TabsContent value="monitoring">
          <Card>
            <CardHeader>
              <CardTitle>Monitor quota &amp; usage</CardTitle>
              <CardDescription>
                Maximum number of active and paused HTTP monitors permitted for this account.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-[var(--text-primary)]">Monitors configured</span>
                <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {user.monitorsUsed} / {user.monitorQuota}
                </span>
              </div>
              <div
                className="h-2.5 w-full rounded-full bg-[var(--surface-subtle)] border border-[var(--border-subtle)] overflow-hidden"
                role="progressbar"
                aria-valuenow={user.monitorsUsed}
                aria-valuemin={0}
                aria-valuemax={user.monitorQuota}
                aria-label="Monitor quota usage"
              >
                <div
                  className={`h-full rounded-full transition-all duration-[var(--duration-base)] ${
                    quotaPct >= 90 ? 'bg-[var(--status-degraded-solid)]' : 'bg-[var(--brand-solid)]'
                  }`}
                  style={{ width: `${quotaPct}%` }}
                />
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                {Math.max(0, user.monitorQuota - user.monitorsUsed)} monitor slot
                {user.monitorQuota - user.monitorsUsed === 1 ? '' : 's'} remaining.
              </p>
              <div className="pt-2">
                <Button variant="outline" size="sm" onClick={() => onNavigate('/monitors')}>
                  Manage monitors
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={rotateConfirmOpen}
        onClose={() => {
          if (!rotating) setRotateConfirmOpen(false);
        }}
        onConfirm={() => void handleConfirmRotateSecret()}
        title="Rotate webhook secret?"
        description="Rotating generates a new HMAC-SHA256 signing secret and immediately invalidates the previous one."
        confirmLabel="Rotate secret"
        cancelLabel="Cancel"
        variant="warning"
        loading={rotating}
        error={rotateErr}
      >
        <p className="text-sm text-[var(--text-primary)]">
          Existing CI/CD and GitHub Actions integrations using your current secret will fail verification until you update them with the new secret.
        </p>
      </ConfirmDialog>
    </div>
  );
}
