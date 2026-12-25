import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock, Globe, Moon, Sun, XCircle } from 'lucide-react';
import { apiFetch } from '../api';
import {
  AvailabilityStrip,
  Button,
  Card,
  EmptyState,
  ErrorPanel,
  formatDateTime,
  formatDuration,
  formatLatency,
  formatUptime,
  LoopLogo,
  SkeletonRows,
  StatusLabel,
  StatusPageSkeleton,
} from '../components/ui';
import { classifyApiError } from '../utils/ux';
import type { PublicStatusPayload } from '../types';

interface StatusDirectoryProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigate: (path: string) => void;
}

export function StatusDirectoryPage({ theme, onToggleTheme, onNavigate }: StatusDirectoryProps) {
  const [pages, setPages] = useState<Array<{ slug: string; title: string; public_services_count: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [errorObj, setErrorObj] = useState<unknown>(null);

  const loadDirectory = () => {
    setLoading(true);
    setErrorObj(null);
    apiFetch<{ pages: Array<{ slug: string; title: string; public_services_count: number }> }>('/api/status')
      .then((res) => setPages(res.pages))
      .catch((err) => {
        setPages([]);
        setErrorObj(err);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDirectory();
  }, []);

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)] flex flex-col overflow-x-clip">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className="sticky top-0 z-[var(--z-sticky)] h-16 border-b border-[var(--border-subtle)] bg-[var(--surface-canvas)]/90 backdrop-blur-md">
        <div className="max-w-[960px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 font-display font-bold text-base text-[var(--text-primary)] cursor-pointer"
          >
            <LoopLogo className="w-6 h-6" />
            <span>Loop Status</span>
          </button>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => onNavigate('/')}>
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Back to Loop</span>
            </Button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="h-10 w-10 inline-flex items-center justify-center rounded-[var(--radius-md)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 max-w-[960px] w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8 focus:outline-none">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Public status pages
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)] max-w-2xl">
            Live service availability views published by Loop workspaces. Private URLs, check notes, and account details are never exposed.
          </p>
        </div>

        {loading ? (
          <SkeletonRows rows={3} />
        ) : errorObj ? (
          <ErrorPanel apiError={errorObj} onRetry={loadDirectory} />
        ) : pages.length === 0 ? (
          <EmptyState
            icon={<Globe className="w-5 h-5" aria-hidden="true" />}
            title="No public status pages published yet"
            description="Create a Loop account and mark at least one monitor as public to publish your status page."
            action={
              <Button variant="primary" onClick={() => onNavigate('/register')}>
                Create account
              </Button>
            }
          />
        ) : (
          <Card className="divide-y divide-[var(--border-subtle)] overflow-hidden">
            {pages.map((p) => (
              <button
                key={p.slug}
                type="button"
                onClick={() => onNavigate(`/status/${p.slug}`)}
                className="w-full px-5 py-4 text-left hover:bg-[var(--surface-subtle)]/60 transition-colors flex items-center justify-between gap-4 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-[var(--text-primary)] truncate">
                    {p.title}
                  </p>
                  <p className="text-xs font-mono text-[var(--text-muted)] mt-0.5 truncate">
                    /status/{p.slug}
                  </p>
                </div>
                <span className="text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap shrink-0">
                  {p.public_services_count} public service{p.public_services_count === 1 ? '' : 's'}
                </span>
              </button>
            ))}
          </Card>
        )}
      </main>

      <footer className="border-t border-[var(--border-subtle)] py-6 text-center text-xs text-[var(--text-muted)]">
        Powered by Loop — Uptime Monitoring &amp; Deployment Intelligence
      </footer>
    </div>
  );
}

interface PublicStatusPageProps {
  slug: string;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigate: (path: string) => void;
}

export function PublicStatusPage({ slug, theme, onToggleTheme, onNavigate }: PublicStatusPageProps) {
  const [data, setData] = useState<PublicStatusPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorObj, setErrorObj] = useState<unknown>(null);

  const loadPage = () => {
    setLoading(true);
    setErrorObj(null);
    apiFetch<PublicStatusPayload>(`/api/status/${encodeURIComponent(slug)}`)
      .then((res) => setData(res))
      .catch((err) => setErrorObj(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadPage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const bannerConfig = {
    operational: {
      text: 'All public systems operational',
      classes: 'border-[var(--status-up-border)] bg-[var(--status-up-bg)] text-[var(--status-up)]',
      icon: CheckCircle2,
    },
    degraded: {
      text: 'Some services are experiencing degraded performance',
      classes:
        'border-[var(--status-degraded-border)] bg-[var(--status-degraded-bg)] text-[var(--status-degraded)]',
      icon: AlertTriangle,
    },
    major_outage: {
      text: 'Active service outage detected',
      classes:
        'border-[var(--status-down-border)] bg-[var(--status-down-bg)] text-[var(--status-down)]',
      icon: XCircle,
    },
    pending: {
      text: 'Awaiting initial monitoring checks',
      classes:
        'border-[var(--status-muted-border)] bg-[var(--status-muted-bg)] text-[var(--status-muted)]',
      icon: Clock,
    },
    no_services: {
      text: 'No public services published',
      classes:
        'border-[var(--status-muted-border)] bg-[var(--status-muted-bg)] text-[var(--status-muted)]',
      icon: Clock,
    },
  };

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)] flex flex-col overflow-x-clip">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className="sticky top-0 z-[var(--z-sticky)] h-16 border-b border-[var(--border-subtle)] bg-[var(--surface-canvas)]/90 backdrop-blur-md">
        <div className="max-w-[960px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 font-display font-bold text-base text-[var(--text-primary)] cursor-pointer"
          >
            <LoopLogo className="w-6 h-6" />
            <span>Loop Status</span>
          </button>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => onNavigate('/status')}>
              All status pages
            </Button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="h-10 w-10 inline-flex items-center justify-center rounded-[var(--radius-md)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 max-w-[960px] w-full mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8 focus:outline-none">
        {loading ? (
          <StatusPageSkeleton />
        ) : errorObj || !data ? (
          (() => {
            const classified = errorObj ? classifyApiError(errorObj) : null;
            if (classified && classified.code !== 404) {
              return <ErrorPanel apiError={errorObj} onRetry={loadPage} />;
            }
            return (
              <EmptyState
                icon={<Globe className="w-5 h-5" aria-hidden="true" />}
                title="Status page not found"
                description={
                  classified?.message || 'Verify the status page URL slug and try again.'
                }
                action={
                  <Button variant="primary" onClick={() => onNavigate('/status')}>
                    Browse status pages
                  </Button>
                }
              />
            );
          })()
        ) : (
          <>
            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                {data.title}
              </h1>
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                Last updated {formatDateTime(data.updatedAt)} · Private target details remain hidden
              </p>
            </div>

            {(() => {
              const cfg = bannerConfig[data.overallStatus];
              const Icon = cfg.icon;
              return (
                <div
                  role="status"
                  className={`px-5 py-4 border rounded-[var(--radius-lg)] flex items-center gap-3 font-semibold text-sm ${cfg.classes}`}
                >
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>{cfg.text}</span>
                </div>
              );
            })()}

            {data.activeIncidents.length > 0 ? (
              <section className="space-y-3" aria-label="Active incidents">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Active incidents
                </h2>
                <Card className="divide-y divide-[var(--status-down-border)] border-[var(--status-down-border)] overflow-hidden">
                  {data.activeIncidents.map((inc) => (
                    <div key={inc.id} className="px-5 py-4 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          {inc.title}
                        </p>
                        <StatusLabel status={inc.status as 'active' | 'acknowledged'} />
                      </div>
                      <p className="text-xs text-[var(--text-muted)] tabular-nums">
                        {inc.service_name} · Started {formatDateTime(inc.started_at)}
                      </p>
                    </div>
                  ))}
                </Card>
              </section>
            ) : null}

            <section className="space-y-3" aria-label="Monitored services">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Services</h2>
              {data.services.length === 0 ? (
                <Card className="p-8 text-center text-sm text-[var(--text-muted)]">
                  No public services enabled.
                </Card>
              ) : (
                <Card className="divide-y divide-[var(--border-subtle)] overflow-hidden">
                  {data.services.map((svc) => (
                    <div key={svc.id} className="p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {svc.name}
                          </p>
                          <p className="text-xs text-[var(--text-muted)] tabular-nums mt-0.5">
                            {svc.serviceType.toUpperCase()} · 24h {formatUptime(svc.uptime24hPct)} · 7d{' '}
                            {formatUptime(svc.uptime7dPct)} · 30d {formatUptime(svc.uptime30dPct)} ·{' '}
                            {formatLatency(svc.avgLatency24hMs)} avg
                          </p>
                        </div>
                        <StatusLabel status={svc.status} />
                      </div>
                      <AvailabilityStrip
                        buckets={svc.availabilityBuckets}
                        heightClass="h-6"
                        showLegend
                        label={`24-hour availability for ${svc.name}`}
                      />
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span>24 hours ago</span>
                        <span>Now</span>
                      </div>
                    </div>
                  ))}
                </Card>
              )}
            </section>

            <section className="space-y-3" aria-label="Incident history">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Incident history
              </h2>
              {data.incidentHistory.length === 0 ? (
                <Card className="p-6 text-sm text-[var(--text-muted)] text-center">
                  No resolved incidents recorded for public services.
                </Card>
              ) : (
                <Card className="divide-y divide-[var(--border-subtle)] overflow-hidden">
                  {data.incidentHistory.map((inc) => (
                    <div
                      key={inc.id}
                      className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {inc.title}
                        </p>
                        <p className="text-xs text-[var(--text-muted)] tabular-nums mt-0.5">
                          {inc.service_name} · {formatDateTime(inc.started_at)} · Duration{' '}
                          {formatDuration(inc.resolution_duration_sec)}
                        </p>
                      </div>
                      <StatusLabel status="resolved" />
                    </div>
                  ))}
                </Card>
              )}
            </section>
          </>
        )}
      </main>

      <footer className="border-t border-[var(--border-subtle)] py-6 px-4 text-center text-xs text-[var(--text-muted)]">
        Powered by{' '}
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-2 cursor-pointer"
        >
          Loop
        </button>{' '}
        — Uptime Monitoring &amp; Deployment Intelligence
      </footer>
    </div>
  );
}
