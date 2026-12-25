import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BellRing,
  Boxes,
  CheckCircle2,
  Clock,
  Code2,
  Container,
  Database,
  ExternalLink,
  Gauge,
  GitCommitHorizontal,
  Globe,
  KeyRound,
  Layers,
  LineChart,
  Mail,
  Network,
  Radar,
  Server,
  ShieldCheck,
  Terminal,
  Webhook,
  Workflow,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../api';
import { FaqAccordion } from '../components/landing/FaqAccordion';
import { HeroPreview } from '../components/landing/HeroPreview';
import { ProductShowcase } from '../components/landing/ProductShowcase';
import {
  SAMPLE_BUCKETS_API,
  SAMPLE_BUCKETS_CHECKOUT,
  SAMPLE_BUCKETS_WEB,
  SAMPLE_CHECK_BREAKDOWN,
  SAMPLE_INCIDENTS,
  SAMPLE_LATENCY_SERIES,
} from '../components/landing/sampleData';
import {
  AvailabilityStrip,
  Button,
  Card,
  CardContent,
  LoopLogo,
  StatusLabel,
} from '../components/ui';
import { LandingNavbar } from '../components/landing/LandingNavbar';

interface LandingPageProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigate: (path: string) => void;
  isAuthenticated: boolean;
}

interface PublicStatusSummary {
  slug: string;
  title: string;
  public_services_count: number;
}

const TECHNOLOGIES = [
  { name: 'React', icon: Code2 },
  { name: 'TypeScript', icon: Terminal },
  { name: 'Node.js', icon: Server },
  { name: 'Express', icon: Layers },
  { name: 'PostgreSQL', icon: Database },
  { name: 'Docker', icon: Container },
  { name: 'Prometheus', icon: Gauge },
  { name: 'Grafana', icon: LineChart },
  { name: 'Terraform', icon: Boxes },
];

const PROBLEMS = [
  {
    problem: 'Unexpected downtime',
    detail: 'Endpoints fail silently after DNS issues, bad releases, or upstream outages.',
  },
  {
    problem: 'Delayed detection',
    detail: 'Teams learn about broken APIs from user support tickets instead of automated checks.',
  },
  {
    problem: 'Fragmented monitoring',
    detail: 'Health checks, release history, alert logs, and public status live in separate tools.',
  },
  {
    problem: 'Poor incident visibility',
    detail: 'Flapping checks create duplicate alerts with unclear start times and recovery durations.',
  },
  {
    problem: 'Difficult response-time analysis',
    detail: 'Missing check intervals get hidden or smoothed into misleading uptime averages.',
  },
];

const SOLUTIONS = [
  'Scheduled HTTP/HTTPS checks run continuously from an isolated background worker.',
  'Consecutive failure thresholds open one deduplicated incident and send SMTP notifications.',
  'Signed GitHub Actions webhooks store release history right beside incident timelines.',
  'Automatic recovery tracking closes incidents with exact duration and alert logs.',
  'Honest uptime math marks unrecorded intervals as no data and reports avg, min, max, and p95 latency.',
];

const CORE_FEATURES = [
  {
    icon: Globe,
    title: 'Website monitoring',
    body: 'Track public HTTP and HTTPS pages with configurable check intervals (30s–3600s), timeouts, and expected status ranges.',
    benefit: 'Catch unreachable pages and unexpected redirects early.',
  },
  {
    icon: Webhook,
    title: 'API endpoint monitoring',
    body: 'Send GET or HEAD probes against REST health and readiness endpoints with strict outbound SSRF guards.',
    benefit: 'Verify availability and payload status codes continuously.',
  },
  {
    icon: BarChart3,
    title: 'Uptime analytics',
    body: 'Inspect 24-hour, 7-day, and 30-day availability computed solely from persisted check results.',
    benefit: 'Avoid inflated uptime reports caused by missing intervals.',
  },
  {
    icon: Activity,
    title: 'Response-time tracking',
    body: 'Measure latency on every probe and view average, minimum, maximum, and p95 response trends.',
    benefit: 'Spot slow endpoints before they become full outages.',
  },
  {
    icon: AlertTriangle,
    title: 'Automated incident detection',
    body: 'Open incidents only after 1 to 10 consecutive failures (default 2) with database uniqueness protection.',
    benefit: 'Eliminate duplicate incidents from brief transient blips.',
  },
  {
    icon: CheckCircle2,
    title: 'Incident recovery tracking',
    body: 'Automatically transition active incidents to resolved once healthy checks resume and store total duration.',
    benefit: 'Keep an accurate post-incident timeline without manual cleanup.',
  },
  {
    icon: Mail,
    title: 'Email notifications',
    body: 'Deliver incident and recovery alerts through any SMTP provider via Nodemailer, with delivery logs stored in SQL.',
    benefit: 'Notify the right engineers as soon as state changes.',
  },
  {
    icon: Radar,
    title: 'Public status pages',
    body: 'Publish selected services on a shareable /status/:slug page with scrubbed details and incident history.',
    benefit: 'Communicate outages transparently without leaking internal URLs.',
  },
  {
    icon: GitCommitHorizontal,
    title: 'GitHub deployment tracking',
    body: 'Log releases manually or ingest HMAC-SHA256 signed GitHub Actions webhooks with replay protection.',
    benefit: 'Correlate outages directly with recent production deploys.',
  },
  {
    icon: LineChart,
    title: 'Prometheus and Grafana observability',
    body: 'Expose internal metrics endpoints for Prometheus scraping and include ready-to-use Grafana provisioning profiles.',
    benefit: 'Monitor Loop API and worker health inside your existing stack.',
  },
];

const HOW_IT_WORKS = [
  {
    step: 'Step 1',
    title: 'Add your service',
    description:
      'Register a public website or API endpoint, choose GET or HEAD, and set check interval, timeout, and failure threshold.',
  },
  {
    step: 'Step 2',
    title: 'Monitor automatically',
    description:
      'Loop claims due monitors with atomic SQL leases, performs IP-pinned HTTP checks, and persists status and latency.',
  },
  {
    step: 'Step 3',
    title: 'Detect and investigate',
    description:
      'Review consecutive failures, opened incidents, email alerts, correlated deployments, and recovery timelines.',
  },
];

const INTEGRATIONS = [
  {
    icon: GitCommitHorizontal,
    name: 'GitHub deployment webhooks',
    body: 'POST /api/webhooks/github with HMAC-SHA256 raw-body verification, ±300s timestamp skew check, and replay protection.',
  },
  {
    icon: Database,
    name: 'PostgreSQL',
    body: 'Primary production store using PostgreSQL 16 and the pg driver with versioned SQL migrations and row-level lease locking.',
  },
  {
    icon: Gauge,
    name: 'Prometheus',
    body: 'Compose monitoring profile scrapes internal API and worker metrics without exposing /metrics through public Nginx.',
  },
  {
    icon: LineChart,
    name: 'Grafana',
    body: 'Bundled provisioning config connects Grafana directly to Prometheus to inspect worker cycles and request latency.',
  },
  {
    icon: Mail,
    name: 'SMTP notifications',
    body: 'Standard SMTP integration (SMTP_HOST, SMTP_PORT, SMTP_SECURE, credentials) powered by Nodemailer for alert delivery.',
  },
  {
    icon: Container,
    name: 'Docker',
    body: 'Separated API, worker, migration, and Nginx frontend containers defined in Dockerfiles and docker-compose.yml.',
  },
  {
    icon: Boxes,
    name: 'Terraform',
    body: 'Modular AWS infrastructure definitions covering networking, ECS Fargate services, RDS PostgreSQL, and environment configs.',
  },
];

const SECURITY_CONTROLS = [
  {
    icon: KeyRound,
    title: 'Server-side authentication',
    body: 'Passwords are hashed with per-user salted scrypt. Bearer tokens use timing-safe HMAC-SHA256 verification and are revoked on sign-out.',
  },
  {
    icon: ShieldCheck,
    title: 'User resource isolation',
    body: 'Every authenticated query scopes monitors, checks, incidents, deployments, and notifications strictly to the signed-in user.',
  },
  {
    icon: Network,
    title: 'SSRF protection',
    body: 'Outbound targets reject loopback, RFC 1918 private ranges, IPv6 local addresses, cloud metadata endpoints, embedded credentials, and non-HTTP ports.',
  },
  {
    icon: Radar,
    title: 'DNS validation and connection pinning',
    body: 'Hostnames are resolved before connecting, checked against denied IP ranges, and pinned to validated addresses across redirect hops.',
  },
  {
    icon: Clock,
    title: 'Rate limiting',
    body: 'Per-route sliding-window limiters protect auth (20/min), webhooks (60/min), and public status endpoints (120/min).',
  },
  {
    icon: Webhook,
    title: 'HMAC-authenticated deployment webhooks',
    body: 'Deployment payloads require valid HMAC-SHA256 signatures over raw bytes, bounded timestamp skew, and unseen delivery IDs.',
  },
  {
    icon: Database,
    title: 'PostgreSQL persistence',
    body: 'Production mode enforces PostgreSQL with no silent fallback to SQLite, preserving foreign keys and unique open-incident constraints.',
  },
  {
    icon: Workflow,
    title: 'Secure configuration',
    body: 'Startup config validation rejects missing PostgreSQL URIs, short or placeholder JWT secrets, and wildcard CORS origins in production.',
  },
];

const USE_CASES = [
  {
    role: 'Independent developers',
    body: 'Keep side projects, landing pages, and personal APIs watched with clear email alerts and minimal setup overhead.',
  },
  {
    role: 'Backend engineers',
    body: 'Track REST endpoint status codes, p95 latency trends, and release regressions side by side after every merge.',
  },
  {
    role: 'DevOps engineers',
    body: 'Run the separated API, worker, PostgreSQL, Prometheus, and Grafana stack with Docker Compose or AWS Terraform.',
  },
  {
    role: 'Small SaaS teams',
    body: 'Publish scrubbed public status pages so customers see real service state without exposing internal endpoints.',
  },
  {
    role: 'API developers',
    body: 'Inspect availability strips, record consecutive failures cleanly, and share OpenAPI 3.1 contracts alongside service health.',
  },
];

export function LandingPage({
  theme,
  onToggleTheme,
  onNavigate,
  isAuthenticated,
}: LandingPageProps) {
  const [statusPages, setStatusPages] = useState<PublicStatusSummary[]>([]);

  useEffect(() => {
    apiFetch<{ pages: PublicStatusSummary[] }>('/api/status')
      .then((res) => setStatusPages(res.pages))
      .catch(() => setStatusPages([]));
  }, []);

  const primaryDestination = isAuthenticated ? '/dashboard' : '/register';

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      <LandingNavbar
        theme={theme}
        onToggleTheme={onToggleTheme}
        onNavigate={onNavigate}
        isAuthenticated={isAuthenticated}
      />

      <main>
        {/* Hero */}
        <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-12 pb-16 sm:pt-16 sm:pb-20 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <p className="text-sm font-medium text-[var(--brand-primary)]">
                Uptime monitoring &amp; deployment intelligence
              </p>
              <h1 className="font-display font-bold tracking-tight text-[var(--text-primary)] text-[clamp(2.1rem,3.6vw,3.15rem)] leading-[1.1]">
                Know when your services go down. Before your users do.
              </h1>
              <p className="text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed max-w-[54ch]">
                Monitor websites and APIs, track uptime, detect incidents and understand service
                health from one unified workspace.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button size="lg" onClick={() => onNavigate(primaryDestination)}>
                  {isAuthenticated ? 'Open dashboard' : 'Start monitoring'}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Button>
                <a
                  href="#product"
                  className="inline-flex items-center justify-center min-h-11 px-5 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-elevated)] text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors whitespace-nowrap"
                >
                  Explore the platform
                </a>
                <Button variant="ghost" size="lg" onClick={() => onNavigate('/status')}>
                  View status
                </Button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <HeroPreview />
            </div>
          </div>
        </section>

        {/* Technology Strip */}
        <section
          aria-label="Built with"
          className="border-t border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8">
            <p className="text-xs font-medium text-[var(--text-muted)] text-center mb-5">
              Implemented with an open, self-hostable engineering stack
            </p>
            <ul className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
              {TECHNOLOGIES.map(({ name, icon: Icon }) => (
                <li
                  key={name}
                  className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)]"
                >
                  <Icon className="w-4 h-4 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                  <span>{name}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Problem & Solution */}
        <section className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-24">
          <div className="max-w-2xl mb-12">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              Stop piecing together downtime after the fact
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
              Loop replaces ad-hoc scripts and scattered logs with a single operational record
              covering checks, incidents, deployments, and public communication.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-[var(--status-down)]">
                Common operational gaps
              </h3>
              <ul className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
                {PROBLEMS.map((item) => (
                  <li key={item.problem} className="py-4 space-y-1">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {item.problem}
                    </p>
                    <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                      {item.detail}
                    </p>
                  </li>
                ))}
              </ul>
            </div>

            <Card variant="default" className="h-full flex flex-col justify-between">
              <CardContent className="space-y-5">
                <h3 className="text-sm font-semibold text-[var(--status-up)]">
                  How Loop brings clarity
                </h3>
                <ul className="space-y-4">
                  {SOLUTIONS.map((line) => (
                    <li key={line} className="flex items-start gap-3 text-sm text-[var(--text-secondary)] leading-relaxed">
                      <CheckCircle2
                        className="w-4 h-4 text-[var(--status-up)] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
              <div className="px-5 py-4 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)]/50 rounded-b-[var(--radius-lg)] flex items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
                <span>Derived directly from persisted check results</span>
                <a
                  href="#how-it-works"
                  className="font-medium text-[var(--brand-primary)] hover:underline whitespace-nowrap"
                >
                  See workflow
                </a>
              </div>
            </Card>
          </div>
        </section>

        {/* Core Features (Asymmetric editorial grid) */}
        <section
          id="features"
          className="border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <div className="max-w-2xl mb-12">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                Core capabilities built for real monitoring workflows
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
                Every capability listed below is implemented in Loop today — no roadmap placeholders.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-0 border-t border-[var(--border-subtle)]">
              {CORE_FEATURES.map(({ icon: Icon, title, body, benefit }) => (
                <article
                  key={title}
                  className="py-7 border-b border-[var(--border-subtle)] flex items-start gap-4"
                >
                  <div className="h-10 w-10 rounded-[var(--radius-md)] bg-[var(--brand-soft)] text-[var(--brand-primary)] flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">{title}</h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{body}</p>
                    <p className="text-xs font-medium text-[var(--text-muted)]">{benefit}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Interactive Product Showcase */}
        <section id="product" className="border-t border-[var(--border-subtle)]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <ProductShowcase onNavigate={onNavigate} />
          </div>
        </section>

        {/* How It Works */}
        <section
          id="how-it-works"
          className="border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <div className="max-w-2xl mb-12">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                How Loop works
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
                Three clear steps from adding an endpoint to investigating incidents and recovery.
              </p>
            </div>

            <ol className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {HOW_IT_WORKS.map((item, idx) => (
                <li key={item.step} className="relative flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-semibold text-[var(--brand-primary)] tabular-nums">
                      0{idx + 1}
                    </span>
                    <span className="h-px flex-1 bg-[var(--border-subtle)]" aria-hidden="true" />
                  </div>
                  <p className="text-xs font-medium text-[var(--text-muted)]">{item.step}</p>
                  <h3 className="text-lg font-semibold text-[var(--text-primary)]">{item.title}</h3>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {item.description}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Uptime & Analytics Showcase */}
        <section className="border-t border-[var(--border-subtle)]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-5 space-y-5">
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  Honest uptime math and latency trends
                </h2>
                <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                  Loop computes availability strictly from persisted check results across 24-hour,
                  7-day, and 30-day windows. Unrecorded periods appear as no data instead of being
                  hidden inside optimistic uptime figures.
                </p>
                <div className="p-4 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] font-mono text-xs text-[var(--text-primary)] overflow-x-auto">
                  uptime_pct = (successful_checks / total_recorded_checks) × 100
                </div>
                <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-2">
                  {SAMPLE_CHECK_BREAKDOWN.map((item) => (
                    <div key={item.label}>
                      <dt className="text-xs text-[var(--text-muted)]">{item.label}</dt>
                      <dd className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="text-xs text-[var(--text-muted)]">
                  Chart and numbers above show illustrative sample data, not uptime guarantees.
                </p>
              </div>

              <Card variant="elevated" className="lg:col-span-7">
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Response-time distribution
                    </h3>
                    <span className="text-xs text-[var(--text-muted)]">
                      Illustrative sample (ms)
                    </span>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={SAMPLE_LATENCY_SERIES}
                        margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="analyticsFill" x1="0" y1="0" x2="0" y2="1">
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
                          fill="url(#analyticsFill)"
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* Incident Management Showcase */}
        <section className="border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5 space-y-4">
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  Noise-resistant incident management
                </h2>
                <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                  Consecutive failure thresholds prevent single-check blips from paging your team.
                  Database uniqueness prevents duplicate open incidents, and recovery automatically
                  closes the record with exact duration.
                </p>
                <ul className="space-y-2.5 text-sm text-[var(--text-secondary)] pt-2">
                  {[
                    'Configurable failure threshold (1–10 checks)',
                    'Single active incident enforced per monitor',
                    'Automatic resolution with recorded downtime duration',
                    'SMTP incident and recovery notifications with logs',
                  ].map((point) => (
                    <li key={point} className="flex items-start gap-2.5">
                      <BellRing className="w-4 h-4 text-[var(--brand-primary)] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Card variant="default" className="lg:col-span-7">
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Incident timeline preview
                    </h3>
                    <span className="text-xs text-[var(--text-muted)]">
                      Illustrative sample data
                    </span>
                  </div>
                  <ol className="divide-y divide-[var(--border-subtle)]">
                    {SAMPLE_INCIDENTS.map((inc) => (
                      <li key={inc.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="text-sm font-semibold text-[var(--text-primary)]">
                              {inc.service}
                            </span>
                            <StatusLabel status={inc.status} />
                          </div>
                          <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                            {inc.duration}
                          </span>
                        </div>
                        <p className="text-sm text-[var(--text-secondary)]">{inc.summary}</p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {inc.startedAt} · {inc.consecutiveFailures} consecutive failures ·{' '}
                          {inc.notification}
                        </p>
                      </li>
                    ))}
                  </ol>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* Public Status Page Showcase */}
        <section className="border-t border-[var(--border-subtle)]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <Card variant="elevated" className="lg:col-span-7 order-2 lg:order-1">
                <CardContent className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[var(--border-subtle)]">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        Example status page preview
                      </h3>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        Illustrative sample · Updated 12:04 UTC · Internal URLs scrubbed
                      </p>
                    </div>
                    <StatusLabel status="degraded" label="Partial degradation" />
                  </div>

                  <div className="space-y-4">
                    {[
                      { name: 'Public API', status: 'up' as const, buckets: SAMPLE_BUCKETS_API },
                      { name: 'Web Application', status: 'up' as const, buckets: SAMPLE_BUCKETS_WEB },
                      {
                        name: 'Checkout Worker',
                        status: 'degraded' as const,
                        buckets: SAMPLE_BUCKETS_CHECKOUT,
                      },
                    ].map((svc) => (
                      <div key={svc.name} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[var(--text-primary)]">{svc.name}</span>
                          <StatusLabel status={svc.status} />
                        </div>
                        <AvailabilityStrip
                          buckets={svc.buckets}
                          heightClass="h-5"
                          label={`Illustrative availability for ${svc.name}`}
                        />
                      </div>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)] flex flex-wrap items-center justify-between gap-2">
                    <span>Active incident: Checkout Worker latency spike (sample)</span>
                    <span className="font-mono tabular-nums">Previous resolved: 6m 40s</span>
                  </div>
                </CardContent>
              </Card>

              <div className="lg:col-span-5 space-y-5 order-1 lg:order-2">
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  Public status pages without leaking internals
                </h2>
                <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                  Share service health, availability history, and incident updates over a clean
                  slug while keeping internal monitor URLs, headers, and account metadata private.
                </p>
                <p className="text-xs text-[var(--text-muted)] tabular-nums">
                  {statusPages.length > 0
                    ? `${statusPages.length} public status page${statusPages.length === 1 ? '' : 's'} currently listed on this instance.`
                    : 'No public status pages published on this instance yet.'}
                </p>
                <div>
                  <Button variant="outline" onClick={() => onNavigate('/status')}>
                    Open status directory
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Developer Integrations & Docs */}
        <section
          id="documentation"
          className="border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
              <div className="max-w-2xl">
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  Developer integrations and deployment tooling
                </h2>
                <p className="mt-3 text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
                  Connect Loop with the infrastructure, webhook pipelines, and observability tools
                  included in the repository.
                </p>
              </div>
              <a
                href="/api/openapi.json"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 min-h-10 px-4 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-canvas)] text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
              >
                OpenAPI 3.1 spec
                <ExternalLink className="w-3.5 h-3.5 text-[var(--text-muted)]" aria-hidden="true" />
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {INTEGRATIONS.map(({ icon: Icon, name, body }) => (
                <Card key={name} variant="default">
                  <CardContent className="space-y-2.5">
                    <Icon className="w-5 h-5 text-[var(--brand-primary)]" aria-hidden="true" />
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">{name}</h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{body}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Security & Reliability */}
        <section id="security" className="border-t border-[var(--border-subtle)]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <div className="max-w-2xl mb-12">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                Security and reliability by design
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
                Loop ships concrete safeguards in the API and monitoring worker rather than
                relying on vague assurances.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-0 border-t border-[var(--border-subtle)]">
              {SECURITY_CONTROLS.map(({ icon: Icon, title, body }) => (
                <div
                  key={title}
                  className="py-6 border-b border-[var(--border-subtle)] flex items-start gap-4"
                >
                  <Icon
                    className="w-5 h-5 text-[var(--brand-primary)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <h3 className="text-sm sm:text-base font-semibold text-[var(--text-primary)]">
                      {title}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Use Cases */}
        <section className="border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <div className="max-w-2xl mb-10">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                Built for engineers who own uptime
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {USE_CASES.map((item, idx) => (
                <Card
                  key={item.role}
                  variant="default"
                  className={idx === USE_CASES.length - 1 ? 'sm:col-span-2 lg:col-span-2' : undefined}
                >
                  <CardContent className="space-y-2">
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">
                      {item.role}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                      {item.body}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-[var(--border-subtle)]">
          <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <div className="mb-10">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                Frequently asked questions
              </h2>
              <p className="mt-2 text-sm sm:text-base text-[var(--text-muted)]">
                Answers reflect the actual implementation in this repository.
              </p>
            </div>
            <FaqAccordion />
          </div>
        </section>

        {/* Final Call to Action */}
        <section className="border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-24 text-center">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
              Your services deserve better visibility.
            </h2>
            <p className="mt-4 text-base text-[var(--text-secondary)] max-w-xl mx-auto">
              Start monitoring your websites and APIs with Loop.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Button size="lg" onClick={() => onNavigate(primaryDestination)}>
                {isAuthenticated ? 'Open dashboard' : 'Create your account'}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Button>
              <a
                href="#product"
                className="inline-flex items-center justify-center min-h-11 px-5 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-canvas)] text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors whitespace-nowrap"
              >
                View the platform
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Multi-column Footer (no unavailable /metrics link, no fake repo URL) */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
            <div className="md:col-span-5 space-y-3">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="inline-flex items-center gap-2 font-display text-base font-bold text-[var(--text-primary)] cursor-pointer"
              >
                <LoopLogo className="w-5 h-5" />
                <span>Loop</span>
              </button>
              <p className="text-sm text-[var(--text-muted)] max-w-sm leading-relaxed">
                Uptime monitoring and deployment intelligence for websites, APIs, incident
                response, and public status pages.
              </p>
            </div>

            <div className="md:col-span-2 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-primary)]">
                Product
              </h3>
              <ul className="space-y-2 text-sm text-[var(--text-muted)]">
                <li>
                  <a href="#features" className="hover:text-[var(--text-primary)] transition-colors">
                    Features
                  </a>
                </li>
                <li>
                  <a href="#product" className="hover:text-[var(--text-primary)] transition-colors">
                    Monitoring
                  </a>
                </li>
                <li>
                  <a href="#product" className="hover:text-[var(--text-primary)] transition-colors">
                    Incidents
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/status')}
                    className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    Status pages
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-primary)]">
                Developers
              </h3>
              <ul className="space-y-2 text-sm text-[var(--text-muted)]">
                <li>
                  <a href="#documentation" className="hover:text-[var(--text-primary)] transition-colors">
                    Documentation
                  </a>
                </li>
                <li>
                  <a
                    href="/api/openapi.json"
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-[var(--text-primary)] transition-colors"
                  >
                    OpenAPI specification
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="hover:text-[var(--text-primary)] transition-colors">
                    Architecture
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-primary)]">
                Resources
              </h3>
              <ul className="space-y-2 text-sm text-[var(--text-muted)]">
                <li>
                  <a href="#security" className="hover:text-[var(--text-primary)] transition-colors">
                    Security
                  </a>
                </li>
                <li>
                  <a href="#documentation" className="hover:text-[var(--text-primary)] transition-colors">
                    Self-hosting guide
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-[var(--text-primary)] transition-colors">
                    FAQ
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
            <span>© {new Date().getFullYear()} Loop. All preview widgets labeled as sample data.</span>
            <span>Repository: loop-monitor</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
