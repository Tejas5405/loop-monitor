import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  GitCommitHorizontal,
  Globe,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { apiFetch } from '../api';
import { LoopLogo } from '../components/ui';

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

  return (
    <div className="min-h-screen bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-16 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur">
        <div className="max-w-[1200px] mx-auto h-full px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 text-lg font-display font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            <LoopLogo className="w-6 h-6 shrink-0" />
            <span>Loop</span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300" aria-label="Main">
            <a href="#capabilities" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#architecture" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Architecture
            </a>
            <a href="#security" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Security
            </a>
            <button
              type="button"
              onClick={() => onNavigate('/status')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Status
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate(isAuthenticated ? '/dashboard' : '/register')}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {isAuthenticated ? 'Open dashboard' : 'Get started'}
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="max-w-[1200px] mx-auto px-6 pt-16 pb-20 lg:pt-24 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-sm font-medium text-blue-700 dark:text-blue-400">
                Uptime &amp; Deployment Monitoring Platform
              </p>
              <h1 className="mt-3 font-display font-bold tracking-tight text-slate-900 dark:text-white text-[clamp(2.25rem,4.4vw,3.5rem)] leading-[1.08]">
                Know when your services fail before your users do
              </h1>
              <p className="mt-5 text-base lg:text-lg text-slate-600 dark:text-slate-400 leading-relaxed max-w-[60ch]">
                Loop monitors websites and REST APIs with outbound safety guards, tracks
                latency and incidents from real HTTP checks, correlates releases via signed
                GitHub webhooks, and publishes scrubbed public status pages.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate(isAuthenticated ? '/dashboard' : '/register')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap"
                >
                  {isAuthenticated ? 'Go to dashboard' : 'Create account'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                  aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
                </button>
              </div>
            </div>

            {/* Right panel: Architectural Flow Summary (clean, flat, zero fake telemetry) */}
            <div className="lg:col-span-5 flex flex-col justify-between border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-50 dark:bg-slate-900/60 p-6">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Monitoring pipeline
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Every metric in Loop is derived from persisted HTTP check results.
                </p>

                <ol className="mt-6 space-y-5 text-sm">
                  <li className="flex gap-3">
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 pt-0.5 tabular-nums">01</span>
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">Lease-based scheduling</p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        Atomic SQL transactions prevent duplicate check claims across workers.
                      </p>
                    </div>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 pt-0.5 tabular-nums">02</span>
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">IP-pinned outbound probing</p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        Resolves DNS, rejects private and metadata ranges, and validates every redirect hop.
                      </p>
                    </div>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 pt-0.5 tabular-nums">03</span>
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">Incident state transitions</p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        Opens incidents only after consecutive failures and closes them automatically on recovery.
                      </p>
                    </div>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 pt-0.5 tabular-nums">04</span>
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">Release correlation &amp; alerts</p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        Matches signed GitHub Actions deployments and dispatches SMTP alerts with retry history.
                      </p>
                    </div>
                  </li>
                </ol>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span className="tabular-nums">
                  {statusPages.length > 0
                    ? `${statusPages.length} public status page${statusPages.length === 1 ? '' : 's'} active`
                    : 'No public status pages yet'}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('/status')}
                  className="font-medium text-blue-700 dark:text-blue-400 hover:underline"
                >
                  Browse status
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities */}
        <section id="capabilities" className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/30">
          <div className="max-w-[1200px] mx-auto px-6 py-20">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Built for operational clarity
            </h2>
            <p className="mt-2 text-slate-600 dark:text-slate-400 max-w-2xl">
              Core reliability workflows unified in one platform with honest data reporting.
            </p>

            <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
              {[
                {
                  icon: Activity,
                  title: 'Real HTTP & HTTPS checks',
                  body: 'Configure intervals, timeouts, HTTP methods, expected status ranges, and failure thresholds with live latency tracking.',
                },
                {
                  icon: Bell,
                  title: 'Threshold incident detection',
                  body: 'Consecutive failure rules prevent noisy duplicate incidents and record exact recovery duration.',
                },
                {
                  icon: GitCommitHorizontal,
                  title: 'Signed deployment tracking',
                  body: 'Connect GitHub Actions via HMAC-SHA256 webhooks with timestamp skew and replay protection.',
                },
                {
                  icon: Globe,
                  title: 'Scrubbed public status pages',
                  body: 'Share uptime history and incident updates over a unique slug without exposing internal URLs or headers.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Strict outbound safety',
                  body: 'Blocks loopback, RFC 1918 private subnets, IPv6 local ranges, cloud metadata endpoints, and non-HTTP ports.',
                },
                {
                  icon: Lock,
                  title: 'Metrics & cloud readiness',
                  body: 'Exposes Prometheus metrics at /metrics, OpenAPI docs, Docker Compose profiles, and modular AWS Terraform.',
                },
              ].map(({ icon: Icon, title, body }) => (
                <div key={title} className="space-y-2">
                  <Icon className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Architecture & Uptime Formula */}
        <section id="architecture" className="border-t border-slate-200 dark:border-slate-800">
          <div className="max-w-[1200px] mx-auto px-6 py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
              <div className="lg:col-span-6">
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Transparent architecture &amp; honest uptime math
                </h2>
                <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                  Missing check intervals are explicitly shown as no data rather than silently
                  counted as healthy. Production infrastructure runs separately via Amazon ECS
                  Fargate, ECR, RDS PostgreSQL, Secrets Manager, and CloudWatch.
                </p>

                <div className="mt-6 p-4 border border-slate-200 dark:border-slate-800 rounded-md bg-slate-50 dark:bg-slate-900 font-mono text-xs text-slate-800 dark:text-slate-200 overflow-x-auto">
                  uptime_pct = (successful_checks / total_recorded_checks) × 100
                </div>
              </div>

              <div className="lg:col-span-6 border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-50 dark:bg-slate-900/60 p-6 font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300 overflow-x-auto">
                <pre className="m-0">{`Browser (React + TS + Recharts)
        │  HTTPS / Bearer Token
        ▼
Loop API (Express + Zod + OpenTelemetry Trace IDs)
   ├── /metrics          → Prometheus & Grafana
   ├── /api/webhooks/*   → HMAC-SHA256 + Replay Guard
   ├── /api/status/:slug → Scrubbed Public Status
   └── SQL Store (SQLite preview / PostgreSQL prod)
        ▲
        │  Atomic lease claim (SQS-ready interface)
Background Monitoring Worker
   └── Outbound HTTP Probe (IP-pinned, SSRF-guarded)
        └── Incident State Machine → SMTP Alerts`}</pre>
              </div>
            </div>
          </div>
        </section>

        {/* Security Highlights */}
        <section id="security" className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/30">
          <div className="max-w-[1200px] mx-auto px-6 py-16 flex flex-col md:flex-row md:items-center justify-between gap-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Security controls built into the core worker
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Password hashes use salted scrypt, bearer tokens are verified on the server and
                revoked on sign-out, cross-user resource access is denied, and outbound probes
                enforce DNS validation with IP pinning on every hop.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(isAuthenticated ? '/dashboard' : '/register')}
              className="self-start md:self-auto px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {isAuthenticated ? 'Open workspace' : 'Start monitoring'}
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-8">
        <div className="max-w-[1200px] mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="inline-flex items-center gap-2">
            <LoopLogo className="w-5 h-5" />
            <span>Loop – Uptime &amp; Deployment Monitoring Platform</span>
          </div>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => onNavigate('/status')} className="hover:text-slate-900 dark:hover:text-white">
              Status Pages
            </button>
            <a href="/api/openapi.json" target="_blank" rel="noreferrer" className="hover:text-slate-900 dark:hover:text-white">
              OpenAPI Spec
            </a>
            <a href="/metrics" target="_blank" rel="noreferrer" className="hover:text-slate-900 dark:hover:text-white">
              Prometheus Metrics
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
