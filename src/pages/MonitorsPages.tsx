import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowLeft, Pause, Play, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { ApiError, apiFetch } from '../api';
import {
  AvailabilityStrip,
  EmptyState,
  formatDateTime,
  formatLatency,
  formatRelative,
  formatUptime,
  SkeletonRows,
  StatusLabel,
} from '../components/ui';
import type {
  AvailabilityBucket,
  CheckResult,
  Deployment,
  Incident,
  Monitor,
  UptimeWindowStats,
} from '../types';

export function MonitorsListPage({
  onNavigate,
  onRefreshUser,
}: {
  onNavigate: (path: string) => void;
  onRefreshUser: () => void;
}) {
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'up' | 'down' | 'paused'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<{ monitors: Monitor[] }>('/api/monitors');
      setMonitors(res.monitors);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load monitors.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleToggleEnabled(m: Monitor) {
    setBusyId(m.id);
    try {
      await apiFetch(`/api/monitors/${m.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !m.enabled }),
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update monitor.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCheckNow(m: Monitor) {
    setBusyId(m.id);
    try {
      await apiFetch(`/api/monitors/${m.id}/check`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Check failed.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(m: Monitor) {
    setBusyId(m.id);
    try {
      await apiFetch(`/api/monitors/${m.id}`, { method: 'DELETE' });
      onRefreshUser();
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed.');
    } finally {
      setBusyId(null);
    }
  }

  const filtered = monitors.filter((m) => {
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || m.name.toLowerCase().includes(q) || m.url.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (statusFilter === 'up') return m.enabled && m.currentStatus === 'up';
    if (statusFilter === 'down') return m.enabled && (m.currentStatus === 'down' || m.currentStatus === 'degraded');
    if (statusFilter === 'paused') return !m.enabled;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Monitors</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage HTTP, HTTPS, website, and REST API health checks.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/monitors/new')}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New monitor
        </button>
      </div>

      {error ? (
        <div role="alert" className="px-4 py-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-md">
          {error}
        </div>
      ) : null}

      {/* Search & segmented filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search monitors by name or URL..."
          aria-label="Search monitors"
          className="w-full sm:w-80 px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
        />

        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-md self-start sm:self-auto" role="tablist" aria-label="Filter monitors">
          {([
            ['all', 'All'],
            ['up', 'Operational'],
            ['down', 'Issues'],
            ['paused', 'Paused'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={statusFilter === key}
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                statusFilter === key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <SkeletonRows rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={monitors.length === 0 ? 'No monitors yet' : 'No matching monitors'}
          description={
            monitors.length === 0
              ? 'Create your first monitor to begin recording uptime, latency, and incident history.'
              : 'Adjust your search query or status filter to view other monitors.'
          }
          action={
            monitors.length === 0 ? (
              <button
                type="button"
                onClick={() => onNavigate('/monitors/new')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md"
              >
                <Plus className="w-4 h-4" />
                Create monitor
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-5 py-3">Monitor</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">24h Uptime</th>
                  <th className="px-5 py-3 text-right">Avg Latency</th>
                  <th className="px-5 py-3 text-right">Interval</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/monitors/${m.id}`)}
                        className="text-left group"
                      >
                        <p className="font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400">
                          {m.name}
                        </p>
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate max-w-[280px]">
                          {m.httpMethod} · {m.url}
                        </p>
                      </button>
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusLabel status={m.currentStatus} enabled={m.enabled} />
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      {formatUptime(m.uptime24hPct)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      {formatLatency(m.avgLatency24hMs)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {m.intervalSec}s
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() => void handleCheckNow(m)}
                          aria-label={`Check ${m.name} now`}
                          title="Run check now"
                          className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded disabled:opacity-50"
                        >
                          <RefreshCw className={`w-4 h-4 ${busyId === m.id ? 'animate-spin' : ''}`} />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() => void handleToggleEnabled(m)}
                          aria-label={m.enabled ? `Pause ${m.name}` : `Resume ${m.name}`}
                          title={m.enabled ? 'Pause monitor' : 'Resume monitor'}
                          className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded disabled:opacity-50"
                        >
                          {m.enabled ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() => void handleDelete(m)}
                          aria-label={`Delete ${m.name}`}
                          title="Delete monitor"
                          className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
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

export function CreateMonitorPage({
  onNavigate,
  onRefreshUser,
}: {
  onNavigate: (path: string) => void;
  onRefreshUser: () => void;
}) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [serviceType, setServiceType] = useState<'website' | 'api' | 'http' | 'https'>('https');
  const [httpMethod, setHttpMethod] = useState<'GET' | 'HEAD'>('GET');
  const [intervalSec, setIntervalSec] = useState(60);
  const [timeoutMs, setTimeoutMs] = useState(8000);
  const [expectedMin, setExpectedMin] = useState(200);
  const [expectedMax, setExpectedMax] = useState(299);
  const [failureThreshold, setFailureThreshold] = useState(2);
  const [isPublic, setIsPublic] = useState(true);

  const [validating, setValidating] = useState(false);
  const [validationFeedback, setValidationFeedback] = useState<{
    valid: boolean;
    message: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleValidateUrl() {
    if (!url.trim()) return;
    setValidating(true);
    setValidationFeedback(null);
    try {
      const res = await apiFetch<{
        valid: boolean;
        reason?: string;
        normalizedUrl?: string;
        resolvedCount?: number;
      }>('/api/monitors/validate-url', {
        method: 'POST',
        body: JSON.stringify({ url: url.trim() }),
      });
      if (res.valid) {
        setValidationFeedback({
          valid: true,
          message: `Safe public destination verified (${res.resolvedCount} DNS record${res.resolvedCount === 1 ? '' : 's'} checked).`,
        });
      } else {
        setValidationFeedback({
          valid: false,
          message: res.reason || 'URL blocked by outbound safety policy.',
        });
      }
    } catch (err) {
      setValidationFeedback({
        valid: false,
        message: err instanceof ApiError ? err.message : 'Validation request failed.',
      });
    } finally {
      setValidating(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ monitor: Monitor }>('/api/monitors', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          url: url.trim(),
          serviceType,
          httpMethod,
          intervalSec: Number(intervalSec),
          timeoutMs: Number(timeoutMs),
          expectedStatusMin: Number(expectedMin),
          expectedStatusMax: Number(expectedMax),
          failureThreshold: Number(failureThreshold),
          enabled: true,
          isPublic,
        }),
      });
      onRefreshUser();
      onNavigate(`/monitors/${res.monitor.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create monitor.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <button
          type="button"
          onClick={() => onNavigate('/monitors')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white mb-3"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to monitors
        </button>
        <h1 className="font-display text-2xl font-bold tracking-tight">Create monitor</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Loop runs an immediate health check after saving and validates every target against private and internal IP ranges.
        </p>
      </div>

      {error ? (
        <div role="alert" className="px-4 py-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-md">
          {error}
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-5"
      >
        <div>
          <label htmlFor="mon-name" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Monitor name
          </label>
          <input
            id="mon-name"
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Production API"
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          />
        </div>

        <div>
          <label htmlFor="mon-url" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Target URL
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="mon-url"
              type="url"
              required
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setValidationFeedback(null);
              }}
              placeholder="https://example.com/health"
              className="flex-1 px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
            <button
              type="button"
              disabled={validating || !url.trim()}
              onClick={() => void handleValidateUrl()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md disabled:opacity-50 whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {validating ? 'Checking...' : 'Verify target safety'}
            </button>
          </div>
          {validationFeedback ? (
            <p
              className={`mt-2 text-xs ${
                validationFeedback.valid
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {validationFeedback.message}
            </p>
          ) : (
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Only public http:// and https:// endpoints on ports 80 and 443 are permitted.
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="mon-type" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Service type
            </label>
            <select
              id="mon-type"
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value as 'website' | 'api' | 'http' | 'https')}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            >
              <option value="https">HTTPS Service</option>
              <option value="http">HTTP Service</option>
              <option value="website">Website</option>
              <option value="api">REST API</option>
            </select>
          </div>

          <div>
            <label htmlFor="mon-method" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              HTTP method
            </label>
            <select
              id="mon-method"
              value={httpMethod}
              onChange={(e) => setHttpMethod(e.target.value as 'GET' | 'HEAD')}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            >
              <option value="GET">GET</option>
              <option value="HEAD">HEAD</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="mon-interval" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Interval (sec)
            </label>
            <input
              id="mon-interval"
              type="number"
              min={30}
              max={3600}
              value={intervalSec}
              onChange={(e) => setIntervalSec(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
          </div>
          <div>
            <label htmlFor="mon-timeout" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Timeout (ms)
            </label>
            <input
              id="mon-timeout"
              type="number"
              min={1000}
              max={15000}
              step={500}
              value={timeoutMs}
              onChange={(e) => setTimeoutMs(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
          </div>
          <div>
            <label htmlFor="mon-threshold" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Failure threshold
            </label>
            <input
              id="mon-threshold"
              type="number"
              min={1}
              max={10}
              value={failureThreshold}
              onChange={(e) => setFailureThreshold(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="mon-min" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Expected status min
            </label>
            <input
              id="mon-min"
              type="number"
              min={100}
              max={599}
              value={expectedMin}
              onChange={(e) => setExpectedMin(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
          </div>
          <div>
            <label htmlFor="mon-max" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Expected status max
            </label>
            <input
              id="mon-max"
              type="number"
              min={100}
              max={599}
              value={expectedMax}
              onChange={(e) => setExpectedMax(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
          </div>
        </div>

        <label className="flex items-start gap-3 pt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600"
          />
          <div>
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Show on public status page
            </span>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Only service name, status, uptime percentages, and incident dates are exposed publicly.
            </p>
          </div>
        </label>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/monitors')}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-md"
          >
            {submitting ? 'Creating & checking...' : 'Create monitor'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface MonitorDetailPayload {
  monitor: Monitor;
  stats: {
    day: UptimeWindowStats;
    week: UptimeWindowStats;
    month: UptimeWindowStats;
  };
  availabilityBuckets24h: AvailabilityBucket[];
  checks: CheckResult[];
  incidents: Incident[];
  deployments: Deployment[];
}

export function MonitorDetailPage({
  monitorId,
  theme,
  onNavigate,
  onRefreshUser,
}: {
  monitorId: string;
  theme: 'light' | 'dark';
  onNavigate: (path: string) => void;
  onRefreshUser: () => void;
}) {
  const [data, setData] = useState<MonitorDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const payload = await apiFetch<MonitorDetailPayload>(`/api/monitors/${monitorId}`);
      setData(payload);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load monitor details.');
    } finally {
      setLoading(false);
    }
  }, [monitorId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCheckNow() {
    setBusy(true);
    try {
      await apiFetch(`/api/monitors/${monitorId}/check`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Check failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle() {
    if (!data) return;
    setBusy(true);
    try {
      await apiFetch(`/api/monitors/${monitorId}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !data.monitor.enabled }),
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setBusy(true);
    try {
      await apiFetch(`/api/monitors/${monitorId}`, { method: 'DELETE' });
      onRefreshUser();
      onNavigate('/monitors');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed.');
      setBusy(false);
    }
  }

  if (loading) return <SkeletonRows rows={6} />;
  if (error || !data) {
    return (
      <div className="p-6 border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 rounded-lg text-sm text-red-700 dark:text-red-300">
        {error || 'Monitor not found.'}
      </div>
    );
  }

  const { monitor, stats, checks, incidents, deployments } = data;
  const chartPoints = [...checks]
    .reverse()
    .map((c) => ({
      time: new Date(c.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      latency: c.latencyMs,
    }));

  const gridStroke = theme === 'dark' ? '#1e293b' : '#e2e8f0';
  const tickColor = theme === 'dark' ? '#94a3b8' : '#64748b';

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('/monitors')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to monitors
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-bold tracking-tight">{monitor.name}</h1>
            <StatusLabel status={monitor.currentStatus} enabled={monitor.enabled} />
          </div>
          <p className="mt-1 text-xs font-mono text-slate-500 dark:text-slate-400 break-all">
            {monitor.httpMethod} {monitor.url} · every {monitor.intervalSec}s · timeout {monitor.timeoutMs}ms · expect {monitor.expectedStatusMin}–{monitor.expectedStatusMax}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCheckNow()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-md whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            Check now
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleToggle()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md whitespace-nowrap"
          >
            {monitor.enabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {monitor.enabled ? 'Pause' : 'Resume'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDelete()}
            aria-label="Delete monitor"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>
      </div>

      {/* Uptime windows */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <p className="text-xs text-slate-500 dark:text-slate-400">24h Uptime</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{formatUptime(stats.day.uptimePct)}</p>
          <p className="text-xs text-slate-500 tabular-nums">{stats.day.totalChecks} checks</p>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <p className="text-xs text-slate-500 dark:text-slate-400">7d Uptime</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{formatUptime(stats.week.uptimePct)}</p>
          <p className="text-xs text-slate-500 tabular-nums">{stats.week.totalChecks} checks</p>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <p className="text-xs text-slate-500 dark:text-slate-400">30d Uptime</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{formatUptime(stats.month.uptimePct)}</p>
          <p className="text-xs text-slate-500 tabular-nums">{stats.month.totalChecks} checks</p>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <p className="text-xs text-slate-500 dark:text-slate-400">Latency (min / avg / max)</p>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums">{formatLatency(stats.day.avgLatencyMs)}</p>
          <p className="text-xs font-mono text-slate-500 tabular-nums">
            {formatLatency(stats.day.minLatencyMs)} / {formatLatency(stats.day.maxLatencyMs)}
          </p>
        </div>
      </div>

      {/* Availability strip + latency chart */}
      <section className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-6">
        <div>
          <h2 className="text-sm font-semibold mb-3">24-hour availability</h2>
          <AvailabilityStrip buckets={data.availabilityBuckets24h} heightClass="h-7" />
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
            <span>24h ago</span>
            <span>Gray bars indicate no recorded check data</span>
            <span>Now</span>
          </div>
        </div>

        <div>
          <h2 className="text-sm font-semibold mb-3">Response time history</h2>
          {chartPoints.length > 0 ? (
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartPoints} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="monLatencyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="time" stroke={tickColor} tick={{ fontSize: 11, fill: tickColor }} tickLine={false} axisLine={false} />
                  <YAxis stroke={tickColor} tick={{ fontSize: 11, fill: tickColor }} tickLine={false} axisLine={false} unit="ms" width={52} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
                      borderColor: theme === 'dark' ? '#334155' : '#cbd5e1',
                      borderRadius: '6px',
                      fontSize: '12px',
                    }}
                  />
                  <Area type="monotone" dataKey="latency" name="Latency (ms)" stroke="#2563eb" strokeWidth={2} fillOpacity={1} fill="url(#monLatencyGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-slate-500 py-8 text-center">No check samples recorded yet.</p>
          )}
        </div>
      </section>

      {/* Check History Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold">Recent HTTP checks</h2>
        </div>
        {checks.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500 text-center">No checks recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-5 py-2.5">Timestamp</th>
                  <th className="px-5 py-2.5">Result</th>
                  <th className="px-5 py-2.5 text-right">HTTP</th>
                  <th className="px-5 py-2.5 text-right">Latency</th>
                  <th className="px-5 py-2.5">Resolved IP</th>
                  <th className="px-5 py-2.5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {checks.slice(0, 25).map((c) => (
                  <tr key={c.id}>
                    <td className="px-5 py-2.5 text-xs tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-400">
                      {formatDateTime(c.checkedAt)}
                    </td>
                    <td className="px-5 py-2.5">
                      <StatusLabel status={c.ok ? 'up' : 'down'} />
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-xs tabular-nums">
                      {c.statusCode ?? '—'}
                    </td>
                    <td className="px-5 py-2.5 text-right font-mono text-xs tabular-nums">
                      {formatLatency(c.latencyMs)}
                    </td>
                    <td className="px-5 py-2.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {c.resolvedIp ?? '—'}
                    </td>
                    <td className="px-5 py-2.5 text-xs text-slate-600 dark:text-slate-400 max-w-[260px] truncate">
                      {c.errorMessage || (c.redirectCount > 0 ? `${c.redirectCount} redirect(s)` : 'OK')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Related incidents and deployments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold">Incidents</h2>
          </div>
          {incidents.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500 text-center">No incidents for this monitor.</p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {incidents.map((inc) => (
                <li key={inc.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/incidents/${inc.id}`)}
                    className="w-full px-5 py-3 text-left flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{inc.title}</p>
                      <p className="text-xs text-slate-500 tabular-nums">{formatRelative(inc.started_at)}</p>
                    </div>
                    <StatusLabel status={inc.status} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold">Linked deployments</h2>
          </div>
          {deployments.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500 text-center">No deployments linked to this monitor.</p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {deployments.map((d) => (
                <li key={d.id} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">
                      {d.version} · <span className="font-mono text-xs text-slate-500">{d.commit_sha.slice(0, 7)}</span>
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">{d.environment} · {formatRelative(d.deployed_at)}</p>
                  </div>
                  <StatusLabel status={d.result} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
