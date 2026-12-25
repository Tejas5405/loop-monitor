import React from 'react';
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
  AvailabilityStrip,
  Button,
  Card,
  CardContent,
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
}

export function ProductShowcase({ onNavigate }: ProductShowcaseProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Inside the Loop workspace
          </h2>
          <p className="mt-2 text-sm sm:text-base text-[var(--text-muted)] max-w-2xl">
            Explore the core operational views used to check endpoints, investigate incidents,
            verify releases, and share status updates.
          </p>
        </div>
        <p className="text-xs text-[var(--text-muted)] shrink-0">
          Illustrative demo workspace — sample data
        </p>
      </div>

      <Tabs defaultValue="dashboard">
        <TabsList label="Product workspace views" className="w-full justify-start">
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="monitors">Monitor management</TabsTrigger>
          <TabsTrigger value="incidents">Incident timeline</TabsTrigger>
          <TabsTrigger value="analytics">Uptime analytics</TabsTrigger>
          <TabsTrigger value="deployments">Deployment history</TabsTrigger>
          <TabsTrigger value="status">Public status pages</TabsTrigger>
        </TabsList>

        {/* Dashboard */}
        <TabsContent value="dashboard">
          <Card variant="elevated">
            <CardContent className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pb-5 border-b border-[var(--border-subtle)]">
                {[
                  { label: 'Active monitors', value: '4' },
                  { label: 'Open incidents', value: '1' },
                  { label: 'Sample 24h checks', value: '1,432' },
                  { label: 'Avg response', value: '134 ms' },
                ].map((metric) => (
                  <div key={metric.label} className="space-y-1">
                    <p className="text-xs text-[var(--text-muted)]">{metric.label}</p>
                    <p className="font-display text-2xl font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
                      {metric.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 space-y-3">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Response latency (24h sample)
                  </h3>
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={SAMPLE_LATENCY_SERIES}
                        margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="showcaseDashFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--chart-area-start)" stopOpacity={1} />
                            <stop offset="95%" stopColor="var(--chart-area-end)" stopOpacity={1} />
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
                          stroke="var(--chart-primary)"
                          strokeWidth={2}
                          fill="url(#showcaseDashFill)"
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Recent monitoring activity
                  </h3>
                  <ul className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
                    {SAMPLE_ACTIVITY.map((entry) => (
                      <li key={`${entry.time}-${entry.event}`} className="py-3 text-xs space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[var(--text-primary)]">
                            {entry.service}
                          </span>
                          <span className="font-mono tabular-nums text-[var(--text-muted)]">
                            {entry.time} UTC
                          </span>
                        </div>
                        <p className="text-[var(--text-muted)]">{entry.event}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Monitors */}
        <TabsContent value="monitors">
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
              {SAMPLE_MONITORS.map((row) => (
                <TableRow key={row.id}>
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
              ))}
            </TableBody>
          </Table>
        </TabsContent>

        {/* Incidents */}
        <TabsContent value="incidents">
          <Card variant="elevated">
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

        {/* Analytics */}
        <TabsContent value="analytics">
          <Card variant="elevated">
            <CardContent className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pb-5 border-b border-[var(--border-subtle)]">
                {SAMPLE_CHECK_BREAKDOWN.map((item) => (
                  <div key={item.label} className="space-y-1">
                    <p className="text-xs text-[var(--text-muted)]">{item.label}</p>
                    <p className="font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>
              <div className="space-y-4">
                {[
                  { name: 'Public API', buckets: SAMPLE_BUCKETS_API, uptime: '99.28% (sample)' },
                  { name: 'Marketing Site', buckets: SAMPLE_BUCKETS_WEB, uptime: '100.00% (sample)' },
                  { name: 'Checkout Worker', buckets: SAMPLE_BUCKETS_CHECKOUT, uptime: '98.42% (sample)' },
                ].map((series) => (
                  <div key={series.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--text-primary)]">{series.name}</span>
                      <span className="font-mono tabular-nums text-[var(--text-muted)]">
                        {series.uptime}
                      </span>
                    </div>
                    <AvailabilityStrip
                      buckets={series.buckets}
                      heightClass="h-6"
                      label={`Illustrative availability for ${series.name}`}
                    />
                  </div>
                ))}
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Missing intervals appear in slate as no data instead of being assumed healthy.
              </p>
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
          <Card variant="elevated">
            <CardContent className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">
                      Example Engineering Status
                    </h3>
                    <StatusLabel status="degraded" label="Partial degradation" />
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Scrubbed public view · No internal URLs or headers exposed · Illustrative sample
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => onNavigate('/status')}>
                  Browse live directory
                </Button>
              </div>

              <div className="divide-y divide-[var(--border-subtle)]">
                {[
                  { name: 'Public API', status: 'up' as const, buckets: SAMPLE_BUCKETS_API },
                  { name: 'Marketing Site', status: 'up' as const, buckets: SAMPLE_BUCKETS_WEB },
                  { name: 'Checkout Worker', status: 'degraded' as const, buckets: SAMPLE_BUCKETS_CHECKOUT },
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
