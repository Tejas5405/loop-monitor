import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  EyeOff,
  GitCommitHorizontal,
  Globe,
  KeyRound,
  Lock,
  Network,
  ShieldCheck,
  Terminal,
  Webhook,
} from 'lucide-react';
import { Button, cn } from '../ui';

type SafeguardGroup = 'all' | 'access' | 'delivery';

interface SafeguardItem {
  group: Exclude<SafeguardGroup, 'all'>;
  icon: React.ElementType;
  category: string;
  title: string;
  body: string;
}

const SAFEGUARDS: SafeguardItem[] = [
  {
    group: 'access',
    icon: KeyRound,
    category: 'Access & sessions',
    title: 'Protected sign-in & revocable sessions',
    body: 'Salted password hashing, optional Google Sign-In linking, and revocable signed tokens keep every workspace session protected.',
  },
  {
    group: 'access',
    icon: ShieldCheck,
    category: 'Workspace privacy',
    title: 'Strict account-scoped isolation',
    body: 'Monitors, check history, incidents, releases, and alert logs are strictly isolated to your authenticated workspace.',
  },
  {
    group: 'access',
    icon: Network,
    category: 'Outbound checks',
    title: 'Public-destination validation',
    body: 'Monitoring probes verify destination addresses and block private, loopback, and restricted network targets across redirects.',
  },
  {
    group: 'delivery',
    icon: Webhook,
    category: 'Release integrations',
    title: 'Signed release verification',
    body: 'Incoming deployment events verify cryptographic signatures, timestamp windows, and unique delivery identifiers before recording.',
  },
  {
    group: 'delivery',
    icon: Clock,
    category: 'Traffic protection',
    title: 'Dedicated rate safeguards',
    body: 'Focused request limits protect sign-in routes, webhook endpoints, and public status traffic from burst abuse.',
  },
  {
    group: 'delivery',
    icon: EyeOff,
    category: 'Public status',
    title: 'Privacy-filtered status output',
    body: 'Published status pages display service uptime and incident updates while keeping target URLs and contacts hidden.',
  },
];

const LAUNCH_STEPS = [
  {
    step: '01',
    title: 'Add a public endpoint',
    detail: '30s–3600s schedules',
  },
  {
    step: '02',
    title: 'Tune alert thresholds',
    detail: 'Outage & recovery',
  },
  {
    step: '03',
    title: 'Publish status page',
    detail: 'Privacy-filtered view',
  },
];

export function SecuritySection() {
  const [group, setGroup] = useState<SafeguardGroup>('all');
  const visible =
    group === 'all' ? SAFEGUARDS : SAFEGUARDS.filter((item) => item.group === group);

  return (
    <section id="security" className="border-b border-[var(--border-subtle)]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-24 space-y-20">
        {/* Centered Editorial Heading + Filter Bar */}
        <div className="space-y-10">
          <div className="space-y-6 text-center">
            <div className="max-w-2xl mx-auto space-y-3">
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-[var(--text-primary)] [text-wrap:balance]">
                Protected before <span className="font-editorial">you publish.</span>
              </h2>
              <p className="text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
                Built-in safeguards across authentication, outbound monitoring probes, alert
                delivery, and public status publishing.
              </p>
            </div>

            <div
              role="group"
              aria-label="Filter security safeguards"
              className="inline-flex flex-wrap items-center justify-center gap-1 p-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]"
            >
              {(
                [
                  { id: 'all', label: 'All (6)' },
                  { id: 'access', label: 'Access & Isolation' },
                  { id: 'delivery', label: 'Delivery & Checks' },
                ] as const
              ).map((tab) => {
                const active = group === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setGroup(tab.id)}
                    aria-pressed={active}
                    className={cn(
                      'min-h-9 px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors duration-[var(--duration-fast)] whitespace-nowrap shrink-0 cursor-pointer',
                      active
                        ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3×2 Safeguard Grid */}
          <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--surface-elevated)] overflow-hidden shadow-[var(--shadow-sm)]">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px bg-[var(--border-subtle)]">
              {visible.map(({ icon: Icon, category, title, body }) => (
                <div
                  key={title}
                  className="bg-[var(--surface-elevated)] p-6 sm:p-7 flex flex-col justify-between gap-4 transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-subtle)]/35"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs text-[var(--text-muted)]">{category}</span>
                      <Icon className="w-4 h-4 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                    </div>
                    <h3 className="text-base font-semibold text-[var(--text-primary)] leading-snug">
                      {title}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Rebuilt Standalone Role Workflow Cards (No flat gap-px grid) */}
        <div className="space-y-10">
          <div className="max-w-2xl mx-auto text-center space-y-3">
            <h3 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
              Built for teams who own <span className="font-editorial">uptime.</span>
            </h3>
            <p className="text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
              Four tailored workflows inside one workspace — each with dedicated telemetry artifacts.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Card 1: Independent developers */}
            <article className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-6 sm:p-7 shadow-[var(--shadow-sm)] flex flex-col justify-between gap-6">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    Independent developers
                  </span>
                  <Terminal className="w-4 h-4 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                </div>
                <h4 className="text-lg font-semibold text-[var(--text-primary)]">
                  Monitor projects in under two minutes
                </h4>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  Watch websites and public APIs with 30s–3600s schedules, clear outage detection,
                  and instant email alerts.
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/55 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-[var(--text-primary)]">Public API · GET 60s</span>
                  <span className="font-mono font-semibold text-[var(--status-up)]">
                    200 OK · 114 ms
                  </span>
                </div>
                <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3 font-mono text-[11px] text-[var(--text-muted)]">
                  <span>Expected status: 200–299</span>
                  <span>Email alert ready</span>
                </div>
              </div>
            </article>

            {/* Card 2: Backend engineers */}
            <article className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-6 sm:p-7 shadow-[var(--shadow-sm)] flex flex-col justify-between gap-6">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    Backend engineers
                  </span>
                  <GitCommitHorizontal
                    className="w-4 h-4 text-[var(--text-muted)] shrink-0"
                    aria-hidden="true"
                  />
                </div>
                <h4 className="text-lg font-semibold text-[var(--text-primary)]">
                  Trace latency spikes to exact releases
                </h4>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  Correlate p95 response regressions and failed checks right alongside verified
                  deployment webhooks.
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/55 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                    <Check className="w-3.5 h-3.5 text-[var(--status-up)]" aria-hidden="true" />
                    <span>Release v2.4.1 verified</span>
                  </span>
                  <span className="font-mono text-[var(--status-degraded)] font-semibold">
                    p95 +142 ms
                  </span>
                </div>
                <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3 font-mono text-[11px] text-[var(--text-muted)]">
                  <span>Commit 9f3c2a1 · main</span>
                  <span>min / avg / p95 / max</span>
                </div>
              </div>
            </article>

            {/* Card 3: Operations teams */}
            <article className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-6 sm:p-7 shadow-[var(--shadow-sm)] flex flex-col justify-between gap-6">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    Operations teams
                  </span>
                  <Activity className="w-4 h-4 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                </div>
                <h4 className="text-lg font-semibold text-[var(--text-primary)]">
                  Silence flapping blips with deduplication
                </h4>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  Suppress noisy single-check drops with 1–10 failure thresholds while tracking exact
                  outage duration and recovery logs.
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/55 p-4 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 py-2">
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">Check 1–2</p>
                  <p className="font-semibold text-[var(--text-primary)] mt-0.5">Buffered</p>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 py-2">
                  <p className="font-mono text-[11px] text-[var(--status-down)]">Check 3</p>
                  <p className="font-semibold text-[var(--status-down)] mt-0.5">1 Incident</p>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-2 py-2">
                  <p className="font-mono text-[11px] text-[var(--status-up)]">Healthy</p>
                  <p className="font-semibold text-[var(--status-up)] mt-0.5">Auto-closed</p>
                </div>
              </div>
            </article>

            {/* Card 4: SaaS product teams */}
            <article className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-6 sm:p-7 shadow-[var(--shadow-sm)] flex flex-col justify-between gap-6">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    SaaS product teams
                  </span>
                  <Globe className="w-4 h-4 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                </div>
                <h4 className="text-lg font-semibold text-[var(--text-primary)]">
                  Publish public status without leaking internals
                </h4>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  Share transparent customer status pages backed by recorded uptime while keeping
                  target URLs and contacts private.
                </p>
              </div>

              <div className="rounded-xl border border-[#222938] bg-[#0E131D] text-[#E2E8F0] p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium text-[#F8FAFC]">Public status · Customer view</span>
                  <span className="font-mono text-[#34D399]">Operational</span>
                </div>
                <div className="pt-2 border-t border-[#222938] flex items-center justify-between gap-2 font-mono text-[11px] text-[#94A3B8]">
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-[#34D399]" aria-hidden="true" />
                    <span>Target URLs &amp; emails hidden</span>
                  </span>
                  <span>99.94%</span>
                </div>
              </div>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}

interface BottomCtaSectionProps {
  isAuthenticated: boolean;
  onNavigate: (path: string) => void;
}

export function BottomCtaSection({ isAuthenticated, onNavigate }: BottomCtaSectionProps) {
  return (
    <section className="px-4 sm:px-6 py-16 sm:py-24">
      <div className="max-w-[1200px] mx-auto rounded-2xl border border-[var(--border-default)] bg-[var(--surface-elevated)] text-[var(--text-primary)] overflow-hidden shadow-[var(--shadow-md)]">
        <div className="p-7 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left: Primary Conversion Narrative & Actions */}
          <div className="lg:col-span-6 space-y-5">
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-[var(--text-primary)] max-w-xl [text-wrap:balance]">
              Start tracking service health with{' '}
              <span className="font-editorial">honest telemetry.</span>
            </h2>
            <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-xl">
              Create your workspace in seconds, set up scheduled endpoint monitoring, and publish a
              privacy-filtered status page for your customers.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button size="lg" onClick={() => onNavigate(isAuthenticated ? '/dashboard' : '/register')}>
                <span>{isAuthenticated ? 'Open dashboard' : 'Create your account'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Button>

              <Button variant="outline" size="lg" onClick={() => onNavigate('/status')}>
                View status directory
              </Button>
            </div>
          </div>

          {/* Right: Workspace Readiness Summary */}
          <div className="lg:col-span-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/45 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-2 font-medium text-[var(--text-primary)] whitespace-nowrap">
                <BellRing className="w-3.5 h-3.5 text-[var(--accent-signal)]" aria-hidden="true" />
                <span>Workspace onboarding flow</span>
              </span>
              <span className="font-mono text-[11px] whitespace-nowrap">
                Monitors · Alerts · Status
              </span>
            </div>

            <ol className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
              {LAUNCH_STEPS.map((item) => (
                <li
                  key={item.step}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <CheckCircle2
                      className="w-3.5 h-3.5 text-[var(--status-up)] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="font-medium text-[var(--text-primary)] truncate">
                      {item.step}. {item.title}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap shrink-0">
                    {item.detail}
                  </span>
                </li>
              ))}
            </ol>

            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-[var(--border-subtle)] pt-3.5 text-xs">
              <div className="space-y-0.5">
                <dt className="text-[11px] text-[var(--text-muted)]">Monitoring</dt>
                <dd className="font-medium text-[var(--text-primary)]">Scheduled checks</dd>
              </div>
              <div className="space-y-0.5">
                <dt className="text-[11px] text-[var(--text-muted)]">Incidents</dt>
                <dd className="font-medium text-[var(--text-primary)]">Auto-resolved</dd>
              </div>
              <div className="space-y-0.5">
                <dt className="text-[11px] text-[var(--text-muted)]">Status pages</dt>
                <dd className="font-medium text-[var(--text-primary)]">Privacy-filtered</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
