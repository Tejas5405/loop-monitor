import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { ApiError, apiFetch } from '../api';
import {
  EmptyState,
  formatDateTime,
  formatDuration,
  formatLatency,
  SkeletonRows,
  StatusLabel,
} from '../components/ui';
import type { CheckResult, Deployment, Incident } from '../types';

export function IncidentsListPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [filter, setFilter] = useState<'all' | 'active' | 'resolved'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ incidents: Incident[] }>(`/api/incidents?status=${filter}`);
      setIncidents(res.incidents);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load incidents.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Incidents</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Automated failure detection triggered after consecutive failed health checks.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-md self-start sm:self-auto" role="tablist">
          {([
            ['all', 'All'],
            ['active', 'Active'],
            ['resolved', 'Resolved'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                filter === key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div role="alert" className="px-4 py-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-md">
          {error}
        </div>
      ) : null}

      {loading ? (
        <SkeletonRows rows={4} />
      ) : incidents.length === 0 ? (
        <EmptyState
          title="No incidents recorded"
          description={
            filter === 'active'
              ? 'All monitored services are currently free of active incidents.'
              : 'When a monitor crosses its consecutive failure threshold, Loop opens an incident here and prevents duplicates.'
          }
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-5 py-3">Incident</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Started</th>
                  <th className="px-5 py-3 text-right">Duration</th>
                  <th className="px-5 py-3 text-right">Failures</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {incidents.map((inc) => (
                  <tr
                    key={inc.id}
                    onClick={() => onNavigate(`/incidents/${inc.id}`)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900 dark:text-white">{inc.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[340px]">
                        {inc.monitor_name} · {inc.summary}
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusLabel status={inc.status} />
                    </td>
                    <td className="px-5 py-3.5 text-xs tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatDateTime(inc.started_at)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      {formatDuration(inc.resolution_duration_sec)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      {inc.trigger_failures}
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

export function IncidentDetailPage({
  incidentId,
  onNavigate,
}: {
  incidentId: string;
  onNavigate: (path: string) => void;
}) {
  const [incident, setIncident] = useState<Incident | null>(null);
  const [relatedChecks, setRelatedChecks] = useState<CheckResult[]>([]);
  const [relatedDeployments, setRelatedDeployments] = useState<Deployment[]>([]);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<{
        incident: Incident;
        relatedChecks: CheckResult[];
        relatedDeployments: Deployment[];
      }>(`/api/incidents/${incidentId}`);
      setIncident(res.incident);
      setRelatedChecks(res.relatedChecks);
      setRelatedDeployments(res.relatedDeployments);
      setNote(res.incident.resolution_note || '');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load incident.');
    } finally {
      setLoading(false);
    }
  }, [incidentId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAction(action: 'acknowledge' | 'resolve') {
    setUpdating(true);
    try {
      await apiFetch(`/api/incidents/${incidentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ action, resolutionNote: note.trim() || undefined }),
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Update failed.');
    } finally {
      setUpdating(false);
    }
  }

  if (loading) return <SkeletonRows rows={5} />;
  if (error || !incident) {
    return (
      <div className="p-6 border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 rounded-lg text-sm text-red-700 dark:text-red-300">
        {error || 'Incident not found.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <button
          type="button"
          onClick={() => onNavigate('/incidents')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white mb-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to incidents
        </button>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-2xl font-bold tracking-tight">{incident.title}</h1>
          <StatusLabel status={incident.status} />
        </div>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{incident.summary}</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <p className="text-xs text-slate-500">Started</p>
          <p className="mt-1 text-sm font-mono tabular-nums">{formatDateTime(incident.started_at)}</p>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <p className="text-xs text-slate-500">Resolved</p>
          <p className="mt-1 text-sm font-mono tabular-nums">{formatDateTime(incident.resolved_at)}</p>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <p className="text-xs text-slate-500">Resolution duration</p>
          <p className="mt-1 text-sm font-mono tabular-nums">{formatDuration(incident.resolution_duration_sec)}</p>
        </div>
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <p className="text-xs text-slate-500">Trigger failures</p>
          <p className="mt-1 text-sm font-mono tabular-nums">{incident.trigger_failures}</p>
        </div>
      </div>

      {incident.status !== 'resolved' ? (
        <section className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
          <label htmlFor="inc-note" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Investigation or resolution note
          </label>
          <textarea
            id="inc-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Record root cause or mitigation steps..."
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          />
          <div className="flex items-center gap-2">
            {incident.status === 'active' ? (
              <button
                type="button"
                disabled={updating}
                onClick={() => void handleAction('acknowledge')}
                className="px-4 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/50 rounded-md"
              >
                Acknowledge
              </button>
            ) : null}
            <button
              type="button"
              disabled={updating}
              onClick={() => void handleAction('resolve')}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md"
            >
              Mark resolved
            </button>
          </div>
        </section>
      ) : incident.resolution_note ? (
        <section className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <p className="text-xs font-medium text-slate-500">Resolution note</p>
          <p className="mt-1 text-sm text-slate-800 dark:text-slate-200">{incident.resolution_note}</p>
        </section>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold">Correlated check results</h2>
          </div>
          {relatedChecks.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500 text-center">No check samples in this window.</p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {relatedChecks.slice(0, 15).map((c) => (
                <li key={c.id} className="px-5 py-2.5 flex items-center justify-between gap-4 text-xs">
                  <span className="font-mono tabular-nums text-slate-500">{formatDateTime(c.checkedAt)}</span>
                  <StatusLabel status={c.ok ? 'up' : 'down'} />
                  <span className="font-mono tabular-nums">{c.statusCode ?? 'ERR'} · {formatLatency(c.latencyMs)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold">Nearby deployments</h2>
          </div>
          {relatedDeployments.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500 text-center">No deployments linked near this incident.</p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {relatedDeployments.map((d) => (
                <li key={d.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{d.app_name} {d.version}</p>
                    <p className="font-mono text-slate-500">{d.environment} · {d.commit_sha.slice(0, 7)}</p>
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
