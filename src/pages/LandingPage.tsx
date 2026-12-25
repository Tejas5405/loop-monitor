import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bell,
  Clock,
  GitCommitHorizontal,
  Globe,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../api';
import { CapabilitiesBentoSection } from '../components/landing/CapabilitiesBentoSection';
import { FaqAccordion } from '../components/landing/FaqAccordion';
import { HeroPreview } from '../components/landing/HeroPreview';
import { LandingNavbar } from '../components/landing/LandingNavbar';
import { OperationalClaritySection } from '../components/landing/OperationalClaritySection';
import { ProductShowcase } from '../components/landing/ProductShowcase';
import { BottomCtaSection, SecuritySection } from '../components/landing/SecurityAndCtaSection';
import { Button, LoopLogo } from '../components/ui';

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

const PLATFORM_PILLARS = [
  {
    name: 'Continuous checks',
    layer: 'Availability',
    detail: 'Scheduled GET and HEAD probes from 30s to 1h intervals',
    icon: Clock,
  },
  {
    name: 'Verified latency',
    layer: 'Performance',
    detail: 'Live min, average, p95, and max latency tracking',
    icon: BarChart3,
  },
  {
    name: 'Smart incidents',
    layer: 'Reliability',
    detail: 'Consecutive failure thresholds prevent alert noise',
    icon: Activity,
  },
  {
    name: 'Release context',
    layer: 'Deployments',
    detail: 'Correlate signed release events alongside response spikes',
    icon: GitCommitHorizontal,
  },
  {
    name: 'Email alerting',
    layer: 'Notifications',
    detail: 'Instant outage and recovery alerts with retry history',
    icon: Bell,
  },
  {
    name: 'Status publishing',
    layer: 'Transparency',
    detail: 'Share privacy-filtered status pages with your users',
    icon: Globe,
  },
  {
    name: 'Outbound guard',
    layer: 'Safety',
    detail: 'Validates public destinations across every redirect',
    icon: ShieldCheck,
  },
  {
    name: 'Honest reporting',
    layer: 'Accuracy',
    detail: 'Unrecorded periods stay clearly marked instead of padded',
    icon: Sparkles,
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
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)] overflow-x-clip">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <LandingNavbar
        theme={theme}
        onToggleTheme={onToggleTheme}
        onNavigate={onNavigate}
        isAuthenticated={isAuthenticated}
      />

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        {/* 1. Editorial Hero + Interactive Workspace Console */}
        <section className="loop-instrument-grid border-b border-[var(--border-subtle)]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-12 pb-16 sm:pt-16 sm:pb-20 space-y-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-end">
              <div className="lg:col-span-7 space-y-4">
                <p className="text-xs font-semibold text-[var(--accent-signal)]">
                  Uptime monitoring &amp; deployment intelligence
                </p>
                <h1 className="font-display font-bold tracking-[-0.03em] text-[var(--text-primary)] text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.06] max-w-2xl">
                  Know when your services go down. Before your users do.
                </h1>
              </div>

              <div className="lg:col-span-5 space-y-5">
                <p className="text-base text-[var(--text-secondary)] leading-relaxed">
                  Monitor public websites and APIs continuously, correlate incidents with releases,
                  and publish clear customer status pages.
                </p>

                <div className="flex flex-wrap items-center gap-4">
                  <Button size="lg" onClick={() => onNavigate(primaryDestination)}>
                    <span>{isAuthenticated ? 'Open dashboard' : 'Start monitoring'}</span>
                    <ArrowRight
                      className="w-4 h-4 transition-transform duration-[var(--duration-fast)] group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/status')}
                    className="min-h-11 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline underline-offset-4 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>Browse public status</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* Concrete capability baseline strip */}
            <dl className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <dt className="text-xs text-[var(--text-muted)]">Check cadence</dt>
                <dd className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                  30s–3600s · GET / HEAD
                </dd>
              </div>
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <dt className="text-xs text-[var(--text-muted)]">Destination safety</dt>
                <dd className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                  Public endpoint validation
                </dd>
              </div>
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <dt className="text-xs text-[var(--text-muted)]">Release correlation</dt>
                <dd className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                  Signed deployment events
                </dd>
              </div>
            </dl>

            <HeroPreview />
          </div>
        </section>

        {/* 2. Right-to-Left Continuous Monitoring Capabilities Marquee */}
        <section
          aria-label="Core monitoring reliability pillars"
          className="border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/40 py-8 overflow-hidden"
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 mb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
                Designed for dependable production visibility
              </h2>
            </div>
            <a
              href="#security"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              <span>Explore security safeguards</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>

          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 loop-marquee-container loop-marquee-mask overflow-hidden">
            <div className="loop-marquee-track py-1">
              {[0, 1].map((dupIdx) => (
                <ul
                  key={dupIdx}
                  aria-hidden={dupIdx === 1 || undefined}
                  className="flex items-stretch gap-4 pr-4 shrink-0"
                >
                  {PLATFORM_PILLARS.map(({ name, layer, detail, icon: Icon }) => (
                    <li
                      key={`${dupIdx}-${name}`}
                      className="w-[290px] rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-3.5 shadow-[var(--shadow-xs)] shrink-0 transition-colors hover:border-[var(--border-strong)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Icon
                            className="w-4 h-4 text-[var(--accent-signal)] shrink-0"
                            aria-hidden="true"
                          />
                          <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {name}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap shrink-0">
                          {layer}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                        {detail}
                      </p>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Operational Clarity Comparator + Asymmetric Bento Capabilities + 3-Step Flow */}
        <section id="features" className="border-b border-[var(--border-subtle)]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-14 sm:py-20 space-y-16">
            <OperationalClaritySection />
            <CapabilitiesBentoSection />
          </div>
        </section>

        {/* 4. Unified Interactive Product Showcase */}
        <section id="product" className="border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/35">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-14 sm:py-20">
            <ProductShowcase onNavigate={onNavigate} publicStatusCount={statusPages.length} />
          </div>
        </section>

        {/* 5. Security Safeguards & Audience */}
        <SecuritySection />

        {/* 6. FAQ + Conversion Panel */}
        <section id="faq" className="border-b border-[var(--border-subtle)]">
          <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-14 sm:py-20">
            <div className="mb-8 space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
                Frequently asked questions
              </h2>
              <p className="text-sm sm:text-base text-[var(--text-muted)]">
                Answers reflect how Loop monitors services, tracks incidents, and protects your
                workspace.
              </p>
            </div>
            <FaqAccordion />
          </div>
        </section>

        <BottomCtaSection isAuthenticated={isAuthenticated} onNavigate={onNavigate} />
      </main>

      {/* Quiet Multi-column Footer */}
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
                Platform
              </h3>
              <ul className="space-y-2 text-sm text-[var(--text-muted)]">
                <li>
                  <a href="#features" className="hover:text-[var(--text-primary)] transition-colors">
                    Capabilities
                  </a>
                </li>
                <li>
                  <a href="#product" className="hover:text-[var(--text-primary)] transition-colors">
                    Workspace tour
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/status')}
                    className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    Status directory
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-primary)]">
                Resources
              </h3>
              <ul className="space-y-2 text-sm text-[var(--text-muted)]">
                <li>
                  <a href="#how-it-works" className="hover:text-[var(--text-primary)] transition-colors">
                    How it works
                  </a>
                </li>
                <li>
                  <a href="#security" className="hover:text-[var(--text-primary)] transition-colors">
                    Security &amp; privacy
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-[var(--text-primary)] transition-colors">
                    Common questions
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-primary)]">
                Account
              </h3>
              <ul className="space-y-2 text-sm text-[var(--text-muted)]">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/login')}
                    className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    Sign in
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/register')}
                    className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    Create account
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/status')}
                    className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    Public status
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
            <span>© {new Date().getFullYear()} Loop. All preview widgets labeled as sample data.</span>
            <span>Uptime monitoring &amp; deployment intelligence</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
