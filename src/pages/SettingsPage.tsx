import React, { useState } from 'react';
import { Copy, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { ApiError, apiFetch } from '../api';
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
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [revealSecret, setRevealSecret] = useState(false);
  const [copied, setCopied] = useState(false);
  const [rotating, setRotating] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const quotaPct = Math.min(100, Math.round((user.monitorsUsed / Math.max(1, user.monitorQuota)) * 100));

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setProfileMsg(null);
    setProfileErr(null);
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
      setProfileMsg('Settings saved.');
    } catch (err) {
      setProfileErr(err instanceof ApiError ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRotateSecret() {
    setRotating(true);
    try {
      const res = await apiFetch<{ user: User }>('/api/account/rotate-webhook-secret', {
        method: 'POST',
      });
      onUserUpdated(res.user);
    } finally {
      setRotating(false);
    }
  }

  async function handleCopySecret() {
    if (!user.webhookSecret) return;
    await navigator.clipboard.writeText(user.webhookSecret);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    setPwErr(null);
    try {
      await apiFetch('/api/account/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg('Password updated.');
    } catch (err) {
      setPwErr(err instanceof ApiError ? err.message : 'Unable to update password.');
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Account settings</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Configure your profile, public status page URL, webhook signing secret, and appearance.
        </p>
      </div>

      {/* Profile & Public Status Page */}
      <form
        onSubmit={handleSaveProfile}
        className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4"
      >
        <h2 className="text-base font-semibold">Workspace &amp; status page</h2>
        {profileMsg ? <p className="text-xs text-emerald-700 dark:text-emerald-400">{profileMsg}</p> : null}
        {profileErr ? <p className="text-xs text-red-700 dark:text-red-400">{profileErr}</p> : null}

        <div>
          <label htmlFor="set-name" className="block text-sm font-medium mb-1.5">Full name</label>
          <input
            id="set-name"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          />
        </div>
        <div>
          <label htmlFor="set-title" className="block text-sm font-medium mb-1.5">Status page title</label>
          <input
            id="set-title"
            type="text"
            required
            value={statusPageTitle}
            onChange={(e) => setStatusPageTitle(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          />
        </div>
        <div>
          <label htmlFor="set-slug" className="block text-sm font-medium mb-1.5">Status page slug</label>
          <div className="flex items-center gap-2">
            <input
              id="set-slug"
              type="text"
              required
              value={statusPageSlug}
              onChange={(e) => setStatusPageSlug(e.target.value)}
              className="flex-1 px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <button
              type="button"
              onClick={() => onNavigate(`/status/${user.statusPageSlug}`)}
              className="px-3 py-2 text-xs font-medium text-blue-700 dark:text-blue-400 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Open page
            </button>
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md"
          >
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      </form>

      {/* Quota & Appearance */}
      <section className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-5">
        <div>
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">Monitor quota</span>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {user.monitorsUsed} / {user.monitorQuota}
            </span>
          </div>
          <div className="mt-2 h-2 w-full bg-slate-200 dark:bg-slate-800 rounded overflow-hidden">
            <div className="h-full bg-blue-600 dark:bg-blue-500" style={{ width: `${quotaPct}%` }} />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Theme</p>
            <p className="text-xs text-slate-500">Current appearance: {theme === 'dark' ? 'Dark' : 'Light'}</p>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="px-3.5 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
          >
            Switch to {theme === 'dark' ? 'light' : 'dark'}
          </button>
        </div>
      </section>

      {/* Webhook secret */}
      <section className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
        <h2 className="text-base font-semibold">GitHub webhook signing secret</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Store this value in your repository&apos;s GitHub Actions secrets as <span className="font-mono">PULSE_WEBHOOK_SECRET</span>.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="flex-1 min-w-[200px] px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md overflow-x-auto">
            {revealSecret ? user.webhookSecret || '—' : '••••••••••••••••••••••••••••••••'}
          </code>
          <button
            type="button"
            onClick={() => setRevealSecret((v) => !v)}
            aria-label={revealSecret ? 'Hide webhook secret' : 'Reveal webhook secret'}
            className="p-2 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
          >
            {revealSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => void handleCopySecret()}
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
          >
            <Copy className="w-3.5 h-3.5" />
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            disabled={rotating}
            onClick={() => void handleRotateSecret()}
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-md"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${rotating ? 'animate-spin' : ''}`} />
            Rotate
          </button>
        </div>
      </section>

      {/* Change Password */}
      <form
        onSubmit={handleChangePassword}
        className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4"
      >
        <h2 className="text-base font-semibold">Change password</h2>
        {pwMsg ? <p className="text-xs text-emerald-700 dark:text-emerald-400">{pwMsg}</p> : null}
        {pwErr ? <p className="text-xs text-red-700 dark:text-red-400">{pwErr}</p> : null}
        <div>
          <label htmlFor="pw-current" className="block text-sm font-medium mb-1.5">Current password</label>
          <input
            id="pw-current"
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          />
        </div>
        <div>
          <label htmlFor="pw-new" className="block text-sm font-medium mb-1.5">New password</label>
          <input
            id="pw-new"
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="At least 8 characters"
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md"
          >
            Update password
          </button>
        </div>
      </form>
    </div>
  );
}
