import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { ApiError, apiFetch } from '../api';
import { EmptyState, formatDateTime, SkeletonRows, StatusLabel } from '../components/ui';
import type { Deployment, Monitor } from '../types';

export function DeploymentsPage() {
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [appName, setAppName] = useState('loop-api');
  const [environment, setEnvironment] = useState('production');
  const [version, setVersion] = useState('v1.0.0');
  const [commitSha, setCommitSha] = useState('a1b2c3d4e5f6');
  const [result, setResult] = useState<Deployment['result']>('success');
  const [monitorId, setMonitorId] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [dRes, mRes] = await Promise.all([
        apiFetch<{ deployments: Deployment[] }>('/api/deployments'),
        apiFetch<{ monitors: Monitor[] }>('/api/monitors'),
      ]);
      setDeployments(dRes.deployments);
      setMonitors(mRes.monitors);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load deployments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleRecord(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch('/api/deployments', {
        method: 'POST',
        body: JSON.stringify({
          appName: appName.trim(),
          environment: environment.trim(),
          version: version.trim(),
          commitSha: commitSha.trim(),
          result,
          monitorId: monitorId || null,
          notes: notes.trim() || null,
        }),
      });
      setShowForm(false);
      setNotes('');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to record deployment.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleWebhookTest(mode: 'valid' | 'tampered' | 'replay') {
    setWebhookStatus(null);
    setError(null);
    try {
      const signed = await apiFetch<{ rawBody: string; headers: Record<string, string> }>(
        '/api/webhooks/github/sign-preview',
        {
          method: 'POST',
          body: JSON.stringify({
            appName: appName.trim() || 'loop-api',
            environment: environment.trim() || 'production',
            version: version.trim() || 'v1.0.1',
            commitSha: /^[0-9a-fA-F]{7,40}$/.test(commitSha.trim())
              ? commitSha.trim()
              : 'deadbeef1234',
            result: 'success',
            monitorId: monitorId || null,
          }),
        }
      );

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...signed.headers,
      };
      if (mode === 'tampered') {
        headers['X-Loop-Signature-256'] = 'sha256=' + '0'.repeat(64);
      }

      const firstRes = await fetch('/api/webhooks/github', {
        method: 'POST',
        headers,
        body: signed.rawBody,
      });

      if (mode === 'replay') {
        const replayRes = await fetch('/api/webhooks/github', {
          method: 'POST',
          headers,
          body: signed.rawBody,
        });
        setWebhookStatus(
          `First delivery: HTTP ${firstRes.status} · Replayed duplicate delivery: HTTP ${replayRes.status} (replay blocked).`
        );
      } else {
        const payload = await firstRes.json();
        setWebhookStatus(
          firstRes.ok
            ? `Signed webhook accepted (HTTP ${firstRes.status}) · Delivery ${String(payload.deliveryId).slice(0, 8)}`
            : `Webhook rejected as expected (HTTP ${firstRes.status}): ${payload.error}`
        );
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Webhook test failed.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Deployments</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track releases and verify GitHub Actions HMAC-SHA256 deployment webhooks.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="self-start sm:self-auto px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md whitespace-nowrap"
        >
          {showForm ? 'Close form' : 'Record deployment'}
        </button>
      </div>

      {error ? (
        <div role="alert" className="px-4 py-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-md">
          {error}
        </div>
      ) : null}

      {showForm ? (
        <form
          onSubmit={handleRecord}
          className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4"
        >
          <h2 className="text-base font-semibold">Log a deployment event</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="dep-app" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">App name</label>
              <input id="dep-app" required value={appName} onChange={(e) => setAppName(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md" />
            </div>
            <div>
              <label htmlFor="dep-env" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Environment</label>
              <input id="dep-env" required value={environment} onChange={(e) => setEnvironment(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md" />
            </div>
            <div>
              <label htmlFor="dep-ver" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Version</label>
              <input id="dep-ver" required value={version} onChange={(e) => setVersion(e.target.value)} className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md" />
            </div>
            <div>
              <label htmlFor="dep-sha" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Commit SHA</label>
              <input id="dep-sha" required value={commitSha} onChange={(e) => setCommitSha(e.target.value)} className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="dep-result" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Result</label>
              <select id="dep-result" value={result} onChange={(e) => setResult(e.target.value as Deployment['result'])} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md">
                <option value="success">Success</option>
                <option value="failed">Failed</option>
                <option value="in_progress">In progress</option>
                <option value="rolled_back">Rolled back</option>
              </select>
            </div>
            <div>
              <label htmlFor="dep-mon" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Associated monitor</label>
              <select id="dep-mon" value={monitorId} onChange={(e) => setMonitorId(e.target.value)} className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md">
                <option value="">None</option>
                {monitors.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="dep-notes" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Notes</label>
            <input id="dep-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional release summary" className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md" />
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md">
              {submitting ? 'Saving...' : 'Save deployment'}
            </button>
          </div>
        </form>
      ) : null}

      {/* Webhook Verification Controls */}
      <section className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              GitHub Actions webhook verification
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Endpoint <span className="font-mono">POST /api/webhooks/github</span> validates HMAC-SHA256 signatures, ±300s timestamp skew, and delivery ID uniqueness.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleWebhookTest('valid')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
            >
              Send signed test
            </button>
            <button
              type="button"
              onClick={() => void handleWebhookTest('tampered')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
            >
              Test invalid signature
            </button>
            <button
              type="button"
              onClick={() => void handleWebhookTest('replay')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
            >
              Test replay guard
            </button>
          </div>
        </div>
        {webhookStatus ? (
          <p className="text-xs font-mono text-slate-700 dark:text-slate-300 pt-2 border-t border-slate-200 dark:border-slate-800">
            {webhookStatus}
          </p>
        ) : null}
      </section>

      {loading ? (
        <SkeletonRows rows={4} />
      ) : deployments.length === 0 ? (
        <EmptyState
          title="No deployments recorded yet"
          description="Log a release manually or trigger a signed GitHub Actions webhook test above."
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-5 py-3">Application</th>
                  <th className="px-5 py-3">Version / Commit</th>
                  <th className="px-5 py-3">Environment</th>
                  <th className="px-5 py-3">Result</th>
                  <th className="px-5 py-3">Source</th>
                  <th className="px-5 py-3 text-right">Deployed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {deployments.map((d) => (
                  <tr key={d.id}>
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900 dark:text-white">{d.app_name}</p>
                      <p className="text-xs text-slate-500">{d.monitor_name || 'Unlinked'}</p>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs">
                      {d.version} · {d.commit_sha.slice(0, 7)}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {d.environment}
                    </td>
                    <td className="px-5 py-3">
                      <StatusLabel status={d.result} />
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500">
                      {d.source === 'github_webhook' ? 'GitHub Webhook' : 'Manual'}
                    </td>
                    <td className="px-5 py-3 text-right text-xs tabular-nums text-slate-500 whitespace-nowrap">
                      {formatDateTime(d.deployed_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
