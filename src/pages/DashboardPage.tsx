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
import { Plus, RefreshCw } from 'lucide-react';
import { ApiError, apiFetch } from '../api';
import {
  EmptyState,
  formatLatency,
  formatRelative,
  formatUptime,
  SkeletonRows,
  StatusLabel,
} from '../components/ui';
import type { DashboardPayload } from '../types';

interface DashboardPageProps {
  onNavigate: (path: string) => void;
  onRefreshUser: () => void;
  theme: 'light' | 'dark';
}

export function DashboardPage({ onNavigate, onRefreshUser, theme }: DashboardPageProps) {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [addingStarter, setAddingStarter] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setError(null);
    try {
      const payload = await apiFetch<DashboardPayload>('/api/dashboard');
      setData(payload);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
    const interval = setInterval(() => {
      void loadDashboard();
    }, 15000);
    return () => clearInterval(interval);
  }, [loadDashboard]);

  async function handleAddStarter() {
    setAddingStarter(true);
    setError(null);
    try {
      await apiFetch('/api/monitors/starter', { method: 'POST' });
      onRefreshUser();
      await loadDashboard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to add starter monitors.');
    } finally {
      setAddingStarter(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-48 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
        <SkeletonRows rows={5} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 rounded-lg text-sm text-red-700 dark:text-red-300">
        {error || 'Dashboard data unavailable.'}
      </div>
    );
  }

  const chartData = data.latencyBuckets
    .filter((b) => b.avgLatencyMs !== null)
    .map((b) => ({
      time: new Date(b.startMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      latency: b.avgLatencyMs,
      uptime: b.uptimePct,
    }));

  const gridStroke = theme === 'dark' ? '#1e293b' : '#e2e8f0';
  const tickColor = theme === 'dark' ? '#94a3b8' : '#64748b';

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Service health overview
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            All metrics are computed strictly from persisted outbound HTTP checks.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadDashboard()}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">24h Uptime</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {formatUptime(data.stats24h.uptimePct)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {data.stats24h.successfulChecks} / {data.stats24h.totalChecks} checks passed
          </p>
        </div>

        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Average Latency (24h)</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {formatLatency(data.stats24h.avgLatencyMs)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            p95 {formatLatency(data.stats24h.p95LatencyMs)}
          </p>
        </div>

        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Active Incidents</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              data.activeIncidentsCount > 0
                ? 'text-red-700 dark:text-red-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {data.activeIncidentsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {data.statusBreakdown.down} down · {data.statusBreakdown.degraded} degraded
          </p>
        </div>

        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Monitors Configured</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {data.monitorsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {data.statusBreakdown.up} up · quota {data.monitorsQuota}
          </p>
        </div>
      </div>

      {data.monitorsCount === 0 ? (
        <EmptyState
          title="No monitors configured yet"
          description="Register a website or API endpoint to start running real SSRF-safe HTTP health checks, or add two live public reference targets."
          action={
            <>
              <button
                type="button"
                onClick={() => onNavigate('/monitors/new')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors"
              >
                <Plus className="w-4 h-4" />
                Create monitor
              </button>
              <button
                type="button"
                disabled={addingStarter}
                onClick={() => void handleAddStarter()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors disabled:opacity-60"
              >
                {addingStarter ? 'Probing endpoints...' : 'Add starter public checks'}
              </button>
            </>
          }
        />
      ) : (
        <>
          {/* Response Time Chart */}
          <section className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Response time trend (24h)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Average latency across all recorded checks · 7d uptime {formatUptime(data.stats7d.uptimePct)} · 30d uptime {formatUptime(data.stats30d.uptimePct)}
                </p>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Worker last ran {formatRelative(data.worker.lastRunAt)}
              </span>
            </div>

            {chartData.length > 0 ? (
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="loopLatencyGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="time"
                      stroke={tickColor}
                      tick={{ fontSize: 11, fill: tickColor }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke={tickColor}
                      tick={{ fontSize: 11, fill: tickColor }}
                      tickLine={false}
                      axisLine={false}
                      unit="ms"
                      width={52}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
                        borderColor: theme === 'dark' ? '#334155' : '#cbd5e1',
                        borderRadius: '6px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="latency"
                      name="Avg Latency (ms)"
                      stroke="#2563eb"
                      strokeWidth={2}
                      dot={{ r: chartData.length < 3 ? 4 : 2, fill: '#2563eb', strokeWidth: 0 }}
                      activeDot={{ r: 5, fill: '#2563eb' }}
                      fillOpacity={1}
                      fill="url(#loopLatencyGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                Latency points will appear here once checks complete.
              </div>
            )}
          </section>

          {/* Monitors summary table */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Monitored services
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('/monitors')}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
              >
                View all
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="px-5 py-2.5">Service</th>
                    <th className="px-5 py-2.5">Status</th>
                    <th className="px-5 py-2.5 text-right">Last HTTP</th>
                    <th className="px-5 py-2.5 text-right">Latency</th>
                    <th className="px-5 py-2.5 text-right">Checked</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {data.monitors.map((m) => (
                    <tr
                      key={m.id}
                      onClick={() => onNavigate(`/monitors/${m.id}`)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                    >
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{m.name}</p>
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate max-w-[320px]">
                          {m.url}
                        </p>
                      </td>
                      <td className="px-5 py-3">
                        <StatusLabel status={m.currentStatus} enabled={m.enabled} />
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {m.lastStatusCode ?? '—'}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {formatLatency(m.lastLatencyMs)}
                      </td>
                      <td className="px-5 py-3 text-right text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {formatRelative(m.lastCheckedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Bottom Split: Recent Incidents + Deployments */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Recent incidents
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('/incidents')}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                >
                  View all
                </button>
              </div>
              {data.recentIncidents.length === 0 ? (
                <p className="px-5 py-8 text-sm text-slate-500 dark:text-slate-400 text-center">
                  No incidents recorded.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                  {data.recentIncidents.map((inc) => (
                    <li key={inc.id}>
                      <button
                        type="button"
                        onClick={() => onNavigate(`/incidents/${inc.id}`)}
                        className="w-full px-5 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {inc.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {inc.monitor_name} · {formatRelative(inc.started_at)}
                          </p>
                        </div>
                        <StatusLabel status={inc.status} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Recent deployments
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('/deployments')}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                >
                  View all
                </button>
              </div>
              {data.recentDeployments.length === 0 ? (
                <p className="px-5 py-8 text-sm text-slate-500 dark:text-slate-400 text-center">
                  No deployments recorded yet.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                  {data.recentDeployments.map((dep) => (
                    <li
                      key={dep.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {dep.app_name} <span className="font-mono text-xs text-slate-500">{dep.version}</span>
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {dep.environment} · <span className="font-mono">{dep.commit_sha.slice(0, 7)}</span> · {formatRelative(dep.deployed_at)}
                        </p>
                      </div>
                      <StatusLabel status={dep.result} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
