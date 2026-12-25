import React, { useState } from 'react';
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  EyeOff,
  KeyRound,
  Network,
  ShieldCheck,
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

const AUDIENCE_ROLES = [
  {
    index: '01',
    role: 'Independent developers',
    detail: 'Watch side projects and APIs with minimal setup and clear outage email alerts.',
    focus: 'Monitors + Alerts',
  },
  {
    index: '02',
    role: 'Backend engineers',
    detail: 'Correlate latency regressions directly alongside verified release events.',
    focus: 'Releases + p95',
  },
  {
    index: '03',
    role: 'Operations teams',
    detail: 'Depend on continuous scheduled checks, deduplicated incidents, and recovery logs.',
    focus: 'Uptime + Recovery',
  },
  {
    index: '04',
    role: 'SaaS product teams',
    detail: 'Publish clear customer status pages without exposing private endpoints or contacts.',
    focus: 'Public status',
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
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-14 sm:py-20 space-y-12">
        {/* Balanced Section Header + Filter Bar */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-xs font-semibold text-[var(--accent-signal)]">
              Security &amp; privacy
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[var(--text-primary)] [text-wrap:balance]">
              Built to protect every workspace and endpoint
            </h2>
            <p className="text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
              Layered safeguards across authentication, outbound monitoring checks, alert delivery,
              and public status publishing.
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter security safeguards"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] self-start lg:self-auto shrink-0"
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
                    'min-h-9 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors duration-[var(--duration-fast)] whitespace-nowrap shrink-0 cursor-pointer',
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

        {/* Full-Width Architectural 3×2 Hairline Safeguard Matrix */}
        <div className="rounded-[var(--radius-xl)] border border-[var(--border-default)] bg-[var(--surface-elevated)] overflow-hidden shadow-[var(--shadow-xs)]">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px bg-[var(--border-subtle)]">
            {visible.map(({ icon: Icon, category, title, body }) => (
              <div
                key={title}
                className="bg-[var(--surface-elevated)] p-6 flex flex-col justify-between gap-4 transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-subtle)]/35"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-[var(--text-muted)]">
                      {category}
                    </span>
                    <div className="h-8 w-8 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-elevated)] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4 text-[var(--text-primary)]" aria-hidden="true" />
                    </div>
                  </div>
                  <h3 className="text-base font-semibold text-[var(--text-primary)] leading-snug">
                    {title}
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {body}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Unboxed Editorial 4-Column Role Strip */}
        <div className="space-y-6 pt-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Built for teams who own uptime
            </h3>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              Single workspace · Role-focused views
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {AUDIENCE_ROLES.map((item) => (
              <div
                key={item.role}
                className="pt-4 border-t border-[var(--border-default)] space-y-2"
              >
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                  <span className="text-[var(--accent-signal)] font-semibold">{item.index}</span>
                  <span>{item.focus}</span>
                </div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">{item.role}</p>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  {item.detail}
                </p>
              </div>
            ))}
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
    <section className="px-4 sm:px-6 py-14 sm:py-20">
      <div className="max-w-[1200px] mx-auto rounded-[var(--radius-xl)] border border-[var(--border-default)] bg-[var(--surface-elevated)] text-[var(--text-primary)] overflow-hidden shadow-[var(--shadow-sm)]">
        <div className="p-7 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left: Primary Conversion Narrative & Actions */}
          <div className="lg:col-span-6 space-y-5">
            <p className="font-mono text-xs text-[var(--accent-signal)] font-semibold">
              Ready to monitor
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[var(--text-primary)] max-w-xl [text-wrap:balance]">
              Start tracking service health with honest telemetry.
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
          <div className="lg:col-span-6 rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-elevated)] p-5 sm:p-6 space-y-4 shadow-[var(--shadow-xs)]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-2 font-medium text-[var(--text-primary)] whitespace-nowrap">
                <BellRing className="w-3.5 h-3.5 text-[var(--accent-signal)]" aria-hidden="true" />
                <span>Workspace onboarding flow</span>
              </span>
              <span className="font-mono text-[11px] whitespace-nowrap">
                Monitors · Alerts · Status
              </span>
            </div>

            <ol className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
              {LAUNCH_STEPS.map((item) => (
                <li
                  key={item.step}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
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
