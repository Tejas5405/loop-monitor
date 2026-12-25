import React, { useState } from 'react';
import { Activity, GitCommitHorizontal } from 'lucide-react';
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
import { AvailabilityStrip, cn, StatusLabel } from '../ui';
import {
  SAMPLE_ACTIVITY,
  SAMPLE_BUCKETS_API,
  SAMPLE_BUCKETS_CHECKOUT,
  SAMPLE_BUCKETS_WEB,
  SAMPLE_INCIDENTS,
  SAMPLE_LATENCY_CHECKOUT_SERIES,
  SAMPLE_LATENCY_SERIES,
  SAMPLE_LATENCY_WEB_SERIES,
  SAMPLE_MONITORS,
  type SampleLatencyPoint,
} from './sampleData';

interface ServiceTelemetryConfig {
  buckets: typeof SAMPLE_BUCKETS_API;
  series: SampleLatencyPoint[];
  peakNote: string;
  correlatedNote: string;
}

const SERVICE_TELEMETRY: Record<string, ServiceTelemetryConfig> = {
  'sample-api': {
    buckets: SAMPLE_BUCKETS_API,
    series: SAMPLE_LATENCY_SERIES,
    peakNote: 'Peak 286 ms at 12:00 UTC · 150 ms SLA target',
    correlatedNote: 'Release v2.4.1 deployed 22m ago · 118 ms current',
  },
  'sample-web': {
    buckets: SAMPLE_BUCKETS_WEB,
    series: SAMPLE_LATENCY_WEB_SERIES,
    peakNote: 'Peak 88 ms at 12:00 UTC · Well under 150 ms target',
    correlatedNote: 'Release v3.2.0 nominal · 100.00% recorded checks passed',
  },
  'sample-checkout': {
    buckets: SAMPLE_BUCKETS_CHECKOUT,
    series: SAMPLE_LATENCY_CHECKOUT_SERIES,
    peakNote: 'Peak 412 ms at 12:00 UTC · Exceeded 150 ms SLA target',
    correlatedNote: 'Correlates with v1.18.0 rollout · Incident acknowledged',
  },
};

export function HeroPreview() {
  const previewServices = SAMPLE_MONITORS.slice(0, 3);
  const [selectedId, setSelectedId] = useState<string>(previewServices[0].id);
  const selectedService =
    previewServices.find((s) => s.id === selectedId) ?? previewServices[0];
  const telemetry = SERVICE_TELEMETRY[selectedService.id] ?? SERVICE_TELEMETRY['sample-api'];
  const recentIncident = SAMPLE_INCIDENTS[0];

  return (
    <div
      className="rounded-[var(--radius-xl)] border border-[var(--border-default)] bg-[var(--surface-elevated)] p-3 sm:p-5 shadow-[var(--shadow-sm)]"
      aria-label="Interactive illustrative Loop monitoring workspace preview"
    >
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-elevated)] shadow-[var(--shadow-xs)] overflow-hidden">
        {/* Instrument header bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 bg-[var(--surface-elevated)]">
          <div className="flex items-center gap-2">
            <Activity className="w-3.5 h-3.5 text-[var(--accent-signal)]" aria-hidden="true" />
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Workspace telemetry console
            </span>
          </div>
          <span className="text-xs text-[var(--text-muted)]">
            Illustrative sample workspace — click a service row to inspect
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)]">
          {/* Left 5 cols: Service selector + 36-interval availability strip */}
          <div className="lg:col-span-5 p-4 sm:p-5 flex flex-col justify-between gap-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-primary)]">Monitored endpoints</span>
                <span className="font-mono tabular-nums text-[var(--text-muted)]">3 sample monitors</span>
              </div>

              <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
                {previewServices.map((svc) => {
                  const isSelected = svc.id === selectedService.id;
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => setSelectedId(svc.id)}
                      aria-pressed={isSelected}
                      className={cn(
                        'w-full px-2.5 py-2.5 flex items-center justify-between gap-3 text-xs text-left transition-colors duration-[var(--duration-fast)] cursor-pointer',
                        isSelected
                          ? 'bg-[var(--surface-subtle)]/65 text-[var(--text-primary)]'
                          : 'hover:bg-[var(--surface-subtle)]/40'
                      )}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--text-primary)] truncate flex items-center gap-2">
                          <span>{svc.name}</span>
                          {isSelected ? (
                            <span className="text-[11px] font-mono font-medium text-[var(--accent-signal)]">
                              Active
                            </span>
                          ) : null}
                        </p>
                        <p className="font-mono text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                          {svc.method} · every {svc.intervalSec}s
                        </p>
                      </div>
                      <div className="flex items-center gap-3.5 shrink-0">
                        <span className="hidden sm:inline font-mono tabular-nums text-[var(--text-secondary)]">
                          {svc.avgLatencyMs} ms
                        </span>
                        <StatusLabel status={svc.status} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs">
                <span className="font-semibold text-[var(--text-primary)]">
                  {selectedService.name} availability
                </span>
                <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                  {selectedService.uptime24h.toFixed(2)}% (24h)
                </span>
              </div>
              <AvailabilityStrip
                buckets={telemetry.buckets}
                heightClass="h-5"
                showLegend
                label={`Illustrative availability strip for ${selectedService.name}`}
              />
            </div>
          </div>

          {/* Right 7 cols: Dynamic response time distribution + correlated deployment/incident feed */}
          <div className="lg:col-span-7 p-4 sm:p-5 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs">
                <span className="font-semibold text-[var(--text-primary)]">
                  {selectedService.name} · Response latency (24h)
                </span>
                <span className="font-mono tabular-nums text-[var(--text-muted)]">
                  {telemetry.peakNote}
                </span>
              </div>

              <div className="h-40 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={telemetry.series}
                    margin={{ top: 8, right: 6, left: -24, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="heroLatencyFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--chart-secondary)" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="var(--chart-secondary)" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="time"
                      tick={{ fontSize: 10, fill: 'var(--chart-tick)' }}
                      axisLine={false}
                      tickLine={false}
                      interval={2}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: 'var(--chart-tick)' }}
                      axisLine={false}
                      tickLine={false}
                      domain={[0, 450]}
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
                      fill="url(#heroLatencyFill)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="pt-3.5 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Deployment context
                  </span>
                  <GitCommitHorizontal className="w-3.5 h-3.5 text-[var(--accent-signal)] shrink-0" aria-hidden="true" />
                </div>
                <p className="text-[var(--text-secondary)] leading-relaxed">{telemetry.correlatedNote}</p>
                <p className="font-mono text-[11px] text-[var(--text-muted)] leading-relaxed">
                  {SAMPLE_ACTIVITY[0].time} UTC · {SAMPLE_ACTIVITY[0].event}
                </p>
              </div>

              <div className="space-y-1 min-w-0 sm:pl-4 sm:border-l sm:border-[var(--border-subtle)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Incident · {recentIncident.service}
                  </span>
                  <StatusLabel status={recentIncident.status} />
                </div>
                <p className="text-[var(--text-secondary)] leading-relaxed">{recentIncident.summary}</p>
                <p className="font-mono text-[11px] text-[var(--text-muted)] leading-relaxed">
                  {recentIncident.consecutiveFailures} consecutive checks · {recentIncident.notification}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
