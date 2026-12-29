import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Search,
} from 'lucide-react';
import { apiFetch } from '../api';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DetailPageSkeleton,
  EmptyState,
  ErrorPanel,
  formatDateTime,
  formatDuration,
  formatLatency,
  Input,
  PageHeader,
  SkeletonRows,
  StatusLabel,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsList,
  TabsTrigger,
  useToast,
} from '../components/ui';
import {
  buildListFilterSearch,
  classifyApiError,
  parseListFilterParams,
} from '../utils/ux';
import type { CheckResult, Deployment, Incident } from '../types';

type IncidentFilter = 'all' | 'active' | 'acknowledged' | 'resolved';
const INCIDENT_FILTERS: readonly IncidentFilter[] = ['all', 'active', 'acknowledged', 'resolved'];

export function IncidentsListPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const initialFilters = useMemo(
    () =>
      parseListFilterParams<IncidentFilter>(
        typeof window !== 'undefined' ? window.location.search : '',
        {
          allowedStatuses: INCIDENT_FILTERS,
          defaultStatus: 'all',
        }
      ),
    []
  );
  const [filter, setFilter] = useState<IncidentFilter>(initialFilters.status);
  const [search, setSearch] = useState(initialFilters.q);
  const [loading, setLoading] = useState(true);
  const [errorObj, setErrorObj] = useState<unknown>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nextSearch = buildListFilterSearch(
      { q: search, status: filter },
      { status: 'all' }
    );
    const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
    if (nextUrl !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [search, filter]);

  const load = useCallback(async () => {
    setErrorObj(null);
    setLoading(true);
    try {
      // Backend maps status=active to active+acknowledged; fetch all once for accurate per-status tabs.
      const res = await apiFetch<{ incidents: Incident[] }>('/api/incidents?status=all');
      setIncidents(res.incidents);
    } catch (err) {
      setErrorObj(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(
    () => ({
      all: incidents.length,
      active: incidents.filter((i) => i.status === 'active').length,
      acknowledged: incidents.filter((i) => i.status === 'acknowledged').length,
      resolved: incidents.filter((i) => i.status === 'resolved').length,
    }),
    [incidents]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return incidents.filter((inc) => {
      if (filter !== 'all' && inc.status !== filter) return false;
      if (!q) return true;
      return (
        inc.title.toLowerCase().includes(q) ||
        inc.summary.toLowerCase().includes(q) ||
        (inc.monitor_name || '').toLowerCase().includes(q)
      );
    });
  }, [incidents, filter, search]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Incidents"
        description="Automated failure detections triggered after consecutive failed health checks."
      />

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search incidents by title or monitor..."
          aria-label="Search incidents"
          leadingIcon={<Search className="w-4 h-4" />}
          containerClassName="lg:flex-1 lg:max-w-sm"
        />

        <Tabs
          value={filter}
          onValueChange={(next) => setFilter(next as IncidentFilter)}
          fullWidth={false}
          className="shrink-0"
        >
          <TabsList label="Filter incidents by status">
            <TabsTrigger value="all">
              All <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">{counts.all}</span>
            </TabsTrigger>
            <TabsTrigger value="active">
              Active <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">{counts.active}</span>
            </TabsTrigger>
            <TabsTrigger value="acknowledged">
              Acknowledged{' '}
              <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">{counts.acknowledged}</span>
            </TabsTrigger>
            <TabsTrigger value="resolved">
              Resolved{' '}
              <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">{counts.resolved}</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {errorObj ? (
        <ErrorPanel apiError={errorObj} onRetry={() => void load()} />
      ) : null}

      {loading ? (
        <SkeletonRows rows={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<AlertTriangle className="w-5 h-5" aria-hidden="true" />}
          title={incidents.length === 0 ? 'No incidents recorded' : 'No matching incidents'}
          description={
            incidents.length === 0
              ? 'When a monitor crosses its consecutive failure threshold, Loop opens an incident here and prevents duplicates.'
              : filter === 'active'
                ? 'All monitored services are currently free of active unacknowledged incidents.'
                : 'Adjust your search query or status filter to view other incidents.'
          }
          action={
            incidents.length > 0 ? (
              <Button
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setFilter('all');
                }}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Incident</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead align="right">Duration</TableHead>
                  <TableHead align="right">Failures</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((inc) => (
                  <TableRow
                    key={inc.id}
                    onClick={() => onNavigate(`/incidents/${inc.id}`)}
                    className="cursor-pointer"
                  >
                    <TableCell>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onNavigate(`/incidents/${inc.id}`);
                        }}
                        className="text-left group cursor-pointer max-w-[380px]"
                      >
                        <p className="font-semibold text-[var(--text-primary)] group-hover:text-[var(--brand-primary)] transition-colors truncate">
                          {inc.title}
                        </p>
                        <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                          {inc.monitor_name} · {inc.summary}
                        </p>
                      </button>
                    </TableCell>
                    <TableCell>
                      <StatusLabel status={inc.status} />
                    </TableCell>
                    <TableCell className="text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                      {formatDateTime(inc.started_at)}
                    </TableCell>
                    <TableCell numeric>{formatDuration(inc.resolution_duration_sec)}</TableCell>
                    <TableCell numeric>{inc.trigger_failures}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="md:hidden space-y-3">
            {filtered.map((inc) => (
              <Card key={inc.id}>
                <button
                  type="button"
                  onClick={() => onNavigate(`/incidents/${inc.id}`)}
                  className="w-full p-4 text-left space-y-2 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[var(--text-primary)]">
                        {inc.title}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                        {inc.monitor_name}
                      </p>
                    </div>
                    <StatusLabel status={inc.status} />
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{inc.summary}</p>
                  <div className="flex items-center justify-between text-xs text-[var(--text-muted)] pt-2 border-t border-[var(--border-subtle)] tabular-nums">
                    <span>{formatDateTime(inc.started_at)}</span>
                    <span className="font-mono">
                      {formatDuration(inc.resolution_duration_sec)} · {inc.trigger_failures} fail{inc.trigger_failures === 1 ? '' : 's'}
                    </span>
                  </div>
                </button>
              </Card>
            ))}
          </div>
        </>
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
  const [errorObj, setErrorObj] = useState<unknown>(null);
  const { toast } = useToast();

  const load = useCallback(async () => {
    setErrorObj(null);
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
      setErrorObj(err);
    } finally {
      setLoading(false);
    }
  }, [incidentId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAction(action: 'acknowledge' | 'resolve') {
    if (updating) return;
    setUpdating(true);
    setErrorObj(null);
    try {
      await apiFetch(`/api/incidents/${incidentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ action, resolutionNote: note.trim() || undefined }),
      });
      await load();
      toast({
        title: action === 'acknowledge' ? 'Incident acknowledged' : 'Incident resolved',
        description:
          action === 'acknowledge'
            ? 'Status updated to acknowledged.'
            : 'Incident marked as resolved and duration recorded.',
        variant: 'success',
      });
    } catch (err) {
      setErrorObj(err);
      const classified = classifyApiError(err, { fallbackMessage: 'Update failed.' });
      toast({ title: 'Incident action failed', description: classified.message, variant: 'error' });
    } finally {
      setUpdating(false);
    }
  }

  if (loading) return <DetailPageSkeleton />;
  if (errorObj && !incident) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={() => onNavigate('/incidents')}>
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to incidents
        </Button>
        <ErrorPanel apiError={errorObj} onRetry={() => void load()} />
      </div>
    );
  }
  if (!incident) return null;

  const timelineSteps = [
    {
      label: 'Incident opened',
      time: formatDateTime(incident.started_at),
      detail: `Triggered after ${incident.trigger_failures} consecutive failed check${incident.trigger_failures === 1 ? '' : 's'}.`,
      icon: AlertTriangle,
      tone: 'text-[var(--status-down)]',
      active: true,
    },
    {
      label: 'Acknowledged',
      time: incident.acknowledged_at ? formatDateTime(incident.acknowledged_at) : 'Not acknowledged',
      detail: incident.acknowledged_at ? 'Investigation started.' : 'Awaiting acknowledgement.',
      icon: Clock,
      tone: incident.acknowledged_at ? 'text-[var(--status-degraded)]' : 'text-[var(--text-muted)]',
      active: Boolean(incident.acknowledged_at),
    },
    {
      label: 'Resolved',
      time: incident.resolved_at ? formatDateTime(incident.resolved_at) : 'Ongoing',
      detail: incident.resolved_at
        ? `Total duration: ${formatDuration(incident.resolution_duration_sec)}.`
        : 'Service has not been marked resolved yet.',
      icon: CheckCircle2,
      tone: incident.resolved_at ? 'text-[var(--status-up)]' : 'text-[var(--text-muted)]',
      active: Boolean(incident.resolved_at),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-[var(--border-subtle)] space-y-2">
        <button
          type="button"
          onClick={() => onNavigate('/incidents')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to incidents</span>
        </button>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {incident.title}
          </h1>
          <StatusLabel status={incident.status} />
        </div>
        <p className="text-sm text-[var(--text-muted)]">{incident.summary}</p>
        {incident.monitor_name ? (
          <button
            type="button"
            onClick={() => onNavigate(`/monitors/${incident.monitor_id}`)}
            className="text-xs font-medium text-[var(--brand-primary)] hover:underline cursor-pointer"
          >
            View monitor: {incident.monitor_name}
          </button>
        ) : null}
      </div>

      {errorObj ? <ErrorPanel apiError={errorObj} /> : null}

      {/* Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Started</p>
          <p className="mt-1.5 text-sm font-mono font-semibold tabular-nums text-[var(--text-primary)]">
            {formatDateTime(incident.started_at)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Acknowledged</p>
          <p className="mt-1.5 text-sm font-mono font-semibold tabular-nums text-[var(--text-primary)]">
            {formatDateTime(incident.acknowledged_at)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Resolution duration</p>
          <p className="mt-1.5 text-sm font-mono font-semibold tabular-nums text-[var(--text-primary)]">
            {formatDuration(incident.resolution_duration_sec)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Trigger failures</p>
          <p className="mt-1.5 text-sm font-mono font-semibold tabular-nums text-[var(--text-primary)]">
            {incident.trigger_failures}
          </p>
        </Card>
      </div>

      {/* Incident Timeline */}
      <Card>
        <CardHeader>
          <CardTitle>Incident timeline</CardTitle>
          <CardDescription>Lifecycle events recorded for this incident</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="space-y-4">
            {timelineSteps.map((step, idx) => {
              const Icon = step.icon;
              return (
                <li key={step.label} className="flex items-start gap-3">
                  <div className="flex flex-col items-center">
                    <Icon
                      className={`w-5 h-5 shrink-0 mt-0.5 ${step.tone}`}
                      aria-hidden="true"
                    />
                    {idx < timelineSteps.length - 1 ? (
                      <div className="w-px h-8 bg-[var(--border-subtle)] mt-1" aria-hidden="true" />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1 pb-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        {step.label}
                      </p>
                      <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                        {step.time}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">{step.detail}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </CardContent>
      </Card>

      {/* Investigation / Resolution Actions */}
      {incident.status !== 'resolved' ? (
        <Card>
          <CardHeader>
            <CardTitle>Update incident status</CardTitle>
            <CardDescription>
              Acknowledge to record investigation or resolve with an optional root-cause note.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label
                htmlFor="inc-note"
                className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
              >
                Investigation or resolution note
              </label>
              <textarea
                id="inc-note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Record root cause or mitigation steps..."
                className="w-full px-3.5 py-2.5 text-sm rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-input)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] hover:border-[var(--border-strong)] focus:bg-[var(--surface-elevated)] focus:border-[var(--brand-primary)] transition-colors"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {incident.status === 'active' ? (
                <Button
                  variant="outline"
                  loading={updating}
                  onClick={() => void handleAction('acknowledge')}
                >
                  Acknowledge
                </Button>
              ) : null}
              <Button
                variant="primary"
                loading={updating}
                onClick={() => void handleAction('resolve')}
              >
                Mark resolved
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : incident.resolution_note ? (
        <Card className="p-5">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            Resolution note
          </p>
          <p className="mt-2 text-sm text-[var(--text-primary)] whitespace-pre-wrap">
            {incident.resolution_note}
          </p>
        </Card>
      ) : null}

      {/* Correlated checks & Nearby deployments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Correlated check results</CardTitle>
            <CardDescription>Probes recorded ±15 minutes around this incident</CardDescription>
          </CardHeader>
          {relatedChecks.length === 0 ? (
            <div className="px-5 py-8 text-sm text-[var(--text-muted)] text-center">
              No check samples in this window.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {relatedChecks.slice(0, 15).map((c) => (
                <li
                  key={c.id}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    {formatDateTime(c.checkedAt)}
                  </span>
                  <StatusLabel status={c.ok ? 'up' : 'down'} />
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {c.statusCode ?? 'ERR'} · {formatLatency(c.latencyMs)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Nearby deployments</CardTitle>
            <CardDescription>Releases linked to this monitor near the incident window</CardDescription>
          </CardHeader>
          {relatedDeployments.length === 0 ? (
            <div className="px-5 py-8 text-sm text-[var(--text-muted)] text-center">
              No deployments linked near this incident.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {relatedDeployments.map((d) => (
                <li key={d.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--text-primary)] truncate">
                      {d.app_name} {d.version}
                    </p>
                    <p className="font-mono text-[var(--text-muted)] mt-0.5">
                      {d.environment} · {d.commit_sha.slice(0, 7)}
                    </p>
                  </div>
                  <StatusLabel status={d.result} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
