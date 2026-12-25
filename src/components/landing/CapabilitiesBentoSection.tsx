import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  GitCommitHorizontal,
  Globe,
  ShieldCheck,
} from 'lucide-react';

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Register your public endpoint',
    description:
      'Choose GET or HEAD, check interval (30s–3600s), timeout, expected HTTP status codes, and consecutive failure threshold.',
    route: 'Endpoint setup',
  },
  {
    step: '02',
    title: 'Monitor continuously on schedule',
    description:
      'Background checks run on schedule without duplicate probes, validate public destinations, and record status and latency.',
    route: 'Background checks',
  },
  {
    step: '03',
    title: 'Correlate, alert, and publish',
    description:
      'Track deduplicated incidents alongside signed releases, receive email alerts, and publish privacy-filtered status pages.',
    route: 'Alerts & status',
  },
];

const PROBE_PIPELINE = [
  { step: '01', title: 'Validate URL', meta: 'HTTP/HTTPS only' },
  { step: '02', title: 'Verify target', meta: 'Public destinations' },
  { step: '03', title: 'Run check', meta: 'GET / HEAD' },
  { step: '04', title: 'Save result', meta: 'Status + ms' },
];

const LATENCY_SAMPLE_BARS = [
  { label: 'min', value: '42 ms', pct: '18%' },
  { label: 'avg', value: '118 ms', pct: '44%' },
  { label: 'p95', value: '286 ms', pct: '78%' },
  { label: 'max', value: '412 ms', pct: '100%' },
];

export function CapabilitiesBentoSection() {
  return (
    <div className="space-y-16">
      {/* Asymmetric 7/5 + 5/7 Bento Capabilities */}
      <div className="space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold text-[var(--accent-signal)]">
              Core capabilities
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
              Built for real production monitoring workflows
            </h2>
          </div>
          <p className="text-sm text-[var(--text-muted)] max-w-md leading-relaxed">
            Four integrated workflows connected end-to-end across your monitoring workspace.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* 01 · Hero Bento Card (7 cols): Synthetic Probing + Pipeline Artifact */}
          <article className="lg:col-span-7 rounded-[var(--radius-xl)] border border-[var(--border-default)] bg-[var(--surface-elevated)] overflow-hidden flex flex-col justify-between">
            <div>
              <div className="p-6 sm:p-7 space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-mono text-xs text-[var(--accent-signal)] font-semibold tabular-nums">
                      01 · Monitoring engine
                    </p>
                    <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                      Continuous website &amp; API checks
                    </h3>
                  </div>
                  <div className="h-9 w-9 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-elevated)] flex items-center justify-center shrink-0">
                    <Globe className="w-4 h-4 text-[var(--text-primary)]" aria-hidden="true" />
                  </div>
                </div>

                <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-2xl">
                  Scheduled HTTP/HTTPS website and REST API checks run continuously with target
                  validation and zero private-network exposure.
                </p>

                {/* Embedded 4-stage pipeline diagram */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                  {PROBE_PIPELINE.map((node, idx) => (
                    <div
                      key={node.step}
                      className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/55 p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                        <span>{node.step}</span>
                        {idx < PROBE_PIPELINE.length - 1 ? (
                          <ArrowRight className="w-3 h-3 opacity-60 hidden sm:inline" aria-hidden="true" />
                        ) : null}
                      </div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">{node.title}</p>
                      <p className="font-mono text-[11px] text-[var(--text-muted)]">{node.meta}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)]/45 text-xs">
              <div className="px-5 py-3 flex items-center justify-between sm:block">
                <dt className="text-[var(--text-muted)]">Schedule</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                  30s–3600s · GET/HEAD
                </dd>
              </div>
              <div className="px-5 py-3 flex items-center justify-between sm:block">
                <dt className="text-[var(--text-muted)]">Target safety</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  Private IPs blocked
                </dd>
              </div>
              <div className="px-5 py-3 flex items-center justify-between sm:block">
                <dt className="text-[var(--text-muted)]">Redirects</dt>
                <dd className="font-mono font-semibold text-[var(--text-primary)]">
                  Re-validated per hop
                </dd>
              </div>
            </dl>
          </article>

          {/* 02 · Bento Card (5 cols): Honest Uptime & Latency Math */}
          <article className="lg:col-span-5 rounded-[var(--radius-xl)] border border-[var(--border-default)] bg-[var(--surface-elevated)] p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="font-mono text-xs text-[var(--accent-signal)] font-semibold tabular-nums">
                    02 · Telemetry math
                  </p>
                  <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                    Honest uptime &amp; latency math
                  </h3>
                </div>
                <div className="h-9 w-9 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-elevated)] flex items-center justify-center shrink-0">
                  <BarChart3 className="w-4 h-4 text-[var(--text-primary)]" aria-hidden="true" />
                </div>
              </div>

              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                KPIs derive strictly from recorded checks across 24h, 7d, and 30d windows.
                Unrecorded intervals stay marked <span className="font-medium text-[var(--text-primary)]">No data</span>.
              </p>

              {/* Visual percentile bars */}
              <div className="space-y-2.5 pt-1">
                {LATENCY_SAMPLE_BARS.map((bar) => (
                  <div key={bar.label} className="grid grid-cols-[40px_1fr_64px] items-center gap-3 text-xs">
                    <span className="font-mono text-[var(--text-muted)]">{bar.label}</span>
                    <div className="h-2 rounded-[2px] bg-[var(--surface-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-[2px] bg-[var(--accent-signal)]/80"
                        style={{ width: bar.pct }}
                      />
                    </div>
                    <span className="font-mono tabular-nums text-right text-[var(--text-primary)] font-medium">
                      {bar.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/55 px-4 py-3 font-mono text-xs text-[var(--text-secondary)] leading-relaxed break-words">
              uptime_pct = (passed_checks ÷ recorded_checks) × 100
            </div>
          </article>

          {/* 03 · Bento Card (5 cols): Deduplicated Incidents & Alerts */}
          <article className="lg:col-span-5 rounded-[var(--radius-xl)] border border-[var(--border-default)] bg-[var(--surface-elevated)] p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="font-mono text-xs text-[var(--accent-signal)] font-semibold tabular-nums">
                    03 · Incident engine
                  </p>
                  <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                    Deduplicated incidents &amp; alerts
                  </h3>
                </div>
                <div className="h-9 w-9 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-elevated)] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4 text-[var(--text-primary)]" aria-hidden="true" />
                </div>
              </div>

              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Suppress single-check blips with 1–10 consecutive failure thresholds while recording
                exact outage timestamps and alert delivery logs.
              </p>

              {/* State transition diagram */}
              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--status-down-bg)] px-2.5 py-2.5 space-y-0.5">
                  <p className="text-xs font-semibold text-[var(--status-down)]">Active</p>
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">Deduplicated</p>
                </div>
                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--status-degraded-bg)] px-2.5 py-2.5 space-y-0.5">
                  <p className="text-xs font-semibold text-[var(--status-degraded)]">Acknowledged</p>
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">Owner noted</p>
                </div>
                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--status-up-bg)] px-2.5 py-2.5 space-y-0.5">
                  <p className="text-xs font-semibold text-[var(--status-up)]">Resolved</p>
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">Auto-closed</p>
                </div>
              </div>
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/55 px-4 py-3 text-xs text-[var(--text-secondary)] leading-relaxed flex items-center justify-between gap-3">
              <span>Threshold: 1–10 failures</span>
              <span className="font-mono text-[var(--text-muted)]">Duration + alerts logged</span>
            </div>
          </article>

          {/* 04 · Bento Card (7 cols): Deployments & Public Status Pages */}
          <article className="lg:col-span-7 rounded-[var(--radius-xl)] border border-[var(--border-default)] bg-[var(--surface-elevated)] overflow-hidden flex flex-col justify-between">
            <div>
              <div className="p-6 sm:p-7 space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-mono text-xs text-[var(--accent-signal)] font-semibold tabular-nums">
                      04 · Release &amp; status surface
                    </p>
                    <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                      Releases, recovery alerts &amp; public status pages
                    </h3>
                  </div>
                  <div className="h-9 w-9 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-elevated)] flex items-center justify-center shrink-0">
                    <GitCommitHorizontal className="w-4 h-4 text-[var(--text-primary)]" aria-hidden="true" />
                  </div>
                </div>

                <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-2xl">
                  Correlate outages with signed GitHub releases, track alert deliveries with one-click
                  retries, and publish privacy-filtered status pages for customers.
                </p>

                <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)] text-xs">
                  <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-4">
                    <span className="font-semibold text-[var(--text-primary)]">
                      GitHub deployment tracking
                    </span>
                    <span className="font-mono text-[var(--text-secondary)]">
                      Signed webhooks · Replay &amp; timestamp checks
                    </span>
                  </div>
                  <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-4">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Privacy-filtered public status pages
                    </span>
                    <span className="font-mono text-[var(--text-secondary)]">
                      Target URLs, headers &amp; emails stay private
                    </span>
                  </div>
                  <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-4">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Alert delivery &amp; retry logs
                    </span>
                    <span className="font-mono text-[var(--text-secondary)]">
                      Outage &amp; recovery history with retry actions
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-3 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)]/45 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--status-up)]" aria-hidden="true" />
                <span>Private URLs and contact emails never reach public views</span>
              </span>
              <span className="font-mono">Custom status URL</span>
            </div>
          </article>
        </div>
      </div>

      {/* 3-Step Monitoring Flow */}
      <div id="how-it-works" className="pt-8 border-t border-[var(--border-subtle)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            End-to-end monitoring lifecycle
          </h3>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            Register → Check → Correlate
          </span>
        </div>

        <ol className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {HOW_IT_WORKS.map((item) => (
            <li
              key={item.step}
              className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-xs font-semibold text-[var(--accent-signal)] tabular-nums">
                    Step {item.step}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    {item.route}
                  </span>
                </div>
                <h4 className="text-base font-semibold text-[var(--text-primary)]">{item.title}</h4>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {item.description}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
