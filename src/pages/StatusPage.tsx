import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Moon, Sun, XCircle } from 'lucide-react';
import { ApiError, apiFetch } from '../api';
import {
  AvailabilityStrip,
  EmptyState,
  formatDateTime,
  formatDuration,
  formatLatency,
  formatUptime,
  LoopLogo,
  StatusLabel,
} from '../components/ui';
import type { PublicStatusPayload } from '../types';

interface StatusDirectoryProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigate: (path: string) => void;
}

export function StatusDirectoryPage({ theme, onToggleTheme, onNavigate }: StatusDirectoryProps) {
  const [pages, setPages] = useState<Array<{ slug: string; title: string; public_services_count: number }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ pages: Array<{ slug: string; title: string; public_services_count: number }> }>('/api/status')
      .then((res) => setPages(res.pages))
      .catch(() => setPages([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      <header className="h-16 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-[960px] mx-auto h-full px-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 font-display font-bold text-lg text-slate-900 dark:text-white"
          >
            <LoopLogo className="w-6 h-6" />
            Loop
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="max-w-[960px] mx-auto px-6 py-12">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">Public status pages</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Live service availability views published by Loop workspaces. Internal URLs, headers, and secrets are never exposed.
        </p>

        <div className="mt-8">
          {loading ? (
            <div className="h-24 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
          ) : pages.length === 0 ? (
            <EmptyState
              title="No public status pages published yet"
              description="Register a Loop account and mark at least one monitor as public to publish your status page."
              action={
                <button
                  type="button"
                  onClick={() => onNavigate('/register')}
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md"
                >
                  Create account
                </button>
              }
            />
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900">
              {pages.map((p) => (
                <button
                  key={p.slug}
                  type="button"
                  onClick={() => onNavigate(`/status/${p.slug}`)}
                  className="w-full px-5 py-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-center justify-between gap-4"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">{p.title}</p>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">/status/{p.slug}</p>
                  </div>
                  <span className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    {p.public_services_count} public service{p.public_services_count === 1 ? '' : 's'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </main>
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
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    apiFetch<PublicStatusPayload>(`/api/status/${encodeURIComponent(slug)}`)
      .then((res) => setData(res))
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Status page unavailable.'))
      .finally(() => setLoading(false));
  }, [slug]);

  const bannerConfig = {
    operational: {
      text: 'All public systems operational',
      classes: 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-300',
      icon: CheckCircle2,
    },
    degraded: {
      text: 'Some services are experiencing degraded performance',
      classes: 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-300',
      icon: AlertTriangle,
    },
    major_outage: {
      text: 'Active service outage detected',
      classes: 'bg-red-50 border-red-200 text-red-800 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300',
      icon: XCircle,
    },
    pending: {
      text: 'Awaiting initial monitoring checks',
      classes: 'bg-slate-100 border-slate-200 text-slate-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300',
      icon: Clock,
    },
    no_services: {
      text: 'No public services published',
      classes: 'bg-slate-100 border-slate-200 text-slate-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300',
      icon: Clock,
    },
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      <header className="h-16 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-[960px] mx-auto h-full px-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 font-display font-bold text-lg text-slate-900 dark:text-white"
          >
            <LoopLogo className="w-6 h-6" />
            Loop
          </button>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/status')}
              className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            >
              All status pages
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[960px] mx-auto px-6 py-12 space-y-8">
        {loading ? (
          <div className="h-32 bg-slate-200 dark:bg-slate-800 rounded-lg animate-pulse" />
        ) : error || !data ? (
          <EmptyState
            title="Status page not found"
            description={error || 'Verify the status page URL slug and try again.'}
            action={
              <button
                type="button"
                onClick={() => onNavigate('/status')}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md"
              >
                Browse status pages
              </button>
            }
          />
        ) : (
          <>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">{data.title}</h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Updated {formatDateTime(data.updatedAt)} · Internal URLs and credentials scrubbed
              </p>
            </div>

            {(() => {
              const cfg = bannerConfig[data.overallStatus];
              const Icon = cfg.icon;
              return (
                <div className={`px-5 py-4 border rounded-lg flex items-center gap-3 font-medium text-sm ${cfg.classes}`}>
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>{cfg.text}</span>
                </div>
              );
            })()}

            {data.activeIncidents.length > 0 ? (
              <section className="space-y-3">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">Active incidents</h2>
                <div className="divide-y divide-red-200 dark:divide-red-900 border border-red-200 dark:border-red-900 rounded-lg bg-white dark:bg-slate-900">
                  {data.activeIncidents.map((inc) => (
                    <div key={inc.id} className="px-5 py-4">
                      <div className="flex items-center justify-between gap-4">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{inc.title}</p>
                        <StatusLabel status={inc.status as 'active' | 'acknowledged'} />
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {inc.service_name} · Started {formatDateTime(inc.started_at)}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            <section className="space-y-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Services</h2>
              {data.services.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">No public services enabled.</p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900">
                  {data.services.map((svc) => (
                    <div key={svc.id} className="p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">{svc.name}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {svc.serviceType.toUpperCase()} · 24h {formatUptime(svc.uptime24hPct)} · 7d {formatUptime(svc.uptime7dPct)} · 30d {formatUptime(svc.uptime30dPct)} · {formatLatency(svc.avgLatency24hMs)} avg
                          </p>
                        </div>
                        <StatusLabel status={svc.status} />
                      </div>
                      <AvailabilityStrip buckets={svc.availabilityBuckets} heightClass="h-6" />
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>24 hours ago</span>
                        <span>Gray bars indicate no recorded check data</span>
                        <span>Now</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Incident history</h2>
              {data.incidentHistory.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
                  No resolved incidents recorded for public services.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900">
                  {data.incidentHistory.map((inc) => (
                    <div key={inc.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{inc.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {inc.service_name} · {formatDateTime(inc.started_at)} · Duration {formatDuration(inc.resolution_duration_sec)}
                        </p>
                      </div>
                      <StatusLabel status="resolved" />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
