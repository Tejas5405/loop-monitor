import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Check,
  GitCommitHorizontal,
  Scale,
  ShieldCheck,
  X,
} from 'lucide-react';
import { cn } from '../ui';

interface ClarityWorkflow {
  id: string;
  label: string;
  headline: string;
  icon: React.ElementType;
  withoutLoop: string;
  withLoop: string;
  traceTitle: string;
  traceBadge: string;
  events: Array<{
    step: string;
    detail: string;
    result: string;
    ok: boolean;
  }>;
}

const WORKFLOWS: ClarityWorkflow[] = [
  {
    id: 'probing',
    label: 'Scheduled endpoint checks',
    headline: 'Verify public endpoints on exact schedules',
    icon: ShieldCheck,
    withoutLoop: 'Ad-hoc scripts silently fail on DNS drift, expired TLS, or private redirects.',
    withLoop: 'Dedicated GET & HEAD probes run every 30s–3600s and validate every redirect hop.',
    traceTitle: 'Live probe execution',
    traceBadge: 'Public target guard active',
    events: [
      {
        step: 'Claim 60s schedule window',
        detail: 'Coordinated scheduling avoids duplicate checks',
        result: '00 ms',
        ok: true,
      },
      {
        step: 'Verify destination IP & redirects',
        detail: 'Blocks private, loopback, and local targets',
        result: 'Verified',
        ok: true,
      },
      {
        step: 'Record check outcome & timing',
        detail: 'Stores HTTP status and exact response latency',
        result: '200 OK · 114 ms',
        ok: true,
      },
    ],
  },
  {
    id: 'dedup',
    label: 'Incident deduplication',
    headline: 'End alert fatigue on flaky connections',
    icon: Activity,
    withoutLoop: 'Single-packet blips trigger repeated alert emails and messy duplicate incidents.',
    withLoop: 'Configurable 1–10 failure thresholds open one tracked incident and auto-close on recovery.',
    traceTitle: 'Deduplication rule trace',
    traceBadge: 'Threshold: 3 checks',
    events: [
      {
        step: 'Check #1 timed out',
        detail: 'Transient blip buffered without paging',
        result: '1 / 3',
        ok: false,
      },
      {
        step: 'Checks #2 & #3 failed',
        detail: 'Threshold reached — single incident opened',
        result: 'Alert sent',
        ok: false,
      },
      {
        step: 'Next check returned HTTP 200',
        detail: 'Incident auto-resolved and recovery email sent',
        result: 'Resolved',
        ok: true,
      },
    ],
  },
  {
    id: 'correlation',
    label: 'Release correlation',
    headline: 'Connect latency spikes straight to deploys',
    icon: GitCommitHorizontal,
    withoutLoop: 'Release logs live in CI while outage alerts live separately, slowing root-cause triage.',
    withLoop: 'Signed release webhooks verify delivery signatures and appear on your latency chart.',
    traceTitle: 'Deployment timeline sync',
    traceBadge: 'Signed webhook',
    events: [
      {
        step: 'Verify webhook signature & timestamp',
        detail: 'Rejects expired replays and duplicate deliveries',
        result: 'Verified',
        ok: true,
      },
      {
        step: 'Attach release v2.4.1 to service',
        detail: 'Links commit, branch, and environment metadata',
        result: 'main · 9f3c2a1',
        ok: true,
      },
      {
        step: 'Correlate with latency baseline',
        detail: 'Shows p95 shift directly beside rollout time',
        result: '118 ms → 286 ms',
        ok: true,
      },
    ],
  },
  {
    id: 'honest-math',
    label: 'Honest uptime reporting',
    headline: 'Real recorded availability without padding',
    icon: Scale,
    withoutLoop: 'Paused intervals get smoothed into artificial 100% uptime averages.',
    withLoop: 'Uptime is calculated strictly from recorded checks with unrecorded gaps clearly marked.',
    traceTitle: '24h availability calculation',
    traceBadge: 'Zero synthetic fill',
    events: [
      {
        step: 'Aggregate 1,432 recorded checks',
        detail: 'Only real completed checks enter the denominator',
        result: '1,426 passed',
        ok: true,
      },
      {
        step: 'Isolate paused maintenance window',
        detail: 'Unchecked hours stay marked explicitly as No data',
        result: 'No data',
        ok: true,
      },
      {
        step: 'Compute true SLA & p95 latency',
        detail: 'Exports exact recorded percentage and percentiles',
        result: '99.58% · 286 ms',
        ok: true,
      },
    ],
  },
];

export function OperationalClaritySection() {
  const [activeId, setActiveId] = useState<string>(WORKFLOWS[0].id);
  const active = WORKFLOWS.find((item) => item.id === activeId) ?? WORKFLOWS[0];

  return (
    <div className="space-y-10">
      <div className="max-w-2xl mx-auto text-center space-y-3">
        <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-[var(--text-primary)] [text-wrap:balance]">
          Clean <span className="font-editorial">Visibility.</span>
        </h2>
        <p className="text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
          Compare fragmented monitoring guesswork against Loop&apos;s unified check, incident, and
          release workflow.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left 5 cols: Clean Airy Selector Cards */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          {WORKFLOWS.map((item) => {
            const Icon = item.icon;
            const isSelected = item.id === active.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveId(item.id)}
                aria-pressed={isSelected}
                className={cn(
                  'w-full rounded-2xl border p-4 sm:p-5 text-left flex items-center justify-between gap-4 transition-all duration-[var(--duration-fast)] cursor-pointer',
                  isSelected
                    ? 'border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-[var(--shadow-sm)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)]/65 hover:bg-[var(--surface-elevated)] hover:border-[var(--border-default)]'
                )}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <Icon
                    className={cn(
                      'w-4 h-4 mt-0.5 shrink-0 transition-colors',
                      isSelected ? 'text-[var(--accent-signal)]' : 'text-[var(--text-muted)]'
                    )}
                    aria-hidden="true"
                  />
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-medium text-[var(--text-muted)]">{item.label}</p>
                    <p
                      className={cn(
                        'text-sm leading-snug',
                        isSelected
                          ? 'font-semibold text-[var(--text-primary)]'
                          : 'font-medium text-[var(--text-secondary)]'
                      )}
                    >
                      {item.headline}
                    </p>
                  </div>
                </div>

                <ArrowRight
                  className={cn(
                    'w-4 h-4 shrink-0 transition-transform duration-[var(--duration-fast)]',
                    isSelected
                      ? 'text-[var(--accent-signal)] translate-x-0.5'
                      : 'text-[var(--text-muted)] opacity-40'
                  )}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>

        {/* Right 7 cols: Concise Contrast + Dark Visual Execution Trace */}
        <div className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] shadow-[var(--shadow-sm)] p-6 sm:p-7 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[var(--accent-signal)]">{active.label}</p>
              <h3 className="text-xl font-semibold text-[var(--text-primary)] tracking-tight">
                {active.headline}
              </h3>
            </div>

            {/* Crisp Before / After Contrast */}
            <div className="space-y-2.5 text-sm">
              <div className="flex items-start gap-3 py-2 border-b border-[var(--border-subtle)]">
                <span className="inline-flex items-center gap-1.5 w-28 shrink-0 text-xs font-medium text-[var(--text-muted)] pt-0.5">
                  <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Without Loop</span>
                </span>
                <p className="text-[var(--text-secondary)] leading-relaxed">{active.withoutLoop}</p>
              </div>

              <div className="flex items-start gap-3 py-2">
                <span className="inline-flex items-center gap-1.5 w-28 shrink-0 text-xs font-semibold text-[var(--status-up)] pt-0.5">
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>With Loop</span>
                </span>
                <p className="text-[var(--text-primary)] font-medium leading-relaxed">
                  {active.withLoop}
                </p>
              </div>
            </div>
          </div>

          {/* Theme-aware Visual Execution Trace Panel */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/55 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/80 flex items-center justify-between gap-3 text-xs font-mono">
              <span className="text-[var(--text-secondary)]">{active.traceTitle}</span>
              <span className="font-medium text-[var(--status-up)]">{active.traceBadge}</span>
            </div>

            <div className="divide-y divide-[var(--border-subtle)]">
              {active.events.map((ev, idx) => (
                <div
                  key={ev.step}
                  className="px-4 py-3 flex items-center justify-between gap-4 text-xs"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums pt-0.5 shrink-0">
                      0{idx + 1}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-medium text-[var(--text-primary)] truncate">{ev.step}</p>
                      <p className="text-[var(--text-secondary)] truncate">{ev.detail}</p>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'font-mono text-[11px] font-medium whitespace-nowrap shrink-0',
                      ev.ok ? 'text-[var(--status-up)]' : 'text-[var(--status-degraded)]'
                    )}
                  >
                    {ev.result}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
