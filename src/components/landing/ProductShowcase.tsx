import React, { useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, GitCommitHorizontal } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AvailabilityStrip,
  Button,
  Card,
  CardContent,
  cn,
  StatusLabel,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '../ui';
import {
  SAMPLE_ACTIVITY,
  SAMPLE_BUCKETS_API,
  SAMPLE_BUCKETS_CHECKOUT,
  SAMPLE_BUCKETS_WEB,
  SAMPLE_CHECK_BREAKDOWN,
  SAMPLE_DEPLOYMENTS,
  SAMPLE_INCIDENTS,
  SAMPLE_LATENCY_SERIES,
  SAMPLE_MONITORS,
} from './sampleData';

interface ProductShowcaseProps {
  onNavigate: (path: string) => void;
  publicStatusCount?: number;
}

export function ProductShowcase({ onNavigate, publicStatusCount = 0 }: ProductShowcaseProps) {
  const [selectedEventIdx, setSelectedEventIdx] = useState(0);
  const [selectedMonitorId, setSelectedMonitorId] = useState(SAMPLE_MONITORS[0].id);

  const selectedEvent = SAMPLE_ACTIVITY[selectedEventIdx] ?? SAMPLE_ACTIVITY[0];
  const selectedMonitor =
    SAMPLE_MONITORS.find((row) => row.id === selectedMonitorId) ?? SAMPLE_MONITORS[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[var(--accent-signal)]">
            Interactive workspace tour
          </p>
          <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            Every monitoring workflow in one interface
          </h2>
          <p className="mt-2 text-sm sm:text-base text-[var(--text-muted)] max-w-2xl">
            Inspect the six operational views engineers use to verify probes, correlate releases,
            triage incidents, and share status updates.
          </p>
        </div>
        <p className="text-xs font-mono text-[var(--text-muted)] shrink-0">
          Illustrative sample workspace
        </p>
      </div>

      <Tabs defaultValue="dashboard" variant="pill">
        <TabsList label="Product workspace views" className="max-w-full justify-start">
          <TabsTrigger value="dashboard">Overview</TabsTrigger>
          <TabsTrigger value="monitors">Monitors</TabsTrigger>
          <TabsTrigger value="incidents">Incidents</TabsTrigger>
          <TabsTrigger value="analytics">Uptime math</TabsTrigger>
          <TabsTrigger value="deployments">Deployments</TabsTrigger>
          <TabsTrigger value="status">Public status</TabsTrigger>
        </TabsList>

        {/* Overview */}
        <TabsContent value="dashboard">
          <Card variant="default" className="overflow-hidden">
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[var(--border-subtle)] border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
              {[
                { label: 'Active monitors', value: '4', meta: '3 up · 1 degraded' },
                { label: 'Open incidents', value: '1', meta: 'Deduplicated by rule' },
                { label: 'Sample 24h checks', value: '1,432', meta: '1,426 passed' },
                { label: 'Avg response', value: '134 ms', meta: 'p95 286 ms' },
              ].map((metric) => (
                <div key={metric.label} className="p-4 sm:px-5 space-y-0.5">
                  <p className="text-xs text-[var(--text-muted)]">{metric.label}</p>
                  <p className="font-mono text-xl sm:text-2xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
                    {metric.value}
                  </p>
                  <p className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                    {metric.meta}
                  </p>
                </div>
              ))}
            </div>

            <CardContent className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-5 sm:p-6">
              <div className="lg:col-span-7 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Response latency (24h sample)
                  </h3>
                  <span className="font-mono text-[var(--text-muted)]">150 ms SLA target</span>
                </div>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={SAMPLE_LATENCY_SERIES}
                      margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="showcaseDashFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--chart-secondary)" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="var(--chart-secondary)" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="time"
                        tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: 'var(--chart-tick)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <ReferenceLine
                        y={150}
                        stroke="var(--status-degraded-solid)"
                        strokeDasharray="4 4"
                        strokeOpacity={0.7}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--chart-tooltip-bg)',
                          borderColor: 'var(--chart-tooltip-border)',
                          color: 'var(--chart-tooltip-text)',
                          borderRadius: '0.5rem',
                          fontSize: '0.75rem',
                        }}
                        formatter={(value) => [`${String(value)} ms`, 'Latency']}
                      />
                      <Area
                        type="monotone"
                        dataKey="latencyMs"
                        stroke="var(--chart-secondary)"
                        strokeWidth={2}
                        fill="url(#showcaseDashFill)"
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Recent monitoring events
                  </h3>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    Click to inspect
                  </span>
                </div>
                <ul className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
                  {SAMPLE_ACTIVITY.map((entry, idx) => {
                    const isSelected = idx === selectedEventIdx;
                    const isWarning =
                      entry.event.includes('Latency') || entry.event.includes('Incident');
                    const isRelease = entry.event.includes('Deployment');
                    return (
                      <li key={`${entry.time}-${entry.event}`}>
                        <button
                          type="button"
                          onClick={() => setSelectedEventIdx(idx)}
                          aria-pressed={isSelected}
                          className={cn(
                            'w-full px-2.5 py-2.5 text-left text-xs space-y-0.5 transition-colors duration-[var(--duration-fast)] cursor-pointer',
                            isSelected
                              ? 'bg-[var(--surface-subtle)]/70'
                              : 'hover:bg-[var(--surface-subtle)]/35'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                              {isWarning ? (
                                <AlertTriangle
                                  className="w-3.5 h-3.5 text-[var(--status-degraded)] shrink-0"
                                  aria-hidden="true"
                                />
                              ) : isRelease ? (
                                <GitCommitHorizontal
                                  className="w-3.5 h-3.5 text-[var(--accent-signal)] shrink-0"
                                  aria-hidden="true"
                                />
                              ) : (
                                <CheckCircle2
                                  className="w-3.5 h-3.5 text-[var(--status-up)] shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                              <span>{entry.service}</span>
                            </span>
                            <span className="font-mono tabular-nums text-[var(--text-muted)]">
                              {entry.time} UTC
                            </span>
                          </div>
                          <p className="text-[var(--text-secondary)] pl-5">{entry.event}</p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <p className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/40 px-3 py-2 text-xs text-[var(--text-secondary)]">
                  <span className="font-medium text-[var(--text-primary)]">
                    {selectedEvent.service} ({selectedEvent.time} UTC):
                  </span>{' '}
                  {selectedEvent.event}
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Monitors */}
        <TabsContent value="monitors">
          <div className="space-y-3">
            <Table aria-label="Sample monitor management table">
              <TableHeader>
                <TableRow>
                  <TableHead>Service</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead align="right">Interval</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead align="right">24h uptime</TableHead>
                  <TableHead align="right">Avg latency</TableHead>
                  <TableHead align="right">Last check</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {SAMPLE_MONITORS.map((row) => {
                  const active = row.id === selectedMonitor.id;
                  return (
                    <TableRow
                      key={row.id}
                      onClick={() => setSelectedMonitorId(row.id)}
                      className={cn(
                        'cursor-pointer transition-colors duration-[var(--duration-fast)]',
                        active && 'bg-[var(--surface-subtle)]/65'
                      )}
                    >
                      <TableCell>
                        <div className="font-medium text-[var(--text-primary)]">{row.name}</div>
                        <div className="text-xs text-[var(--text-muted)]">{row.endpointLabel}</div>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-[var(--text-secondary)]">
                        {row.method}
                      </TableCell>
                      <TableCell numeric>{row.intervalSec}s</TableCell>
                      <TableCell>
                        <StatusLabel status={row.status} />
                      </TableCell>
                      <TableCell numeric>{row.uptime24h.toFixed(2)}%</TableCell>
                      <TableCell numeric>{row.avgLatencyMs} ms</TableCell>
                      <TableCell align="right" className="text-xs text-[var(--text-muted)] whitespace-nowrap">
                        {row.lastChecked}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
              <span>
                Selected monitor:{' '}
                <strong className="font-semibold text-[var(--text-primary)]">
                  {selectedMonitor.name}
                </strong>{' '}
                · {selectedMonitor.endpointLabel}
              </span>
              <span className="font-mono tabular-nums text-[var(--text-muted)]">
                {selectedMonitor.method} every {selectedMonitor.intervalSec}s · {selectedMonitor.uptime24h.toFixed(2)}% 24h uptime
              </span>
            </div>
          </div>
        </TabsContent>

        {/* Incidents */}
        <TabsContent value="incidents">
          <Card variant="default" className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/35 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--text-primary)]">
                Noise-resistant incident deduplication (1–10 consecutive failure threshold)
              </span>
              <span className="font-mono text-[var(--text-muted)]">
                One active incident per outage, resolved automatically
              </span>
            </div>
            <CardContent className="divide-y divide-[var(--border-subtle)]">
              {SAMPLE_INCIDENTS.map((incident) => (
                <div
                  key={incident.id}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {incident.service}
                      </span>
                      <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                      <StatusLabel status={incident.status} />
                    </div>
                    <p className="text-sm text-[var(--text-secondary)]">{incident.summary}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {incident.startedAt} · Threshold {incident.consecutiveFailures} failures ·{' '}
                      {incident.notification}
                    </p>
                  </div>
                  <div className="text-xs font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                    Duration: {incident.duration}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Honest Uptime Math */}
        <TabsContent value="analytics">
          <Card variant="default" className="overflow-hidden">
            <CardContent className="space-y-6 p-5 sm:p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
                <div>
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    Verified 24h availability formula (no interpolated or inflated gaps)
                  </p>
                  <p className="font-display text-2xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)] mt-0.5">
                    99.58%{' '}
                    <span className="text-sm font-normal text-[var(--text-muted)]">
                      · 1,426 of 1,432 checks passed
                    </span>
                  </p>
                </div>
                <div className="px-3.5 py-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] font-mono text-xs text-[var(--text-primary)] shrink-0">
                  uptime_pct = (passed / recorded) × 100
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pb-5 border-b border-[var(--border-subtle)]">
                {SAMPLE_CHECK_BREAKDOWN.map((item) => (
                  <div key={item.label} className="space-y-0.5">
                    <p className="text-xs text-[var(--text-muted)]">{item.label}</p>
                    <p className="font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="space-y-5">
                {[
                  {
                    name: 'Public API',
                    buckets: SAMPLE_BUCKETS_API,
                    uptime: '99.28% (sample)',
                    showLegend: false,
                  },
                  {
                    name: 'Marketing Site',
                    buckets: SAMPLE_BUCKETS_WEB,
                    uptime: '100.00% (sample)',
                    showLegend: false,
                  },
                  {
                    name: 'Checkout Service',
                    buckets: SAMPLE_BUCKETS_CHECKOUT,
                    uptime: '98.42% (sample)',
                    showLegend: true,
                  },
                ].map((series) => (
                  <div key={series.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--text-primary)]">{series.name}</span>
                      <span className="font-mono tabular-nums text-[var(--text-muted)]">
                        {series.uptime}
                      </span>
                    </div>
                    <AvailabilityStrip
                      buckets={series.buckets}
                      heightClass="h-6"
                      showLegend={series.showLegend}
                      label={`Illustrative availability for ${series.name}`}
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Deployments */}
        <TabsContent value="deployments">
          <Table aria-label="Sample deployment history table">
            <TableHeader>
              <TableRow>
                <TableHead>Service</TableHead>
                <TableHead>Version</TableHead>
                <TableHead>Branch / commit</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Source</TableHead>
                <TableHead align="right">Recorded</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {SAMPLE_DEPLOYMENTS.map((dep) => (
                <TableRow key={dep.id}>
                  <TableCell className="font-medium text-[var(--text-primary)]">
                    {dep.service}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{dep.version}</TableCell>
                  <TableCell className="font-mono text-xs text-[var(--text-muted)]">
                    {dep.branch} · {dep.commit}
                  </TableCell>
                  <TableCell>
                    <StatusLabel status={dep.status} />
                  </TableCell>
                  <TableCell className="text-xs text-[var(--text-muted)]">{dep.author}</TableCell>
                  <TableCell align="right" className="text-xs text-[var(--text-muted)] whitespace-nowrap">
                    {dep.timestamp}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TabsContent>

        {/* Public Status Pages */}
        <TabsContent value="status">
          <Card variant="default">
            <CardContent className="space-y-5 p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">
                      Example Engineering Status
                    </h3>
                    <StatusLabel status="degraded" label="Partial degradation" />
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Privacy-filtered view · Target URLs and private details hidden ·{' '}
                    {publicStatusCount > 0
                      ? `${publicStatusCount} live page${publicStatusCount === 1 ? '' : 's'} published`
                      : 'Ready to publish a custom status page'}
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => onNavigate('/status')}>
                  <span>Open status directory</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Button>
              </div>

              <div className="divide-y divide-[var(--border-subtle)]">
                {[
                  { name: 'Public API', status: 'up' as const, buckets: SAMPLE_BUCKETS_API, legend: false },
                  { name: 'Marketing Site', status: 'up' as const, buckets: SAMPLE_BUCKETS_WEB, legend: false },
                  { name: 'Checkout Service', status: 'degraded' as const, buckets: SAMPLE_BUCKETS_CHECKOUT, legend: true },
                ].map((component) => (
                  <div key={component.name} className="py-4 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="font-medium text-[var(--text-primary)]">
                        {component.name}
                      </span>
                      <StatusLabel status={component.status} />
                    </div>
                    <AvailabilityStrip
                      buckets={component.buckets}
                      heightClass="h-5"
                      showLegend={component.legend}
                      label={`Illustrative public status timeline for ${component.name}`}
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
