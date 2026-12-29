import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../api';
import {
  AvailabilityStrip,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CHART_THEME,
  Checkbox,
  ConfirmDialog,
  DetailPageSkeleton,
  Dialog,
  EmptyState,
  ErrorPanel,
  formatDateTime,
  formatLatency,
  formatRelative,
  formatUptime,
  Input,
  PageHeader,
  Select,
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
  getMonitorHealthState,
  parseListFilterParams,
  validateMonitorFields,
} from '../utils/ux';
import type {
  AvailabilityBucket,
  CheckResult,
  Deployment,
  Incident,
  Monitor,
  UptimeWindowStats,
} from '../types';

type MonitorFilter = 'all' | 'up' | 'issues' | 'paused';
type MonitorSort = 'name' | 'status' | 'uptime' | 'latency' | 'lastChecked';

const MONITOR_FILTERS: readonly MonitorFilter[] = ['all', 'up', 'issues', 'paused'];
const MONITOR_SORTS: readonly MonitorSort[] = ['name', 'status', 'uptime', 'latency', 'lastChecked'];

const STATUS_RANK: Record<string, number> = {
  down: 0,
  degraded: 1,
  pending: 2,
  up: 3,
  paused: 4,
};

const SERVICE_TYPE_OPTIONS = [
  { value: 'https', label: 'HTTPS Service' },
  { value: 'http', label: 'HTTP Service' },
  { value: 'website', label: 'Website' },
  { value: 'api', label: 'REST API' },
];

const HTTP_METHOD_OPTIONS = [
  { value: 'GET', label: 'GET' },
  { value: 'HEAD', label: 'HEAD' },
];

const SORT_OPTIONS = [
  { value: 'name', label: 'Sort: Name (A–Z)' },
  { value: 'status', label: 'Sort: Status (Issues first)' },
  { value: 'uptime', label: 'Sort: 24h Uptime (Low–High)' },
  { value: 'latency', label: 'Sort: Latency (High–Low)' },
  { value: 'lastChecked', label: 'Sort: Last checked (Newest)' },
];

export function MonitorsListPage({
  onNavigate,
  onRefreshUser,
}: {
  onNavigate: (path: string) => void;
  onRefreshUser: () => void;
}) {
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [loading, setLoading] = useState(true);
  const initialFilters = useMemo(
    () =>
      parseListFilterParams<MonitorFilter, MonitorSort>(
        typeof window !== 'undefined' ? window.location.search : '',
        {
          allowedStatuses: MONITOR_FILTERS,
          defaultStatus: 'all',
          allowedSorts: MONITOR_SORTS,
          defaultSort: 'name',
        }
      ),
    []
  );
  const [search, setSearch] = useState(initialFilters.q);
  const [statusFilter, setStatusFilter] = useState<MonitorFilter>(initialFilters.status);
  const [sortBy, setSortBy] = useState<MonitorSort>(initialFilters.sort ?? 'name');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Monitor | null>(null);
  const [deleteErr, setDeleteErr] = useState<string | null>(null);
  const [errorObj, setErrorObj] = useState<unknown>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nextSearch = buildListFilterSearch(
      { q: search, status: statusFilter, sort: sortBy },
      { status: 'all', sort: 'name' }
    );
    const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
    if (nextUrl !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [search, statusFilter, sortBy]);

  const load = useCallback(async () => {
    setErrorObj(null);
    try {
      const res = await apiFetch<{ monitors: Monitor[] }>('/api/monitors');
      setMonitors(res.monitors);
    } catch (err) {
      setErrorObj(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleToggleEnabled(m: Monitor) {
    if (busyId) return;
    setBusyId(m.id);
    try {
      await apiFetch(`/api/monitors/${m.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !m.enabled }),
      });
      await load();
      toast({
        title: m.enabled ? 'Monitor paused' : 'Monitor enabled',
        description: `${m.name} is now ${m.enabled ? 'paused' : 'actively scheduled'}.`,
        variant: 'info',
      });
    } catch (err) {
      setErrorObj(err);
      const classified = classifyApiError(err, { fallbackMessage: 'Unable to update monitor.' });
      toast({ title: 'Update failed', description: classified.message, variant: 'error' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCheckNow(m: Monitor) {
    if (busyId) return;
    setBusyId(m.id);
    try {
      await apiFetch(`/api/monitors/${m.id}/check`, { method: 'POST' });
      await load();
      toast({
        title: 'Health check completed',
        description: `Fresh HTTP check recorded for ${m.name}.`,
        variant: 'success',
      });
    } catch (err) {
      setErrorObj(err);
      const classified = classifyApiError(err, { fallbackMessage: 'Check failed.' });
      toast({ title: 'Check failed', description: classified.message, variant: 'error' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || busyId) return;
    const target = deleteTarget;
    setBusyId(target.id);
    setDeleteErr(null);
    try {
      await apiFetch(`/api/monitors/${target.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      onRefreshUser();
      await load();
      toast({
        title: 'Monitor deleted',
        description: `${target.name} and its check history have been removed.`,
        variant: 'success',
      });
    } catch (err) {
      const classified = classifyApiError(err, { fallbackMessage: 'Delete failed.' });
      setDeleteErr(classified.message);
      toast({ title: 'Delete failed', description: classified.message, variant: 'error' });
    } finally {
      setBusyId(null);
    }
  }

  const counts = useMemo(() => {
    return {
      all: monitors.length,
      up: monitors.filter((m) => m.enabled && m.currentStatus === 'up').length,
      issues: monitors.filter(
        (m) => m.enabled && (m.currentStatus === 'down' || m.currentStatus === 'degraded')
      ).length,
      paused: monitors.filter((m) => !m.enabled).length,
    };
  }, [monitors]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = monitors.filter((m) => {
      const matchesSearch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.url.toLowerCase().includes(q) ||
        m.serviceType.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (statusFilter === 'up') return m.enabled && m.currentStatus === 'up';
      if (statusFilter === 'issues') {
        return m.enabled && (m.currentStatus === 'down' || m.currentStatus === 'degraded');
      }
      if (statusFilter === 'paused') return !m.enabled;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'status') {
        const ra = a.enabled ? (STATUS_RANK[a.currentStatus] ?? 3) : STATUS_RANK.paused;
        const rb = b.enabled ? (STATUS_RANK[b.currentStatus] ?? 3) : STATUS_RANK.paused;
        if (ra !== rb) return ra - rb;
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'uptime') {
        const ua = a.uptime24hPct ?? 101;
        const ub = b.uptime24hPct ?? 101;
        if (ua !== ub) return ua - ub;
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'latency') {
        const la = a.avgLatency24hMs ?? -1;
        const lb = b.avgLatency24hMs ?? -1;
        if (la !== lb) return lb - la;
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'lastChecked') {
        return (b.lastCheckedAt ?? 0) - (a.lastCheckedAt ?? 0);
      }
      return a.name.localeCompare(b.name);
    });
  }, [monitors, search, statusFilter, sortBy]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monitors"
        description="Manage HTTP, HTTPS, website, and REST API health checks."
        actions={
          <Button variant="primary" size="sm" onClick={() => onNavigate('/monitors/new')}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Monitor</span>
          </Button>
        }
      />

      {errorObj ? (
        <ErrorPanel apiError={errorObj} onRetry={() => void load()} />
      ) : null}

      {/* Search, Filter Tabs & Sort */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, URL, or type..."
            aria-label="Search monitors"
            leadingIcon={<Search className="w-4 h-4" />}
            containerClassName="sm:flex-1 sm:max-w-sm"
          />
          <Select
            aria-label="Sort monitors"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as MonitorSort)}
            options={SORT_OPTIONS}
            containerClassName="sm:w-56 shrink-0"
          />
        </div>

        <Tabs
          value={statusFilter}
          onValueChange={(next) => setStatusFilter(next as MonitorFilter)}
          fullWidth={false}
          className="shrink-0"
        >
          <TabsList label="Filter monitors by status">
            <TabsTrigger value="all">
              All <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">{counts.all}</span>
            </TabsTrigger>
            <TabsTrigger value="up">
              Operational <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">{counts.up}</span>
            </TabsTrigger>
            <TabsTrigger value="issues">
              Issues <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">{counts.issues}</span>
            </TabsTrigger>
            <TabsTrigger value="paused">
              Paused <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">{counts.paused}</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {!loading && monitors.length > 0 ? (
        <p className="text-xs text-[var(--text-muted)] tabular-nums">
          Showing {filtered.length} of {monitors.length} monitor{monitors.length === 1 ? '' : 's'}
        </p>
      ) : null}

      {loading ? (
        <SkeletonRows rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Activity className="w-5 h-5" aria-hidden="true" />}
          title={monitors.length === 0 ? 'No monitors yet' : 'No matching monitors'}
          description={
            monitors.length === 0
              ? 'Create your first monitor to begin recording uptime, latency, and incident history.'
              : 'Adjust your search query or status filter to view other monitors.'
          }
          action={
            monitors.length === 0 ? (
              <Button variant="primary" onClick={() => onNavigate('/monitors/new')}>
                <Plus className="w-4 h-4" aria-hidden="true" />
                Create Monitor
              </Button>
            ) : (
              <Button
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                }}
              >
                Clear filters
              </Button>
            )
          }
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Monitor</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead align="right">24h Uptime</TableHead>
                  <TableHead align="right">Avg Latency</TableHead>
                  <TableHead align="right">Interval</TableHead>
                  <TableHead align="right">Last Checked</TableHead>
                  <TableHead align="right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => onNavigate(`/monitors/${m.id}`)}
                        className="text-left group cursor-pointer max-w-[300px]"
                      >
                        <p className="font-semibold text-[var(--text-primary)] group-hover:text-[var(--brand-primary)] transition-colors truncate">
                          {m.name}
                        </p>
                        <p className="text-xs font-mono text-[var(--text-muted)] truncate">
                          {m.httpMethod} · {m.url}
                        </p>
                      </button>
                    </TableCell>
                    <TableCell>
                      {(() => {
                        const health = getMonitorHealthState(m);
                        return (
                          <StatusLabel
                            status={health.status}
                            label={health.label}
                            tooltip={health.tooltip}
                          />
                        );
                      })()}
                    </TableCell>
                    <TableCell numeric>{formatUptime(m.uptime24hPct)}</TableCell>
                    <TableCell numeric>{formatLatency(m.avgLatency24hMs)}</TableCell>
                    <TableCell numeric className="text-[var(--text-muted)]">
                      {m.intervalSec}s
                    </TableCell>
                    <TableCell align="right" className="text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                      {formatRelative(m.lastCheckedAt)}
                    </TableCell>
                    <TableCell align="right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={busyId === m.id}
                          onClick={() => void handleCheckNow(m)}
                          aria-label={`Check ${m.name} now`}
                          title="Run check now"
                          className="h-9 w-9"
                        >
                          <RefreshCw
                            className={`w-4 h-4 ${busyId === m.id ? 'animate-spin' : ''}`}
                            aria-hidden="true"
                          />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={busyId === m.id}
                          onClick={() => void handleToggleEnabled(m)}
                          aria-label={m.enabled ? `Pause ${m.name}` : `Resume ${m.name}`}
                          title={m.enabled ? 'Pause monitor' : 'Resume monitor'}
                          className="h-9 w-9"
                        >
                          {m.enabled ? (
                            <Pause className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Play className="w-4 h-4" aria-hidden="true" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onNavigate(`/monitors/${m.id}`)}
                          aria-label={`View and edit ${m.name}`}
                          title="View / Edit monitor"
                          className="h-9 w-9"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={busyId === m.id}
                          onClick={() => setDeleteTarget(m)}
                          aria-label={`Delete ${m.name}`}
                          title="Delete monitor"
                          className="h-9 w-9 hover:text-[var(--status-down)] hover:bg-[var(--status-down-bg)]"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden space-y-3">
            {filtered.map((m) => (
              <Card key={m.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/monitors/${m.id}`)}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <p className="font-semibold text-sm text-[var(--text-primary)] truncate">
                      {m.name}
                    </p>
                    <p className="text-xs font-mono text-[var(--text-muted)] truncate mt-0.5">
                      {m.httpMethod} · {m.url}
                    </p>
                  </button>
                  {(() => {
                    const health = getMonitorHealthState(m);
                    return (
                      <StatusLabel
                        status={health.status}
                        label={health.label}
                        tooltip={health.tooltip}
                      />
                    );
                  })()}
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
                  <div>
                    <p className="text-[var(--text-muted)]">24h Uptime</p>
                    <p className="font-mono font-medium tabular-nums mt-0.5">
                      {formatUptime(m.uptime24hPct)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[var(--text-muted)]">Latency</p>
                    <p className="font-mono font-medium tabular-nums mt-0.5">
                      {formatLatency(m.avgLatency24hMs)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[var(--text-muted)]">Checked</p>
                    <p className="font-medium tabular-nums mt-0.5 truncate">
                      {formatRelative(m.lastCheckedAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId === m.id}
                    onClick={() => void handleCheckNow(m)}
                    className="flex-1"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${busyId === m.id ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    Check
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId === m.id}
                    onClick={() => void handleToggleEnabled(m)}
                    className="flex-1"
                  >
                    {m.enabled ? (
                      <>
                        <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                        Pause
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                        Resume
                      </>
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={busyId === m.id}
                    onClick={() => setDeleteTarget(m)}
                    aria-label={`Delete ${m.name}`}
                    className="h-9 w-9 text-[var(--status-down)] hover:bg-[var(--status-down-bg)]"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!busyId) {
            setDeleteTarget(null);
            setDeleteErr(null);
          }
        }}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete this monitor?"
        description="Are you sure you want to delete this monitor? Its associated monitoring history and related records may be affected according to the application's deletion policy."
        confirmLabel="Delete monitor"
        cancelLabel="Cancel"
        variant="destructive"
        loading={Boolean(deleteTarget && busyId === deleteTarget.id)}
        error={deleteErr}
      >
        {deleteTarget ? (
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/60 p-3 space-y-1">
            <p className="text-sm font-semibold text-[var(--text-primary)]">{deleteTarget.name}</p>
            <p className="text-xs font-mono text-[var(--text-muted)] break-all">
              {deleteTarget.url}
            </p>
          </div>
        ) : null}
      </ConfirmDialog>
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

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [validating, setValidating] = useState(false);
  const [validationFeedback, setValidationFeedback] = useState<{
    valid: boolean;
    message: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorObj, setErrorObj] = useState<unknown>(null);
  const { toast } = useToast();

  function focusFirstFieldError(errors: Record<string, string>) {
    const order: Array<[string, string]> = [
      ['name', 'create-mon-name'],
      ['url', 'create-mon-url'],
      ['intervalSec', 'create-mon-interval'],
      ['timeoutMs', 'create-mon-timeout'],
      ['failureThreshold', 'create-mon-threshold'],
      ['expectedMin', 'create-mon-min'],
      ['expectedMax', 'create-mon-max'],
    ];
    for (const [k, id] of order) {
      if (errors[k]) {
        document.getElementById(id)?.focus();
        break;
      }
    }
  }

  function validateClient(): boolean {
    const next = validateMonitorFields({
      name,
      url,
      intervalSec: Number(intervalSec),
      timeoutMs: Number(timeoutMs),
      failureThreshold: Number(failureThreshold),
      expectedMin: Number(expectedMin),
      expectedMax: Number(expectedMax),
    });
    setFieldErrors(next);
    if (Object.keys(next).length > 0) {
      focusFirstFieldError(next);
      return false;
    }
    return true;
  }

  async function handleValidateUrl() {
    if (!url.trim() || validating) return;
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
          message: `Safe public destination verified (${res.resolvedCount ?? 1} DNS record${res.resolvedCount === 1 ? '' : 's'} checked).`,
        });
      } else {
        setValidationFeedback({
          valid: false,
          message: res.reason || 'URL blocked by outbound safety policy.',
        });
      }
    } catch (err) {
      const classified = classifyApiError(err, { fallbackMessage: 'Validation request failed.' });
      setValidationFeedback({
        valid: false,
        message: classified.message,
      });
    } finally {
      setValidating(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setErrorObj(null);
    if (!validateClient()) {
      toast({
        title: 'Check highlighted fields',
        description: 'Fix the inline validation errors before creating this monitor.',
        variant: 'warning',
        dedupeKey: 'monitor-validation-error',
      });
      return;
    }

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
      toast({
        title: 'Monitor created',
        description: `${res.monitor.name} was saved and checked immediately.`,
        variant: 'success',
      });
      onNavigate(`/monitors/${res.monitor.id}`);
    } catch (err) {
      setErrorObj(err);
      const classified = classifyApiError(err, { fallbackMessage: 'Unable to create monitor.' });
      toast({ title: 'Could not create monitor', description: classified.message, variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader
        title="Create monitor"
        description="Loop runs an immediate health check after saving and validates targets against private, loopback, and link-local IP ranges."
        actions={
          <Button variant="ghost" size="sm" onClick={() => onNavigate('/monitors')}>
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to monitors</span>
          </Button>
        }
      />

      {errorObj ? <ErrorPanel apiError={errorObj} /> : null}

      <Card>
        <form onSubmit={handleSubmit} noValidate>
          <CardContent className="space-y-5">
            <Input
              id="create-mon-name"
              label="Monitor name"
              required
              minLength={2}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: '' }));
              }}
              error={fieldErrors.name || undefined}
              helperText="Displayed on your dashboard, incidents, and public status page if enabled."
              placeholder="Production API"
            />

            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                <Input
                  id="create-mon-url"
                  label="Target URL"
                  type="url"
                  required
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    setValidationFeedback(null);
                    if (fieldErrors.url) setFieldErrors((p) => ({ ...p, url: '' }));
                  }}
                  error={fieldErrors.url || undefined}
                  placeholder="https://example.com/health"
                  className="font-mono"
                  containerClassName="flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  loading={validating}
                  disabled={!url.trim()}
                  onClick={() => void handleValidateUrl()}
                  className="shrink-0"
                >
                  {!validating ? <ShieldCheck className="w-4 h-4" aria-hidden="true" /> : null}
                  <span>{validating ? 'Checking...' : 'Verify target safety'}</span>
                </Button>
              </div>

              {validationFeedback ? (
                <div
                  role="status"
                  className={`flex items-start gap-2 rounded-[var(--radius-md)] border px-3 py-2 text-xs ${
                    validationFeedback.valid
                      ? 'border-[var(--status-up-border)] bg-[var(--status-up-bg)] text-[var(--status-up)]'
                      : 'border-[var(--status-down-border)] bg-[var(--status-down-bg)] text-[var(--status-down)]'
                  }`}
                >
                  {validationFeedback.valid ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span>{validationFeedback.message}</span>
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  SSRF protection: only public <span className="font-mono">http://</span> and{' '}
                  <span className="font-mono">https://</span> endpoints on ports 80 and 443 are permitted. Private RFC 1918, localhost, and cloud metadata addresses are blocked.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Service type"
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value as Monitor['serviceType'])}
                options={SERVICE_TYPE_OPTIONS}
              />
              <Select
                label="HTTP method"
                value={httpMethod}
                onChange={(e) => setHttpMethod(e.target.value as Monitor['httpMethod'])}
                options={HTTP_METHOD_OPTIONS}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                id="create-mon-interval"
                label="Interval (sec)"
                type="number"
                min={30}
                max={3600}
                value={intervalSec}
                onChange={(e) => {
                  setIntervalSec(Number(e.target.value));
                  if (fieldErrors.intervalSec) setFieldErrors((p) => ({ ...p, intervalSec: '' }));
                }}
                error={fieldErrors.intervalSec || undefined}
                helperText="30–3600 seconds"
                className="font-mono tabular-nums"
              />
              <Input
                id="create-mon-timeout"
                label="Timeout (ms)"
                type="number"
                min={1000}
                max={15000}
                step={500}
                value={timeoutMs}
                onChange={(e) => {
                  setTimeoutMs(Number(e.target.value));
                  if (fieldErrors.timeoutMs) setFieldErrors((p) => ({ ...p, timeoutMs: '' }));
                }}
                error={fieldErrors.timeoutMs || undefined}
                helperText="1000–15000 ms"
                className="font-mono tabular-nums"
              />
              <Input
                id="create-mon-threshold"
                label="Failure threshold"
                type="number"
                min={1}
                max={10}
                value={failureThreshold}
                onChange={(e) => {
                  setFailureThreshold(Number(e.target.value));
                  if (fieldErrors.failureThreshold) {
                    setFieldErrors((p) => ({ ...p, failureThreshold: '' }));
                  }
                }}
                error={fieldErrors.failureThreshold || undefined}
                helperText="Consecutive fails"
                className="font-mono tabular-nums"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                id="create-mon-min"
                label="Expected status min"
                type="number"
                min={100}
                max={599}
                value={expectedMin}
                onChange={(e) => {
                  setExpectedMin(Number(e.target.value));
                  if (fieldErrors.expectedMin) setFieldErrors((p) => ({ ...p, expectedMin: '' }));
                }}
                error={fieldErrors.expectedMin || undefined}
                helperText="Inclusive lower bound (e.g. 200)"
                className="font-mono tabular-nums"
              />
              <Input
                id="create-mon-max"
                label="Expected status max"
                type="number"
                min={100}
                max={599}
                value={expectedMax}
                onChange={(e) => {
                  setExpectedMax(Number(e.target.value));
                  if (fieldErrors.expectedMax) setFieldErrors((p) => ({ ...p, expectedMax: '' }));
                }}
                error={fieldErrors.expectedMax || undefined}
                helperText="Inclusive upper bound (e.g. 299)"
                className="font-mono tabular-nums"
              />
            </div>

            <div className="pt-1 border-t border-[var(--border-subtle)]">
              <Checkbox
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
                label="Show on public status page"
                description="Only service name, status, uptime percentages, and incident dates are exposed publicly. URLs remain private."
              />
            </div>
          </CardContent>

          <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)]/40 rounded-b-[var(--radius-lg)]">
            <Button variant="outline" onClick={() => onNavigate('/monitors')}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {submitting ? 'Creating & checking...' : 'Create monitor'}
            </Button>
          </div>
        </form>
      </Card>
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
  const [errorObj, setErrorObj] = useState<unknown>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteErr, setDeleteErr] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editFieldErrors, setEditFieldErrors] = useState<Record<string, string>>({});

  // Edit form fields
  const [editName, setEditName] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editServiceType, setEditServiceType] = useState<Monitor['serviceType']>('https');
  const [editHttpMethod, setEditHttpMethod] = useState<Monitor['httpMethod']>('GET');
  const [editInterval, setEditInterval] = useState(60);
  const [editTimeout, setEditTimeout] = useState(8000);
  const [editMin, setEditMin] = useState(200);
  const [editMax, setEditMax] = useState(299);
  const [editThreshold, setEditThreshold] = useState(2);
  const [editIsPublic, setEditIsPublic] = useState(true);

  const { toast } = useToast();

  const load = useCallback(async () => {
    setErrorObj(null);
    try {
      const payload = await apiFetch<MonitorDetailPayload>(`/api/monitors/${monitorId}`);
      setData(payload);
    } catch (err) {
      setErrorObj(err);
    } finally {
      setLoading(false);
    }
  }, [monitorId]);

  useEffect(() => {
    void load();
  }, [load]);

  function openEditDialog() {
    if (!data) return;
    const m = data.monitor;
    setEditName(m.name);
    setEditUrl(m.url);
    setEditServiceType(m.serviceType);
    setEditHttpMethod(m.httpMethod);
    setEditInterval(m.intervalSec);
    setEditTimeout(m.timeoutMs);
    setEditMin(m.expectedStatusMin);
    setEditMax(m.expectedStatusMax);
    setEditThreshold(m.failureThreshold);
    setEditIsPublic(m.isPublic);
    setEditError(null);
    setEditFieldErrors({});
    setEditOpen(true);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (savingEdit) return;
    setEditError(null);
    const validation = validateMonitorFields({
      name: editName,
      url: editUrl,
      intervalSec: Number(editInterval),
      timeoutMs: Number(editTimeout),
      failureThreshold: Number(editThreshold),
      expectedMin: Number(editMin),
      expectedMax: Number(editMax),
    });
    setEditFieldErrors(validation);
    if (Object.keys(validation).length > 0) {
      setEditError('Please fix the highlighted fields before saving.');
      const firstKey = [
        'name',
        'url',
        'intervalSec',
        'timeoutMs',
        'failureThreshold',
        'expectedMin',
        'expectedMax',
      ].find((k) => validation[k]);
      if (firstKey) {
        document.getElementById(`edit-monitor-${firstKey}`)?.focus();
      }
      return;
    }

    setSavingEdit(true);
    try {
      await apiFetch(`/api/monitors/${monitorId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          url: editUrl.trim(),
          serviceType: editServiceType,
          httpMethod: editHttpMethod,
          intervalSec: Number(editInterval),
          timeoutMs: Number(editTimeout),
          expectedStatusMin: Number(editMin),
          expectedStatusMax: Number(editMax),
          failureThreshold: Number(editThreshold),
          isPublic: editIsPublic,
        }),
      });
      setEditOpen(false);
      await load();
      toast({
        title: 'Monitor updated',
        description: 'Configuration changes have been saved.',
        variant: 'success',
      });
    } catch (err) {
      const classified = classifyApiError(err, { fallbackMessage: 'Failed to update monitor.' });
      setEditError(classified.message);
      toast({ title: 'Update failed', description: classified.message, variant: 'error' });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleCheckNow() {
    if (busy) return;
    setBusy(true);
    try {
      await apiFetch(`/api/monitors/${monitorId}/check`, { method: 'POST' });
      await load();
      toast({
        title: 'Check completed',
        description: 'Latest HTTP probe result recorded.',
        variant: 'success',
      });
    } catch (err) {
      setErrorObj(err);
      const classified = classifyApiError(err, { fallbackMessage: 'Check failed.' });
      toast({ title: 'Check failed', description: classified.message, variant: 'error' });
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle() {
    if (!data || busy) return;
    setBusy(true);
    try {
      await apiFetch(`/api/monitors/${monitorId}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !data.monitor.enabled }),
      });
      await load();
      toast({
        title: data.monitor.enabled ? 'Monitor disabled' : 'Monitor enabled',
        description: `${data.monitor.name} is now ${data.monitor.enabled ? 'paused' : 'active'}.`,
        variant: 'info',
      });
    } catch (err) {
      const classified = classifyApiError(err, { fallbackMessage: 'Unable to toggle monitor.' });
      toast({ title: 'Update failed', description: classified.message, variant: 'error' });
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmDelete() {
    if (busy) return;
    setBusy(true);
    setDeleteErr(null);
    try {
      await apiFetch(`/api/monitors/${monitorId}`, { method: 'DELETE' });
      setDeleteOpen(false);
      onRefreshUser();
      toast({
        title: 'Monitor deleted',
        description: 'The monitor and its history were removed.',
        variant: 'success',
      });
      onNavigate('/monitors');
    } catch (err) {
      const classified = classifyApiError(err, { fallbackMessage: 'Delete failed.' });
      setDeleteErr(classified.message);
      toast({ title: 'Delete failed', description: classified.message, variant: 'error' });
      setBusy(false);
    }
  }

  const chartPoints = useMemo(() => {
    if (!data) return [];
    const formatter = new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    return [...data.checks].reverse().map((c) => ({
      time: formatter.format(new Date(c.checkedAt)),
      latency: c.latencyMs,
    }));
  }, [data]);

  const chartSummary = useMemo(() => {
    if (chartPoints.length === 0) return '';
    const vals = chartPoints.map((p) => p.latency);
    return `Recorded check latency across ${chartPoints.length} samples ranges from ${Math.min(...vals)} ms to ${Math.max(...vals)} ms.`;
  }, [chartPoints]);

  if (loading) {
    return <DetailPageSkeleton />;
  }

  if (errorObj && !data) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={() => onNavigate('/monitors')}>
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to monitors
        </Button>
        <ErrorPanel apiError={errorObj} onRetry={() => void load()} />
      </div>
    );
  }

  if (!data) return null;

  const { monitor, stats, checks, incidents, deployments } = data;

  const chartGrid = CHART_THEME.grid;
  const chartTick = CHART_THEME.tick;
  const chartStroke = CHART_THEME.secondary;
  void theme;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('/monitors')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to monitors</span>
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              {monitor.name}
            </h1>
            {(() => {
              const health = getMonitorHealthState(monitor);
              return (
                <StatusLabel
                  status={health.status}
                  label={health.label}
                  tooltip={health.tooltip}
                />
              );
            })()}
          </div>
          <p className="mt-1 text-xs font-mono text-[var(--text-muted)] break-all">
            {monitor.httpMethod} {monitor.url}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button variant="primary" size="sm" disabled={busy} onClick={() => void handleCheckNow()}>
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Check now</span>
          </Button>
          <Button variant="outline" size="sm" disabled={busy} onClick={openEditDialog}>
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Edit</span>
          </Button>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => void handleToggle()}>
            {monitor.enabled ? (
              <>
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Resume</span>
              </>
            )}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => {
              setDeleteErr(null);
              setDeleteOpen(true);
            }}
            className="text-[var(--status-down)] border-[var(--status-down-border)] hover:bg-[var(--status-down-bg)]"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Delete</span>
          </Button>
        </div>
      </div>

      {errorObj ? <ErrorPanel apiError={errorObj} onRetry={() => void load()} /> : null}

      {/* Config Summary Strip */}
      <Card className="p-4">
        <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
          <div>
            <dt className="text-[var(--text-muted)]">Type</dt>
            <dd className="font-mono font-semibold text-[var(--text-primary)] mt-0.5 capitalize">
              {monitor.serviceType}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Interval</dt>
            <dd className="font-mono font-semibold text-[var(--text-primary)] mt-0.5 tabular-nums">
              {monitor.intervalSec}s
            </dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Timeout</dt>
            <dd className="font-mono font-semibold text-[var(--text-primary)] mt-0.5 tabular-nums">
              {monitor.timeoutMs}ms
            </dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Expected HTTP</dt>
            <dd className="font-mono font-semibold text-[var(--text-primary)] mt-0.5 tabular-nums">
              {monitor.expectedStatusMin}–{monitor.expectedStatusMax}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Failure threshold</dt>
            <dd className="font-mono font-semibold text-[var(--text-primary)] mt-0.5 tabular-nums">
              {monitor.failureThreshold} check{monitor.failureThreshold === 1 ? '' : 's'}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Visibility</dt>
            <dd className="font-semibold text-[var(--text-primary)] mt-0.5">
              {monitor.isPublic ? 'Public status page' : 'Private only'}
            </dd>
          </div>
        </dl>
      </Card>

      {/* Consolidated Uptime Windows Strip */}
      <Card className="overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
          {[
            { label: '24h Uptime', val: formatUptime(stats.day.uptimePct), sub: `${stats.day.totalChecks} checks` },
            { label: '7d Uptime', val: formatUptime(stats.week.uptimePct), sub: `${stats.week.totalChecks} checks` },
            { label: '30d Uptime', val: formatUptime(stats.month.uptimePct), sub: `${stats.month.totalChecks} checks` },
            {
              label: '24h Latency (avg)',
              val: formatLatency(stats.day.avgLatencyMs),
              sub: `min ${formatLatency(stats.day.minLatencyMs)} · max ${formatLatency(stats.day.maxLatencyMs)}`,
            },
          ].map((item) => (
            <div key={item.label} className="p-4 sm:px-5 space-y-1.5">
              <p className="text-xs font-medium text-[var(--text-muted)]">{item.label}</p>
              <p className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)] leading-none">
                {item.val}
              </p>
              <p className="text-xs text-[var(--text-muted)] tabular-nums">{item.sub}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Availability Strip + Latency Chart */}
      <Card>
        <CardHeader className="sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <CardTitle>Availability &amp; response time</CardTitle>
            <CardDescription>
              24-hour bucketed availability and recent HTTP probe latency samples
            </CardDescription>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums shrink-0">
            24h ago → Now
          </span>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <AvailabilityStrip
              buckets={data.availabilityBuckets24h}
              heightClass="h-7"
              showLegend
              label={`24-hour availability timeline for ${monitor.name}`}
            />
          </div>

          {chartPoints.length > 0 ? (
            <>
              <div
                className="h-[220px] w-full"
                role="img"
                aria-label={`Latency history chart for ${monitor.name}`}
              >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartPoints} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="monDetailLatencyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={chartStroke} stopOpacity={0.28} />
                      <stop offset="95%" stopColor={chartStroke} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} vertical={false} />
                  <XAxis
                    dataKey="time"
                    stroke={chartTick}
                    tick={{ fontSize: 11, fill: chartTick }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke={chartTick}
                    tick={{ fontSize: 11, fill: chartTick }}
                    tickLine={false}
                    axisLine={false}
                    unit="ms"
                    width={54}
                  />
                  <Tooltip
                    contentStyle={CHART_THEME.tooltipStyle}
                  />
                  <Area
                    type="monotone"
                    dataKey="latency"
                    name="Latency (ms)"
                    stroke={chartStroke}
                    strokeWidth={2}
                    dot={{ r: chartPoints.length < 4 ? 4 : 2, fill: chartStroke, strokeWidth: 0 }}
                    activeDot={{ r: 5, fill: chartStroke }}
                    fillOpacity={1}
                    fill="url(#monDetailLatencyGrad)"
                  />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              {chartSummary ? <p className="sr-only">{chartSummary}</p> : null}
            </>
          ) : (
            <div className="py-10 text-center rounded-[var(--radius-md)] border border-dashed border-[var(--border-default)] text-sm text-[var(--text-muted)]">
              No check samples recorded yet.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Check History */}
      <Card>
        <CardHeader>
          <CardTitle>Recent HTTP checks</CardTitle>
          <CardDescription>Showing the latest {Math.min(25, checks.length)} recorded probes</CardDescription>
        </CardHeader>
        {checks.length === 0 ? (
          <div className="px-5 py-8 text-sm text-[var(--text-muted)] text-center">
            No checks recorded yet.
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <Table wrapperClassName="border-0 rounded-none rounded-b-[var(--radius-lg)]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Result</TableHead>
                    <TableHead align="right">HTTP</TableHead>
                    <TableHead align="right">Latency</TableHead>
                    <TableHead>Resolved IP</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {checks.slice(0, 25).map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                        {formatDateTime(c.checkedAt)}
                      </TableCell>
                      <TableCell>
                        <StatusLabel status={c.ok ? 'up' : 'down'} />
                      </TableCell>
                      <TableCell numeric>{c.statusCode ?? '—'}</TableCell>
                      <TableCell numeric>{formatLatency(c.latencyMs)}</TableCell>
                      <TableCell className="font-mono text-xs text-[var(--text-muted)]">
                        {c.resolvedIp ?? '—'}
                      </TableCell>
                      <TableCell className="text-xs text-[var(--text-secondary)] max-w-[260px] truncate">
                        {c.errorMessage || (c.redirectCount > 0 ? `${c.redirectCount} redirect(s)` : 'OK')}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <ul className="md:hidden divide-y divide-[var(--border-subtle)]">
              {checks.slice(0, 25).map((c) => (
                <li key={c.id} className="p-4 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <StatusLabel status={c.ok ? 'up' : 'down'} />
                    <span className="font-mono tabular-nums text-[var(--text-primary)]">
                      HTTP {c.statusCode ?? 'ERR'} · {formatLatency(c.latencyMs)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[var(--text-muted)] tabular-nums">
                    <span>{formatDateTime(c.checkedAt)}</span>
                    <span className="font-mono">{c.resolvedIp ?? '—'}</span>
                  </div>
                  {c.errorMessage ? (
                    <p className="text-[var(--status-down)] break-words">{c.errorMessage}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {/* Related Incidents & Linked Deployments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Incidents</CardTitle>
            <CardDescription>Automated incidents opened for this monitor</CardDescription>
          </CardHeader>
          {incidents.length === 0 ? (
            <div className="px-5 py-8 text-sm text-[var(--text-muted)] text-center">
              No incidents recorded for this monitor.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {incidents.map((inc) => (
                <li key={inc.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/incidents/${inc.id}`)}
                    className="w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 hover:bg-[var(--surface-subtle)]/60 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {inc.title}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] tabular-nums mt-0.5">
                        {formatRelative(inc.started_at)}
                      </p>
                    </div>
                    <StatusLabel status={inc.status} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Linked deployments</CardTitle>
            <CardDescription>Releases associated with this service</CardDescription>
          </CardHeader>
          {deployments.length === 0 ? (
            <div className="px-5 py-8 text-sm text-[var(--text-muted)] text-center">
              No deployments linked to this monitor.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {deployments.map((d) => (
                <li key={d.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {d.version}{' '}
                      <span className="font-mono text-xs font-normal text-[var(--text-muted)]">
                        {d.commit_sha.slice(0, 7)}
                      </span>
                    </p>
                    <p className="text-xs text-[var(--text-muted)] tabular-nums mt-0.5">
                      {d.environment} · {formatRelative(d.deployed_at)}
                    </p>
                  </div>
                  <StatusLabel status={d.result} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Edit Monitor Dialog */}
      <Dialog
        open={editOpen}
        onClose={() => {
          if (!savingEdit) setEditOpen(false);
        }}
        closeDisabled={savingEdit}
        title="Edit monitor"
        description="Update monitor configuration. Changing the target URL re-runs SSRF safety checks."
        size="lg"
        footer={
          <>
            <Button variant="outline" disabled={savingEdit} onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="edit-monitor-form"
              variant="primary"
              loading={savingEdit}
            >
              Save changes
            </Button>
          </>
        }
      >
        <form id="edit-monitor-form" noValidate onSubmit={handleSaveEdit} className="space-y-4">
          {editError ? <ErrorPanel title="Update failed" message={editError} /> : null}
          <Input
            id="edit-monitor-name"
            label="Monitor name"
            required
            value={editName}
            onChange={(e) => {
              setEditName(e.target.value);
              if (editFieldErrors.name) setEditFieldErrors((p) => ({ ...p, name: '' }));
            }}
            error={editFieldErrors.name || undefined}
          />
          <Input
            id="edit-monitor-url"
            label="Target URL"
            type="url"
            required
            value={editUrl}
            onChange={(e) => {
              setEditUrl(e.target.value);
              if (editFieldErrors.url) setEditFieldErrors((p) => ({ ...p, url: '' }));
            }}
            error={editFieldErrors.url || undefined}
            className="font-mono"
            helperText="Only public http:// and https:// endpoints on ports 80 and 443."
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Service type"
              value={editServiceType}
              onChange={(e) => setEditServiceType(e.target.value as Monitor['serviceType'])}
              options={SERVICE_TYPE_OPTIONS}
            />
            <Select
              label="HTTP method"
              value={editHttpMethod}
              onChange={(e) => setEditHttpMethod(e.target.value as Monitor['httpMethod'])}
              options={HTTP_METHOD_OPTIONS}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              id="edit-monitor-intervalSec"
              label="Interval (sec)"
              type="number"
              min={30}
              max={3600}
              value={editInterval}
              onChange={(e) => {
                setEditInterval(Number(e.target.value));
                if (editFieldErrors.intervalSec) {
                  setEditFieldErrors((p) => ({ ...p, intervalSec: '' }));
                }
              }}
              error={editFieldErrors.intervalSec || undefined}
              className="font-mono tabular-nums"
            />
            <Input
              id="edit-monitor-timeoutMs"
              label="Timeout (ms)"
              type="number"
              min={1000}
              max={15000}
              step={500}
              value={editTimeout}
              onChange={(e) => {
                setEditTimeout(Number(e.target.value));
                if (editFieldErrors.timeoutMs) {
                  setEditFieldErrors((p) => ({ ...p, timeoutMs: '' }));
                }
              }}
              error={editFieldErrors.timeoutMs || undefined}
              className="font-mono tabular-nums"
            />
            <Input
              id="edit-monitor-failureThreshold"
              label="Failure threshold"
              type="number"
              min={1}
              max={10}
              value={editThreshold}
              onChange={(e) => {
                setEditThreshold(Number(e.target.value));
                if (editFieldErrors.failureThreshold) {
                  setEditFieldErrors((p) => ({ ...p, failureThreshold: '' }));
                }
              }}
              error={editFieldErrors.failureThreshold || undefined}
              className="font-mono tabular-nums"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="edit-monitor-expectedMin"
              label="Expected status min"
              type="number"
              min={100}
              max={599}
              value={editMin}
              onChange={(e) => {
                setEditMin(Number(e.target.value));
                if (editFieldErrors.expectedMin) {
                  setEditFieldErrors((p) => ({ ...p, expectedMin: '' }));
                }
              }}
              error={editFieldErrors.expectedMin || undefined}
              className="font-mono tabular-nums"
            />
            <Input
              id="edit-monitor-expectedMax"
              label="Expected status max"
              type="number"
              min={100}
              max={599}
              value={editMax}
              onChange={(e) => {
                setEditMax(Number(e.target.value));
                if (editFieldErrors.expectedMax) {
                  setEditFieldErrors((p) => ({ ...p, expectedMax: '' }));
                }
              }}
              error={editFieldErrors.expectedMax || undefined}
              className="font-mono tabular-nums"
            />
          </div>
          <Checkbox
            checked={editIsPublic}
            onChange={(e) => setEditIsPublic(e.target.checked)}
            label="Show on public status page"
            description="Only service name, status, uptime percentages, and incident dates are exposed."
          />
        </form>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => {
          if (!busy) {
            setDeleteOpen(false);
            setDeleteErr(null);
          }
        }}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete this monitor?"
        description="Are you sure you want to delete this monitor? Its associated monitoring history and related records may be affected according to the application's deletion policy."
        confirmLabel="Delete monitor"
        cancelLabel="Cancel"
        variant="destructive"
        loading={busy}
        error={deleteErr}
      >
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/60 p-3 space-y-1">
          <p className="text-sm font-semibold text-[var(--text-primary)]">{monitor.name}</p>
          <p className="text-xs font-mono text-[var(--text-muted)] break-all">{monitor.url}</p>
        </div>
      </ConfirmDialog>
    </div>
  );
}
