import React, { useState } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { cn } from '../ui';

interface ComparisonScenario {
  id: string;
  index: string;
  label: string;
  gapTitle: string;
  gapDetail: string;
  clarityTitle: string;
  clarityDetail: string;
  mechanism: string;
  traceSteps: Array<{ step: string; detail: string }>;
}

const SCENARIOS: ComparisonScenario[] = [
  {
    id: 'probing',
    index: '01',
    label: 'Probe reliability',
    gapTitle: 'Silent failures from DNS drift, expired TLS, or upstream timeouts',
    gapDetail:
      'Ad-hoc cron jobs and manual curl checks run from shared hosts, miss intermittent TLS errors, or expose internal endpoints.',
    clarityTitle: 'Dedicated scheduled checks with public-destination protection',
    clarityDetail:
      'Background monitoring runs scheduled GET and HEAD checks every 30s–3600s, validating public targets across every redirect.',
    mechanism: 'Background monitoring service · Public target check',
    traceSteps: [
      { step: 'Claim schedule', detail: 'Coordinated scheduling prevents duplicate checks across restarts' },
      { step: 'Validate target', detail: 'Blocks private, loopback, and restricted network addresses' },
      { step: 'Record check', detail: 'Saves HTTP status code, latency, and outcome history' },
    ],
  },
  {
    id: 'dedup',
    index: '02',
    label: 'Incident deduplication',
    gapTitle: 'Flapping endpoints trigger noisy alert storms and duplicate tickets',
    gapDetail:
      'Single-packet drops send repeated emails for the same outage without tracking exact start time or duration.',
    clarityTitle: 'Consecutive failure thresholds with automatic deduplication',
    clarityDetail:
      'Monitors only open one incident after 1–10 consecutive failures, log exact duration, and close automatically on recovery.',
    mechanism: '1–10 failure threshold · Single open incident rule',
    traceSteps: [
      { step: 'Count streak', detail: 'Single transient blips stay isolated without paging' },
      { step: 'Open once', detail: 'Duplicate-prevention rules keep one open incident per monitor' },
      { step: 'Auto-resolve', detail: 'Recovery closes the incident and sends a recovery alert' },
    ],
  },
  {
    id: 'correlation',
    index: '03',
    label: 'Release context',
    gapTitle: 'Release history, check logs, and public status live in disconnected tools',
    gapDetail:
      'Engineers switch between CI logs, uptime spreadsheets, and status pages during live outages.',
    clarityTitle: 'Signed release webhooks alongside latency and incident timelines',
    clarityDetail:
      'Verifies cryptographically signed release events with replay protection directly in the same workspace timeline.',
    mechanism: 'Signed deployment webhook · Replay guard',
    traceSteps: [
      { step: 'Verify signature', detail: 'Validates the release signature and delivery uniqueness' },
      { step: 'Store release', detail: 'Records commit SHA, environment, and release timestamp' },
      { step: 'Correlate view', detail: 'Surfaces deployment markers alongside p95 spikes' },
    ],
  },
  {
    id: 'honest-math',
    index: '04',
    label: 'Availability math',
    gapTitle: 'Missing check intervals smoothed into misleading 100% uptime averages',
    gapDetail:
      'Rounding or filling paused gaps hides unrecorded windows and distorts real SLA compliance.',
    clarityTitle: 'Strict recorded-check calculations and transparent unrecorded gaps',
    clarityDetail:
      'Availability percentages derive strictly from recorded checks while unrecorded periods stay visibly marked as no data.',
    mechanism: 'uptime_pct = (passed ÷ recorded) × 100',
    traceSteps: [
      { step: 'Bucket history', detail: 'Groups 24h, 7d, and 30d checks without synthetic padding' },
      { step: 'Mark gaps', detail: 'Paused or unscheduled windows render explicitly as No data' },
      { step: 'Compute p95', detail: 'Calculates avg, min, max, and 95th percentile latency' },
    ],
  },
];

export function OperationalClaritySection() {
  const [activeId, setActiveId] = useState<string>(SCENARIOS[0].id);
  const active = SCENARIOS.find((item) => item.id === activeId) ?? SCENARIOS[0];

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
        <div className="lg:col-span-7 space-y-2">
          <p className="text-xs font-semibold text-[var(--accent-signal)]">
            Operational clarity
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            Stop piecing together downtime after users report it
          </h2>
        </div>
        <p className="lg:col-span-5 text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
          Select an operational gap to compare legacy monitoring guesswork against Loop&apos;s
          unified check, incident, and release timeline.
        </p>
      </div>

      <div className="rounded-[var(--radius-xl)] border border-[var(--border-default)] bg-[var(--surface-elevated)] overflow-hidden shadow-[var(--shadow-xs)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)]">
          {/* Left 5 cols: Operational gaps selector */}
          <div className="lg:col-span-5 bg-[var(--surface-subtle)]/45 divide-y divide-[var(--border-subtle)]">
            <div className="px-5 py-3 flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)] bg-[var(--surface-subtle)]/75">
              <span>Common operational gaps</span>
              <span className="font-mono font-normal text-[var(--text-muted)]">Select to trace</span>
            </div>

            {SCENARIOS.map((item) => {
              const isSelected = item.id === active.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveId(item.id)}
                  aria-pressed={isSelected}
                  className={cn(
                    'w-full px-5 py-4 text-left flex items-start justify-between gap-3 transition-colors duration-[var(--duration-fast)] cursor-pointer',
                    isSelected
                      ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)]/65 hover:text-[var(--text-primary)]'
                  )}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={cn(
                          'font-mono tabular-nums font-semibold',
                          isSelected ? 'text-[var(--accent-signal)]' : 'text-[var(--text-muted)]'
                        )}
                      >
                        {item.index}
                      </span>
                      <span className="text-[var(--text-muted)]" aria-hidden="true">
                        /
                      </span>
                      <span className="font-medium text-[var(--text-muted)]">{item.label}</span>
                    </div>
                    <p
                      className={cn(
                        'text-sm leading-snug',
                        isSelected ? 'font-semibold text-[var(--text-primary)]' : 'font-medium'
                      )}
                    >
                      {item.gapTitle}
                    </p>
                  </div>

                  <ArrowRight
                    className={cn(
                      'w-4 h-4 shrink-0 mt-1 transition-transform duration-[var(--duration-fast)]',
                      isSelected
                        ? 'text-[var(--accent-signal)] translate-x-0.5'
                        : 'text-[var(--text-muted)] opacity-50'
                    )}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>

          {/* Right 7 cols: Active architectural resolution & execution trace */}
          <div className="lg:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[var(--border-subtle)]">
                <span className="font-mono text-xs text-[var(--accent-signal)] font-semibold">
                  Loop resolution · {active.index}
                </span>
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  {active.mechanism}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/55 p-4 space-y-1.5">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                    Without Loop
                  </p>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {active.gapDetail}
                  </p>
                </div>

                <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-4 space-y-1.5">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--status-up)] font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Unified Loop record</span>
                  </p>
                  <p className="text-sm font-medium text-[var(--text-primary)] leading-relaxed">
                    {active.clarityTitle}
                  </p>
                </div>
              </div>

              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                {active.clarityDetail}
              </p>
            </div>

            {/* Concrete 3-step execution trace */}
            <div className="pt-5 border-t border-[var(--border-subtle)] space-y-3">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Execution pipeline
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {active.traceSteps.map((tr, idx) => (
                  <div
                    key={tr.step}
                    className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/40 p-3 space-y-1"
                  >
                    <p className="font-mono text-[11px] font-semibold text-[var(--text-primary)] tabular-nums">
                      {idx + 1}. {tr.step}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {tr.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
