import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  GitCommitHorizontal,
  Globe,
  ShieldCheck,
} from 'lucide-react';

const STAGGERED_PIPELINE = [
  { step: 'Validate URL', meta: 'HTTP / HTTPS only', indent: 'ml-0', final: false },
  { step: 'Public Target Guard', meta: 'private IPs blocked', indent: 'sm:ml-4', final: false },
  { step: 'Scheduled Probe', meta: 'GET / HEAD check', indent: 'sm:ml-8', final: false },
  { step: 'Recorded Result', meta: '200 OK · 114 ms', indent: 'sm:ml-12', final: true },
];

const LATENCY_SAMPLE_BARS = [
  { label: 'min', value: '42 ms', pct: '18%' },
  { label: 'avg', value: '118 ms', pct: '44%' },
  { label: 'p95', value: '286 ms', pct: '78%' },
  { label: 'max', value: '412 ms', pct: '100%' },
];

const VERIFIED_SURFACE_CHECKS = [
  'Signed release webhook verification',
  'Privacy-filtered public status pages',
  'Outage & recovery alert logs with retry',
  'Private URLs and contact emails hidden',
];

export function CapabilitiesBentoSection() {
  return (
    <div className="space-y-12">
      <div className="max-w-2xl mx-auto text-center space-y-3">
        <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
          Everything built for <span className="font-editorial">reliability.</span>
        </h2>
        <p className="text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
          Scheduled probes, deduplicated incidents, signed deployment tracking, and honest uptime
          math connected in one workspace.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 01 · Hero Bento Card (7 cols): Continuous Checks + Staggered Execution Pipeline */}
        <article className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] shadow-[var(--shadow-sm)] overflow-hidden flex flex-col justify-between">
          <div className="p-6 sm:p-7 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <p className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                  01 · Monitoring pipeline
                </p>
                <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                  Continuous website &amp; API checks
                </h3>
              </div>
              <Globe className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-1" aria-hidden="true" />
            </div>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-xl">
              Scheduled GET and HEAD checks run continuously on 30s–3600s intervals while
              validating every destination and redirect hop before connecting.
            </p>

            {/* Staggered Pipeline Trace */}
            <div className="space-y-2 pt-1">
              {STAGGERED_PIPELINE.map((node, idx) => (
                <div
                  key={node.step}
                  className={`${node.indent} rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs ${
                    node.final
                      ? 'border-[var(--surface-inverse)] bg-[var(--surface-inverse)] text-[var(--text-inverse)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)]/65 text-[var(--text-primary)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 font-medium min-w-0 truncate">
                    {node.final ? (
                      <Check
                        className="w-3.5 h-3.5 text-[var(--status-up-solid)] shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                        0{idx + 1}
                      </span>
                    )}
                    <span className="truncate">{node.step}</span>
                  </span>
                  <span
                    className={`font-mono text-[11px] shrink-0 ${
                      node.final ? 'opacity-85' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {node.meta}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)]/40 text-xs">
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
        <article className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] shadow-[var(--shadow-sm)] p-6 sm:p-7 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <p className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                  02 · Telemetry math
                </p>
                <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                  Honest uptime &amp; latency math
                </h3>
              </div>
              <BarChart3
                className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-1"
                aria-hidden="true"
              />
            </div>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              KPIs derive strictly from recorded checks across 24h, 7d, and 30d windows. Unrecorded
              intervals stay clearly marked <span className="font-medium text-[var(--text-primary)]">No data</span>.
            </p>

            <div className="space-y-3 pt-2">
              {LATENCY_SAMPLE_BARS.map((bar) => (
                <div
                  key={bar.label}
                  className="grid grid-cols-[40px_1fr_64px] items-center gap-3 text-xs"
                >
                  <span className="font-mono text-[var(--text-muted)]">{bar.label}</span>
                  <div className="h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent-signal)]/85"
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

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/55 px-4 py-3 font-mono text-xs text-[var(--text-secondary)] leading-relaxed break-words">
            uptime_pct = (passed_checks ÷ recorded_checks) × 100
          </div>
        </article>

        {/* 03 · Bento Card (5 cols): Deduplicated Incidents & Alerts */}
        <article className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] shadow-[var(--shadow-sm)] p-6 sm:p-7 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <p className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                  03 · Incident rules
                </p>
                <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                  Deduplicated incidents &amp; alerts
                </h3>
              </div>
              <AlertTriangle
                className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-1"
                aria-hidden="true"
              />
            </div>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Suppress transient single-check blips with 1–10 consecutive failure thresholds while
              recording exact outage duration and recovery alerts.
            </p>

            {/* Clean State Flow */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/50 p-4 space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-2">
                  <p className="text-xs font-semibold text-[var(--status-down)]">Active</p>
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">Deduplicated</p>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-2">
                  <p className="text-xs font-semibold text-[var(--status-degraded)]">Acked</p>
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">Owner noted</p>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2.5 py-2">
                  <p className="text-xs font-semibold text-[var(--status-up)]">Resolved</p>
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">Auto-closed</p>
                </div>
              </div>
              <p className="font-mono text-[11px] text-center text-[var(--text-muted)]">
                Auto-resolve on recovery · Alert retry supported
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/55 px-4 py-3 text-xs text-[var(--text-secondary)] flex items-center justify-between gap-3">
            <span>Threshold: 1–10 failures</span>
            <span className="font-mono text-[var(--text-muted)]">Single incident per outage</span>
          </div>
        </article>

        {/* 04 · Bento Card (7 cols): High-Contrast Verification Console Preview */}
        <article className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] shadow-[var(--shadow-sm)] overflow-hidden flex flex-col justify-between">
          <div className="p-6 sm:p-7 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <p className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                  04 · Release &amp; status surface
                </p>
                <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                  Releases, recovery alerts &amp; public status pages
                </h3>
              </div>
              <GitCommitHorizontal
                className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-1"
                aria-hidden="true"
              />
            </div>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-2xl">
              Correlate latency changes alongside signed GitHub releases, track delivery logs, and
              publish privacy-filtered status pages for customers.
            </p>

            {/* Dark Verification Surface inspired by auth-scale */}
            <div className="rounded-xl border border-[#222938] bg-[#0E131D] text-[#E2E8F0] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#222938] flex items-center justify-between text-xs font-mono">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="w-2 h-2 rounded-full bg-[#334155]" />
                  <span className="w-2 h-2 rounded-full bg-[#334155]" />
                  <span className="w-2 h-2 rounded-full bg-[#334155]" />
                  <span className="ml-2 text-[#94A3B8]">Deployment &amp; status surface</span>
                </div>
                <span className="text-[#34D399] font-semibold">VERIFIED</span>
              </div>
              <ul className="px-4 py-3.5 space-y-2 text-xs">
                {VERIFIED_SURFACE_CHECKS.map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <Check className="w-3.5 h-3.5 text-[#34D399] shrink-0" aria-hidden="true" />
                    <span className="text-[#E2E8F0]">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="px-6 py-3 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)]/40 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--status-up)]" aria-hidden="true" />
              <span>Private URLs and contact emails never reach public views</span>
            </span>
            <span className="font-mono">Custom status URL</span>
          </div>
        </article>
      </div>
    </div>
  );
}
