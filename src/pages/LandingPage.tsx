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
  SlidersHorizontal,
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

const QUICK_START_CARDS = [
  {
    icon: SlidersHorizontal,
    tag: 'Step 01 · Setup',
    title: 'Register endpoint',
    description:
      'Add any public website or API endpoint with GET or HEAD checks, expected status codes, and timeout rules.',
    spec: '30s – 3600s check schedule',
    meta: 'Public destination guard enabled',
  },
  {
    icon: Activity,
    tag: 'Step 02 · Monitor',
    title: 'Tune alert rules',
    description:
      'Set consecutive failure thresholds from 1 to 10 checks so single blips never flood your inbox.',
    spec: 'Deduplicated incident stream',
    meta: 'Automatic recovery detection',
  },
  {
    icon: Globe,
    tag: 'Step 03 · Publish',
    title: 'Share clear status',
    description:
      'Track signed releases alongside latency charts and publish a privacy-filtered status page for customers.',
    spec: 'Custom public status page',
    meta: 'Target URLs and emails stay private',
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
        {/* 1. Centered Editorial Hero + Interactive Workspace Console */}
        <section className="loop-instrument-grid border-b border-[var(--border-subtle)]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-14 pb-16 sm:pt-20 sm:pb-24 space-y-12">
            <div className="max-w-3xl mx-auto text-center space-y-6">
              <h1 className="font-display tracking-[-0.035em] text-[clamp(2.35rem,4.6vw,3.85rem)] leading-[1.08] font-semibold">
                <span className="block text-[var(--text-muted)] font-medium">
                  Know when services break
                </span>
                <span className="block text-[var(--text-primary)]">
                  Respond before{' '}
                  <em className="font-editorial font-normal not-italic">
                    <span className="font-editorial">users notice</span>
                  </em>
                </span>
              </h1>

              <p className="text-base sm:text-lg text-[var(--text-secondary)] max-w-xl mx-auto leading-relaxed">
                Continuous website and API monitoring with failure deduplication, signed deployment
                context, and privacy-filtered public status pages.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-4 pt-1">
                <Button size="lg" onClick={() => onNavigate(primaryDestination)}>
                  <span>{isAuthenticated ? 'Open dashboard' : 'Start monitoring'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Button>
                <button
                  type="button"
                  onClick={() => onNavigate('/status')}
                  className="min-h-11 px-4 inline-flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-elevated)] text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors whitespace-nowrap cursor-pointer shadow-[var(--shadow-xs)]"
                >
                  <span>Browse public status</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs font-mono text-[var(--text-muted)] pt-1">
                <span>30s–3600s schedules</span>
                <span aria-hidden="true">·</span>
                <span>Public target protection</span>
                <span aria-hidden="true">·</span>
                <span>Signed release correlation</span>
              </div>
            </div>

            <HeroPreview />
          </div>
        </section>

        {/* 2. Clean Continuous Monitoring Ticker */}
        <section
          aria-label="Core monitoring capabilities"
          className="border-b border-[var(--border-subtle)] bg-[var(--surface-canvas)] py-8 overflow-hidden"
        >
          <p className="text-center text-xs font-medium text-[var(--text-muted)] mb-5 px-4">
            Built for reliable production visibility across every workflow
          </p>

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
                      className="w-[290px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-3.5 shadow-[var(--shadow-xs)] shrink-0 transition-colors hover:border-[var(--border-default)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Icon
                            className="w-4 h-4 text-[var(--text-primary)] shrink-0"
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

        {/* 3. Quick Start 3-Step Flow ("Up and running in minutes.") */}
        <section id="how-it-works" className="border-b border-[var(--border-subtle)]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-24 space-y-12">
            <div className="max-w-2xl mx-auto text-center space-y-3">
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
                Up and running in <span className="font-editorial">minutes.</span>
              </h2>
              <p className="text-sm sm:text-base text-[var(--text-muted)] leading-relaxed">
                Register your public endpoints, define failure rules, and publish live customer
                status with zero guesswork.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {QUICK_START_CARDS.map((card) => {
                const CardIcon = card.icon;
                return (
                  <article
                    key={card.title}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-6 sm:p-7 shadow-[var(--shadow-sm)] flex flex-col justify-between gap-7"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <CardIcon
                          className="w-4 h-4 text-[var(--text-muted)] shrink-0"
                          aria-hidden="true"
                        />
                        <span className="font-mono text-xs text-[var(--text-muted)]">
                          {card.tag}
                        </span>
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                          {card.title}
                        </h3>
                        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                          {card.description}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/55 overflow-hidden">
                      <div className="px-4 py-2.5 text-xs font-mono font-medium text-[var(--text-primary)]">
                        {card.spec}
                      </div>
                      <div className="px-4 py-2 border-t border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-muted)]">
                        {card.meta}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Asymmetric Bento Capabilities + Clean Visibility Explorer */}
        <section id="features" className="border-b border-[var(--border-subtle)]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-24 space-y-20">
            <CapabilitiesBentoSection />
            <OperationalClaritySection />
          </div>
        </section>

        {/* 5. Unified Interactive Product Showcase */}
        <section id="product" className="border-b border-[var(--border-subtle)]">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <ProductShowcase onNavigate={onNavigate} publicStatusCount={statusPages.length} />
          </div>
        </section>

        {/* 6. Security Safeguards & Audience */}
        <SecuritySection />

        {/* 7. FAQ */}
        <section id="faq" className="border-b border-[var(--border-subtle)]">
          <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-16 sm:py-24">
            <div className="mb-10 text-center space-y-3">
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
                Frequently asked <span className="font-editorial">questions</span>
              </h2>
              <p className="text-sm sm:text-base text-[var(--text-muted)] max-w-xl mx-auto leading-relaxed">
                Answers reflect how Loop monitors services, tracks incidents, and protects your
                workspace.
              </p>
            </div>
            <FaqAccordion />
          </div>
        </section>

        <BottomCtaSection isAuthenticated={isAuthenticated} onNavigate={onNavigate} />
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-14">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
            <div className="md:col-span-5 space-y-4">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="inline-flex items-center gap-2 font-display text-base font-bold text-[var(--text-primary)] cursor-pointer"
              >
                <LoopLogo className="w-5 h-5" />
                <span>Loop</span>
              </button>
              <p className="font-display text-2xl font-semibold tracking-[-0.025em] text-[var(--text-primary)] leading-snug max-w-xs">
                Track uptime, <span className="font-editorial">ship with confidence.</span>
              </p>
              <p className="text-sm text-[var(--text-muted)] max-w-sm leading-relaxed">
                Continuous monitoring, incident deduplication, release context, and privacy-filtered
                public status pages.
              </p>
            </div>

            <div className="md:col-span-2 space-y-3">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Sections</h3>
              <ul className="space-y-2 text-sm text-[var(--text-muted)]">
                <li>
                  <a href="#how-it-works" className="hover:text-[var(--text-primary)] transition-colors">
                    How it works
                  </a>
                </li>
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
                  <a href="#security" className="hover:text-[var(--text-primary)] transition-colors">
                    Security
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-[var(--text-primary)] transition-colors">
                    FAQ
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-3">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Product</h3>
              <ul className="space-y-2 text-sm text-[var(--text-muted)]">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('/status')}
                    className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    Status directory
                  </button>
                </li>
                <li>
                  <a href="#features" className="hover:text-[var(--text-primary)] transition-colors">
                    Honest uptime math
                  </a>
                </li>
                <li>
                  <a href="#security" className="hover:text-[var(--text-primary)] transition-colors">
                    Privacy &amp; protection
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2 space-y-3">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Account</h3>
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

          <div className="mt-12 pt-6 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
            <span>© {new Date().getFullYear()} Loop. All preview widgets labeled as sample data.</span>
            <span>Uptime monitoring &amp; deployment intelligence</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
