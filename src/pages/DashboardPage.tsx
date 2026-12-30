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
  AlertTriangle,
  ArrowRight,
  Clock,
  HelpCircle,
  ListChecks,
  Plus,
  RefreshCw,
  Rocket,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch } from '../api';
import { OnboardingChecklist } from '../components/OnboardingChecklist';
import {
  AvailabilityStrip,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CHART_THEME,
  cn,
  DashboardSkeleton,
  ErrorPanel,
  formatLatency,
  formatRelative,
  formatUptime,
  PageHeader,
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
  Tooltip as UiTooltip,
  useToast,
} from '../components/ui';
import { classifyApiError, computeOnboardingSteps, getMonitorHealthState } from '../utils/ux';
import type { DashboardPayload, NotificationItem, User } from '../types';

interface DashboardPageProps {
  user: User;
  onNavigate: (path: string) => void;
  onRefreshUser: () => void;
  theme: 'light' | 'dark';
}

type StatsPeriod = '24h' | '7d' | '30d';

const PERIOD_META: Record<StatsPeriod, { label: string; shortLabel: string }> = {
  '24h': { label: '24 hours', shortLabel: '24h' },
  '7d': { label: '7 days', shortLabel: '7d' },
  '30d': { label: '30 days', shortLabel: '30d' },
};

function getWorkerStatus(worker: DashboardPayload['worker'] | undefined) {
  if (!worker) {
    return {
      label: 'Status unavailable',
      detail: 'Background monitoring status is temporarily unavailable.',
      toneClass: 'text-[var(--status-muted)]',
      dotClass: 'bg-[var(--status-muted-solid)]',
    };
  }
  if (worker.mode === 'external') {
    return {
      label: 'Monitoring service active',
      detail: 'Scheduled checks are handled by your dedicated background monitoring service.',
      toneClass: 'text-[var(--text-secondary)]',
      dotClass: 'bg-[var(--accent-signal)]',
    };
  }
  if (worker.running === true) {
    return {
      label: 'Monitoring service active',
      detail: `Last cycle ${formatRelative(worker.lastRunAt)}${worker.lastCycleMs > 0 ? ` (${worker.lastCycleMs}ms)` : ''}`,
      toneClass: 'text-[var(--status-up)]',
      dotClass: 'bg-[var(--status-up-solid)]',
    };
  }
  if (worker.running === false) {
    return {
      label: 'Monitoring service paused',
      detail: `Last cycle ${formatRelative(worker.lastRunAt)}`,
      toneClass: 'text-[var(--status-down)]',
      dotClass: 'bg-[var(--status-down-solid)]',
    };
  }
  return {
    label: 'Status unavailable',
    detail: 'Waiting for the next monitoring cycle.',
    toneClass: 'text-[var(--status-muted)]',
    dotClass: 'bg-[var(--status-muted-solid)]',
  };
}

export function DashboardPage({ user, onNavigate, onRefreshUser, theme }: DashboardPageProps) {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [notificationsCount, setNotificationsCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [addingStarter, setAddingStarter] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [errorObj, setErrorObj] = useState<unknown>(null);
  const [period, setPeriod] = useState<StatsPeriod>('24h');
  const [guideForceOpen, setGuideForceOpen] = useState(false);
  const dismissalKey = `loop_onboarding_dismissed_${user.id}`;
  const [guideDismissed, setGuideDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(`loop_onboarding_dismissed_${user.id}`) === '1';
    } catch {
      return false;
    }
  });
  const { toast } = useToast();

  useEffect(() => {
    try {
      setGuideDismissed(window.localStorage.getItem(dismissalKey) === '1');
    } catch {
      setGuideDismissed(false);
    }
  }, [dismissalKey]);

  const loadDashboard = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const [payload, notifRes] = await Promise.all([
        apiFetch<DashboardPayload>('/api/dashboard'),
        apiFetch<{ notifications: NotificationItem[] }>('/api/notifications').catch(() => ({
          notifications: [] as NotificationItem[],
        })),
      ]);
      setData(payload);
      setNotificationsCount(notifRes.notifications.length);
      setLastUpdatedAt(Date.now());
      setErrorObj(null);
    } catch (err) {
      setErrorObj(err);
      if (isManual) {
        const classified = classifyApiError(err, {
          fallbackMessage: 'Failed to load dashboard overview.',
        });
        toast({
          title: classified.title,
          description: classified.message,
          variant: 'error',
          dedupeKey: `dashboard-refresh-${classified.code}`,
        });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadDashboard(false);
    const interval = window.setInterval(() => {
      void loadDashboard(false);
    }, 15000);
    return () => window.clearInterval(interval);
  }, [loadDashboard]);

  async function handleAddStarter() {
    if (addingStarter) return;
    setAddingStarter(true);
    setErrorObj(null);
    try {
      await apiFetch('/api/monitors/starter', { method: 'POST' });
      onRefreshUser();
      await loadDashboard(false);
      toast({
        title: 'Starter monitors added',
        description: 'Loop registered public reference checks and queued initial probes.',
        variant: 'success',
      });
    } catch (err) {
      setErrorObj(err);
      const classified = classifyApiError(err, {
        fallbackMessage: 'Unable to add starter monitors.',
      });
      toast({
        title: 'Could not add starter monitors',
        description: classified.message,
        variant: 'error',
      });
    } finally {
      setAddingStarter(false);
    }
  }

  function handleDismissGuide() {
    setGuideDismissed(true);
    setGuideForceOpen(false);
    try {
      window.localStorage.setItem(dismissalKey, '1');
    } catch {
      // ignore storage errors
    }
    toast({
      title: 'Setup checklist hidden',
      description: 'You can reopen it anytime with the "Setup guide" button.',
      variant: 'info',
    });
  }

  const chartData = useMemo(() => {
    if (!data) return [];
    const formatter = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
    return data.latencyBuckets
      .filter((b) => b.avgLatencyMs !== null)
      .map((b) => ({
        time: formatter.format(b.startMs),
        latency: b.avgLatencyMs as number,
        uptime: b.uptimePct,
      }));
  }, [data]);

  const chartSummary = useMemo(() => {
    if (chartData.length === 0) return '';
    const vals = chartData.map((p) => p.latency);
    return `Average latency across ${chartData.length} recorded intervals ranges from ${Math.min(...vals)} ms to ${Math.max(...vals)} ms.`;
  }, [chartData]);

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (errorObj && !data) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Overview"
          description="Monitor the health and reliability of your services."
        />
        <ErrorPanel
          apiError={errorObj}
          onRetry={() => void loadDashboard(true)}
        />
      </div>
    );
  }

  if (!data) return null;

  const activeStats =
    period === '7d' ? data.stats7d : period === '30d' ? data.stats30d : data.stats24h;
  const periodMeta = PERIOD_META[period];
  const issueCount = data.statusBreakdown.down + data.statusBreakdown.degraded;
  const workerStatus = getWorkerStatus(data.worker);
  const onboardingSteps = computeOnboardingSteps({
    monitorsCount: data.monitorsCount,
    hasCheckResult:
      data.stats30d.totalChecks > 0 || data.monitors.some((m) => m.lastCheckedAt !== null),
    hasAnalyticsData:
      data.stats30d.totalChecks > 0 && data.latencyBuckets.some((b) => b.totalChecks > 0),
    hasIncidentOrRecovery: data.recentIncidents.length > 0 || data.activeIncidentsCount > 0,
    smtpConfigured: data.smtpConfigured,
    notificationsCount,
    hasPublicMonitor: data.monitors.some((m) => m.isPublic),
    statusPageSlug: user.statusPageSlug,
  });
  const allOnboardingComplete = onboardingSteps.every((s) => s.completed);
  const showChecklist =
    guideForceOpen || (!guideDismissed && !allOnboardingComplete && data.monitorsCount > 0);

  const chartGrid = CHART_THEME.grid;
  const chartTick = CHART_THEME.tick;
  const chartStroke = CHART_THEME.secondary;
  void theme;

  const totalCount = Math.max(1, data.monitorsCount);
  const upPct = Math.round((data.statusBreakdown.up / totalCount) * 100);
  const degradedPct = Math.round((data.statusBreakdown.degraded / totalCount) * 100);
  const downPct = Math.round((data.statusBreakdown.down / totalCount) * 100);
  const quotaPct = Math.min(100, Math.round((data.monitorsCount / Math.max(1, data.monitorsQuota)) * 100));

  const slowestMonitor = [...data.monitors]
    .filter((m) => m.lastLatencyMs !== null)
    .sort((a, b) => (b.lastLatencyMs ?? 0) - (a.lastLatencyMs ?? 0))[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="Monitor the health and reliability of your services from real outbound HTTP checks."
        actions={
          <>
            {lastUpdatedAt ? (
              <span
                className="hidden sm:inline font-mono text-xs text-[var(--text-muted)] tabular-nums"
                title={`Last synced ${new Date(lastUpdatedAt).toLocaleTimeString()}`}
              >
                Updated {formatRelative(lastUpdatedAt)}
              </span>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              loading={refreshing}
              onClick={() => void loadDashboard(true)}
            >
              {!refreshing ? <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> : null}
              <span>Refresh</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => onNavigate('/monitors/new')}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Monitor</span>
            </Button>
          </>
        }
      />

      {errorObj ? (
        <ErrorPanel
          title="Background refresh failed"
          message={`${classifyApiError(errorObj).message} Showing the most recently loaded snapshot.`}
          apiError={errorObj}
          onRetry={() => void loadDashboard(true)}
        />
      ) : null}

      {/* Inverted Pyramid Top Tier: Priority Triage Banner (only when active incidents or degraded/down monitors exist) */}
      {(data.activeIncidentsCount > 0 || issueCount > 0) ? (
        <div
          role="status"
          className={cn(
            'rounded-[var(--radius-lg)] border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3',
            data.statusBreakdown.down > 0 || data.activeIncidentsCount > 0
              ? 'border-[var(--status-down-border)] bg-[var(--status-down-bg)] text-[var(--status-down)]'
              : 'border-[var(--status-degraded-border)] bg-[var(--status-degraded-bg)] text-[var(--status-degraded)]'
          )}
        >
          <div className="flex items-start sm:items-center gap-2.5 text-sm font-medium min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
            <span>
              {data.activeIncidentsCount > 0
                ? `${data.activeIncidentsCount} active incident${data.activeIncidentsCount === 1 ? '' : 's'} detected across your fleet.`
                : `${issueCount} monitor${issueCount === 1 ? '' : 's'} currently reporting degraded or down checks.`}
            </span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onNavigate(data.activeIncidentsCount > 0 ? '/incidents' : '/monitors')}
            className="shrink-0 self-start sm:self-auto"
          >
            <span>{data.activeIncidentsCount > 0 ? 'Triage incidents' : 'Inspect monitors'}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Button>
        </div>
      ) : null}

      {/* Worker Telemetry & Window Segmented Control */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div
            className="inline-flex items-start sm:items-center gap-2.5 px-3.5 py-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs min-w-0 max-w-full"
            role="status"
          >
            <span className="relative mt-1 sm:mt-0 inline-flex h-2.5 w-2.5 shrink-0 items-center justify-center" aria-hidden="true">
              {data.worker?.running ? (
                <span className="loop-worker-ping absolute inline-flex h-full w-full rounded-full bg-[var(--status-up-solid)] opacity-75" />
              ) : null}
              <span className={cn('relative inline-flex h-2 w-2 rounded-full', workerStatus.dotClass)} />
            </span>
            <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className={cn('font-semibold whitespace-nowrap', workerStatus.toneClass)}>
                {workerStatus.label}
              </span>
              <span className="text-[var(--text-muted)]">
                {workerStatus.detail}
              </span>
            </div>
            <UiTooltip
              content="Background monitoring runs independently from your dashboard view. Scheduled uptime checks update automatically as each monitoring cycle completes."
              side="bottom"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" aria-label="About background monitoring service" />
            </UiTooltip>
          </div>

          {!showChecklist && data.monitorsCount > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setGuideForceOpen(true)}
              className="text-xs text-[var(--text-secondary)]"
            >
              <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Setup guide</span>
            </Button>
          ) : null}
        </div>

        <Tabs
          value={period}
          onValueChange={(next) => setPeriod(next as StatsPeriod)}
          variant="pill"
          fullWidth={false}
          className="shrink-0"
        >
          <TabsList label="Metrics time window">
            <TabsTrigger value="24h">24 hours</TabsTrigger>
            <TabsTrigger value="7d">7 days</TabsTrigger>
            <TabsTrigger value="30d">30 days</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Unified 5-Column Hairline Telemetry Summary Bar (breaks generic 6-card monotony) */}
      <section aria-label={`Key metrics for last ${periodMeta.label}`}>
        <Card className="overflow-hidden">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
            <div
              className="p-4 sm:px-5 space-y-1.5"
              title="Monitors whose most recent check succeeded within expected HTTP status bounds."
            >
              <p className="text-xs font-medium text-[var(--text-muted)]">Operational</p>
              <p
                className={cn(
                  'font-mono text-2xl font-semibold tracking-tight tabular-nums leading-none',
                  data.statusBreakdown.up > 0 ? 'text-[var(--status-up)]' : 'text-[var(--text-primary)]'
                )}
              >
                {data.statusBreakdown.up}
                <span className="text-sm font-normal text-[var(--text-muted)]">/{data.monitorsCount}</span>
              </p>
              <p className="text-xs text-[var(--text-muted)] tabular-nums truncate">
                {data.statusBreakdown.paused} paused · {data.statusBreakdown.pending} pending
              </p>
            </div>

            <div
              className="p-4 sm:px-5 space-y-1.5"
              title="Monitors currently failing or experiencing degraded responses."
            >
              <p className="text-xs font-medium text-[var(--text-muted)]">Degraded / Down</p>
              <p
                className={cn(
                  'font-mono text-2xl font-semibold tracking-tight tabular-nums leading-none',
                  data.statusBreakdown.down > 0
                    ? 'text-[var(--status-down)]'
                    : data.statusBreakdown.degraded > 0
                      ? 'text-[var(--status-degraded)]'
                      : 'text-[var(--text-primary)]'
                )}
              >
                {issueCount}
              </p>
              <p className="text-xs text-[var(--text-muted)] tabular-nums truncate">
                {data.statusBreakdown.down} down · {data.statusBreakdown.degraded} degraded
              </p>
            </div>

            <div
              className="p-4 sm:px-5 space-y-1.5"
              title={`Percentage of persisted HTTP checks that passed during the last ${periodMeta.label}.`}
            >
              <p className="text-xs font-medium text-[var(--text-muted)]">Uptime ({periodMeta.shortLabel})</p>
              <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums leading-none text-[var(--text-primary)]">
                {formatUptime(activeStats.uptimePct)}
              </p>
              <p className="text-xs text-[var(--text-muted)] tabular-nums truncate">
                {activeStats.totalChecks > 0
                  ? `${activeStats.successfulChecks}/${activeStats.totalChecks} checks passed`
                  : 'No checks in window'}
              </p>
            </div>

            <div
              className="p-4 sm:px-5 space-y-1.5"
              title={`Mean and 95th percentile latency across recorded checks in the last ${periodMeta.label}.`}
            >
              <p className="text-xs font-medium text-[var(--text-muted)]">Latency ({periodMeta.shortLabel})</p>
              <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums leading-none text-[var(--text-primary)]">
                {formatLatency(activeStats.avgLatencyMs)}
              </p>
              <p className="text-xs text-[var(--text-muted)] tabular-nums truncate">
                p95 {formatLatency(activeStats.p95LatencyMs)}
              </p>
            </div>

            <div
              className="p-4 sm:px-5 space-y-1.5 col-span-2 sm:col-span-1"
              title="Incidents currently in active or acknowledged state."
            >
              <p className="text-xs font-medium text-[var(--text-muted)]">Active Incidents</p>
              <p
                className={cn(
                  'font-mono text-2xl font-semibold tracking-tight tabular-nums leading-none',
                  data.activeIncidentsCount > 0 ? 'text-[var(--status-down)]' : 'text-[var(--text-primary)]'
                )}
              >
                {data.activeIncidentsCount}
              </p>
              <p className="text-xs text-[var(--text-muted)] tabular-nums truncate">
                {data.activeIncidentsCount === 0 ? 'No open incidents' : 'Needs triage'}
              </p>
            </div>
          </div>
        </Card>
      </section>

      {showChecklist ? (
        <OnboardingChecklist
          steps={onboardingSteps}
          onNavigate={onNavigate}
          onDismiss={handleDismissGuide}
        />
      ) : null}

      {data.monitorsCount === 0 ? (
        <Card variant="elevated" className="overflow-hidden">
          <div className="p-6 sm:p-8">
            <div className="max-w-2xl">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                Let&apos;s get your first service monitored.
              </h2>
              <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                Add a website or API endpoint and Loop will start tracking its availability.
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)] rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
              {[
                {
                  step: '01',
                  title: 'Create a monitor',
                  desc: 'Register a public website or REST API endpoint. Loop validates DNS targets against private IP ranges.',
                  icon: ShieldCheck,
                },
                {
                  step: '02',
                  title: 'Configure checks',
                  desc: 'Pick GET or HEAD, polling interval (30s–3600s), timeout, expected HTTP codes, and failure threshold.',
                  icon: Clock,
                },
                {
                  step: '03',
                  title: 'Track service health',
                  desc: 'Inspect real latency trends, open/resolve incidents, link deployments, and publish status pages.',
                  icon: Rocket,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.step} className="p-5 space-y-2">
                    <div className="flex items-center justify-between text-xs font-mono font-semibold text-[var(--accent-signal)]">
                      <span>{item.step}</span>
                      <Icon className="w-4 h-4 text-[var(--text-muted)]" aria-hidden="true" />
                    </div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </h3>
                    <p className="text-xs leading-5 text-[var(--text-muted)]">{item.desc}</p>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button variant="primary" onClick={() => onNavigate('/monitors/new')}>
                <Plus className="w-4 h-4" aria-hidden="true" />
                Create your first monitor
              </Button>
              <Button
                variant="outline"
                loading={addingStarter}
                onClick={() => void handleAddStarter()}
              >
                {addingStarter ? 'Adding starter checks...' : 'Add starter public checks'}
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <>
          {/* Asymmetric Telemetry Canvas: 8-col Latency & Strip + 4-col Fleet Posture */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <Card className="lg:col-span-8 flex flex-col">
              <CardHeader className="sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <CardTitle>Response time &amp; availability (24h)</CardTitle>
                  <CardDescription>
                    Bucketed history reflects the last 24 hours of recorded checks.
                  </CardDescription>
                </div>
                <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums shrink-0">
                  {activeStats.minLatencyMs !== null && activeStats.maxLatencyMs !== null
                    ? `${periodMeta.shortLabel} range: ${formatLatency(activeStats.minLatencyMs)}–${formatLatency(activeStats.maxLatencyMs)}`
                    : 'No latency range recorded'}
                </span>
              </CardHeader>
              <CardContent className="space-y-6 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-2">
                    <span className="font-medium text-[var(--text-secondary)]">
                      24-hour availability strip
                    </span>
                    <span className="font-mono tabular-nums">24 hours ago → Now</span>
                  </div>
                  <AvailabilityStrip
                    buckets={data.latencyBuckets}
                    heightClass="h-6"
                    showLegend
                    label="Workspace 24-hour availability across all monitors"
                  />
                </div>

                {chartData.length > 0 ? (
                  <>
                    <div
                      className="h-[220px] w-full"
                      role="img"
                      aria-label="Average response time in milliseconds across the last 24 hours"
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                          <defs>
                            <linearGradient id="loopDashboardLatencyGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={chartStroke} stopOpacity={0.22} />
                              <stop offset="95%" stopColor={chartStroke} stopOpacity={0.01} />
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
                            labelStyle={CHART_THEME.tooltipLabelStyle}
                            itemStyle={CHART_THEME.tooltipItemStyle}
                          />
                          <Area
                            type="monotone"
                            dataKey="latency"
                            name="Avg Latency (ms)"
                            stroke={chartStroke}
                            strokeWidth={2}
                            dot={{ r: chartData.length < 4 ? 4 : 2, fill: chartStroke, strokeWidth: 0 }}
                            activeDot={{ r: 5, fill: chartStroke }}
                            fillOpacity={1}
                            fill="url(#loopDashboardLatencyGrad)"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                    {chartSummary ? <p className="sr-only">{chartSummary}</p> : null}
                  </>
                ) : (
                  <div className="py-10 text-center rounded-[var(--radius-md)] border border-dashed border-[var(--border-default)] bg-[var(--surface-subtle)]/40 text-sm text-[var(--text-muted)]">
                    Latency samples will appear here once checks complete for your monitors.
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Right 4 cols: Fleet Posture & Triage Summary */}
            <Card className="lg:col-span-4 flex flex-col justify-between">
              <CardHeader>
                <CardTitle>Fleet posture</CardTitle>
                <CardDescription>Live state distribution &amp; quota</CardDescription>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  {/* Proportional Health Composition Bar */}
                  <div className="space-y-2">
                    <div
                      className="h-2.5 w-full rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] overflow-hidden flex"
                      role="img"
                      aria-label={`Fleet posture across ${data.monitorsCount} monitor${data.monitorsCount === 1 ? '' : 's'}: ${data.statusBreakdown.up} operational (${upPct}%), ${data.statusBreakdown.degraded} degraded (${degradedPct}%), ${data.statusBreakdown.down} down (${downPct}%), ${data.statusBreakdown.paused + data.statusBreakdown.pending} paused or pending.`}
                    >
                      {upPct > 0 ? (
                        <div
                          className="h-full bg-[var(--status-up-solid)]"
                          style={{ width: `${upPct}%` }}
                          title={`Operational: ${data.statusBreakdown.up}`}
                          aria-hidden="true"
                        />
                      ) : null}
                      {degradedPct > 0 ? (
                        <div
                          className="h-full bg-[var(--status-degraded-solid)]"
                          style={{ width: `${degradedPct}%` }}
                          title={`Degraded: ${data.statusBreakdown.degraded}`}
                          aria-hidden="true"
                        />
                      ) : null}
                      {downPct > 0 ? (
                        <div
                          className="h-full bg-[var(--status-down-solid)]"
                          style={{ width: `${downPct}%` }}
                          title={`Down: ${data.statusBreakdown.down}`}
                          aria-hidden="true"
                        />
                      ) : null}
                    </div>
                    <dl className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)] text-xs">
                      <div className="py-2 flex items-center justify-between">
                        <dt className="text-[var(--text-secondary)]">Operational</dt>
                        <dd className="font-mono font-semibold tabular-nums text-[var(--status-up)]">
                          {data.statusBreakdown.up}
                          {data.monitorsCount > 0 ? (
                            <span className="ml-1.5 font-normal text-[var(--text-muted)]">
                              ({upPct}%)
                            </span>
                          ) : null}
                        </dd>
                      </div>
                      <div className="py-2 flex items-center justify-between">
                        <dt className="text-[var(--text-secondary)]">Degraded</dt>
                        <dd className="font-mono font-semibold tabular-nums text-[var(--status-degraded)]">
                          {data.statusBreakdown.degraded}
                          {data.monitorsCount > 0 ? (
                            <span className="ml-1.5 font-normal text-[var(--text-muted)]">
                              ({degradedPct}%)
                            </span>
                          ) : null}
                        </dd>
                      </div>
                      <div className="py-2 flex items-center justify-between">
                        <dt className="text-[var(--text-secondary)]">Down</dt>
                        <dd className="font-mono font-semibold tabular-nums text-[var(--status-down)]">
                          {data.statusBreakdown.down}
                          {data.monitorsCount > 0 ? (
                            <span className="ml-1.5 font-normal text-[var(--text-muted)]">
                              ({downPct}%)
                            </span>
                          ) : null}
                        </dd>
                      </div>
                      <div className="py-2 flex items-center justify-between">
                        <dt className="text-[var(--text-secondary)]">Paused / Pending</dt>
                        <dd className="font-mono font-semibold tabular-nums text-[var(--text-muted)]">
                          {data.statusBreakdown.paused + data.statusBreakdown.pending}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Quota readout */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--text-muted)]">Workspace monitor quota</span>
                      <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                        {data.monitorsCount}/{data.monitorsQuota}
                      </span>
                    </div>
                    <div
                      className="h-1.5 w-full rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] overflow-hidden"
                      role="progressbar"
                      aria-valuenow={data.monitorsCount}
                      aria-valuemin={0}
                      aria-valuemax={data.monitorsQuota}
                      aria-label="Workspace monitor quota usage"
                    >
                      <div
                        className="h-full bg-[var(--accent-signal)]"
                        style={{ width: `${quotaPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Slowest / Quick Inspect Footer */}
                {slowestMonitor ? (
                  <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
                    <p className="text-xs font-medium text-[var(--text-muted)]">
                      Highest recorded latency
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate(`/monitors/${slowestMonitor.id}`)}
                      className="w-full p-2.5 -mx-1 rounded-[var(--radius-md)] hover:bg-[var(--surface-subtle)] transition-colors flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {slowestMonitor.name}
                        </p>
                        <p className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                          {formatLatency(slowestMonitor.lastLatencyMs)}
                        </p>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>

          {/* Service Health Table (desktop) + Cards (mobile) */}
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-4">
              <div>
                <CardTitle>Service health</CardTitle>
                <CardDescription>
                  Showing up to {data.monitors.length} of {data.monitorsCount} configured monitors
                </CardDescription>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('/monitors')}>
                <span>View all</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            </CardHeader>

            {/* Desktop table */}
            <div className="hidden md:block">
              <Table wrapperClassName="border-0 rounded-none rounded-b-[var(--radius-lg)]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Service</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead align="right">Last HTTP</TableHead>
                    <TableHead align="right">Latency</TableHead>
                    <TableHead align="right">Last Checked</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.monitors.map((m) => (
                    <TableRow
                      key={m.id}
                      onClick={() => onNavigate(`/monitors/${m.id}`)}
                      className="cursor-pointer"
                    >
                      <TableCell>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onNavigate(`/monitors/${m.id}`);
                          }}
                          className="text-left group cursor-pointer max-w-[360px]"
                        >
                          <p className="font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-signal)] transition-colors truncate">
                            {m.name}
                          </p>
                          <p className="text-xs font-mono text-[var(--text-muted)] truncate">
                            {m.httpMethod} {m.url}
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
                      <TableCell numeric>{m.lastStatusCode ?? '—'}</TableCell>
                      <TableCell numeric>{formatLatency(m.lastLatencyMs)}</TableCell>
                      <TableCell align="right" className="text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                        {formatRelative(m.lastCheckedAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile stacked cards */}
            <ul className="md:hidden divide-y divide-[var(--border-subtle)]">
              {data.monitors.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/monitors/${m.id}`)}
                    className="w-full p-4 text-left hover:bg-[var(--surface-subtle)]/60 transition-colors cursor-pointer space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[var(--text-primary)] truncate">
                          {m.name}
                        </p>
                        <p className="text-xs font-mono text-[var(--text-muted)] truncate">
                          {m.url}
                        </p>
                      </div>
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
                    <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
                      <span className="font-mono">
                        HTTP {m.lastStatusCode ?? '—'} · {formatLatency(m.lastLatencyMs)}
                      </span>
                      <span>{formatRelative(m.lastCheckedAt)}</span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </Card>

          {/* Bottom Split: Recent Incidents + Recent Deployments */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="flex flex-col">
              <CardHeader className="flex-row items-center justify-between gap-4">
                <div>
                  <CardTitle>Recent incidents</CardTitle>
                  <CardDescription>Latest automated failure detections</CardDescription>
                </div>
                <Button variant="ghost" size="sm" onClick={() => onNavigate('/incidents')}>
                  <span>View all</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Button>
              </CardHeader>
              {data.recentIncidents.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                  No incidents recorded for your monitors.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {data.recentIncidents.map((inc) => (
                    <li key={inc.id}>
                      <button
                        type="button"
                        onClick={() => onNavigate(`/incidents/${inc.id}`)}
                        className="w-full px-5 py-3.5 text-left hover:bg-[var(--surface-subtle)]/60 transition-colors flex items-center justify-between gap-4 cursor-pointer min-h-14"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {inc.title}
                          </p>
                          <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums truncate">
                            {inc.monitor_name} · {formatRelative(inc.started_at)}
                          </p>
                        </div>
                        <StatusLabel status={inc.status} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="flex flex-col">
              <CardHeader className="flex-row items-center justify-between gap-4">
                <div>
                  <CardTitle>Recent deployments</CardTitle>
                  <CardDescription>Manual entries and verified webhooks</CardDescription>
                </div>
                <Button variant="ghost" size="sm" onClick={() => onNavigate('/deployments')}>
                  <span>View all</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Button>
              </CardHeader>
              {data.recentDeployments.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                  No deployments recorded yet.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {data.recentDeployments.map((dep) => (
                    <li key={dep.id}>
                      <button
                        type="button"
                        onClick={() => onNavigate('/deployments')}
                        className="w-full px-5 py-3.5 text-left hover:bg-[var(--surface-subtle)]/60 transition-colors flex items-center justify-between gap-4 cursor-pointer min-h-14"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {dep.app_name}{' '}
                            <span className="font-mono text-xs font-normal text-[var(--text-muted)]">
                              {dep.version}
                            </span>
                          </p>
                          <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums truncate">
                            {dep.environment} ·{' '}
                            <span className="font-mono">{dep.commit_sha.slice(0, 7)}</span> ·{' '}
                            {formatRelative(dep.deployed_at)}
                          </p>
                        </div>
                        <StatusLabel status={dep.result} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
