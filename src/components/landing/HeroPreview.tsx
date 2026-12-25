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
import { AvailabilityStrip, Card, StatusLabel } from '../ui';
import {
  SAMPLE_ACTIVITY,
  SAMPLE_BUCKETS_API,
  SAMPLE_INCIDENTS,
  SAMPLE_LATENCY_SERIES,
  SAMPLE_MONITORS,
} from './sampleData';

export function HeroPreview() {
  const previewServices = SAMPLE_MONITORS.slice(0, 3);
  const recentIncident = SAMPLE_INCIDENTS[0];

  return (
    <Card
      variant="elevated"
      className="overflow-hidden flex flex-col justify-between"
      aria-label="Illustrative Loop monitoring workspace preview"
    >
      {/* Top chrome bar with honest illustrative label */}
      <div className="px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/70 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--text-primary)]">
          Workspace overview
        </span>
        <span className="text-xs text-[var(--text-muted)]">
          Illustrative demo workspace — sample data
        </span>
      </div>

      <div className="p-4 sm:p-5 space-y-5">
        {/* Service status rows */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span className="font-medium text-[var(--text-primary)]">Monitored services</span>
            <span className="font-mono tabular-nums">24h window</span>
          </div>
          <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
            {previewServices.map((svc) => (
              <div
                key={svc.id}
                className="py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[var(--text-primary)] truncate">{svc.name}</p>
                  <p className="text-[var(--text-muted)] truncate">
                    {svc.method} · every {svc.intervalSec}s
                  </p>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="hidden sm:inline font-mono tabular-nums text-[var(--text-secondary)]">
                    {svc.avgLatencyMs} ms
                  </span>
                  <StatusLabel status={svc.status} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Availability bar */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs">
            <span className="font-medium text-[var(--text-primary)]">Public API availability</span>
            <span className="font-mono tabular-nums text-[var(--text-muted)]">
              36 intervals (includes no data)
            </span>
          </div>
          <AvailabilityStrip
            buckets={SAMPLE_BUCKETS_API}
            heightClass="h-5"
            label="Illustrative availability strip showing operational, no data, down, and degraded intervals"
          />
        </div>

        {/* Response time trend chart */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs">
            <span className="font-medium text-[var(--text-primary)]">Response time trend</span>
            <span className="font-mono tabular-nums text-[var(--text-muted)]">ms (sample)</span>
          </div>
          <div className="h-32 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={SAMPLE_LATENCY_SERIES}
                margin={{ top: 6, right: 6, left: -24, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="heroLatencyFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-area-start)" stopOpacity={1} />
                    <stop offset="95%" stopColor="var(--chart-area-end)" stopOpacity={1} />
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
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--chart-tooltip-bg)',
                    borderColor: 'var(--chart-tooltip-border)',
                    color: 'var(--chart-tooltip-text)',
                    borderRadius: '0.5rem',
                    fontSize: '0.75rem',
                  }}
                  formatter={(value) => [`${String(value)} ms`, 'Response time']}
                />
                <Area
                  type="monotone"
                  dataKey="latencyMs"
                  stroke="var(--chart-primary)"
                  strokeWidth={2}
                  fill="url(#heroLatencyFill)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent incident + monitoring activity */}
        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
          <div className="flex items-start justify-between gap-3 text-xs">
            <div className="min-w-0">
              <p className="font-medium text-[var(--text-primary)] truncate">
                Recent incident · {recentIncident.service}
              </p>
              <p className="text-[var(--text-muted)] truncate mt-0.5">
                {recentIncident.summary}
              </p>
            </div>
            <StatusLabel status={recentIncident.status} />
          </div>

          <div className="space-y-1 text-xs text-[var(--text-muted)]">
            {SAMPLE_ACTIVITY.slice(0, 2).map((item) => (
              <div key={`${item.time}-${item.service}`} className="flex items-center gap-2 min-w-0">
                <span className="font-mono tabular-nums shrink-0">{item.time}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">
                  {item.service}: {item.event}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}
