import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, PauseCircle, XCircle } from 'lucide-react';
import type { AvailabilityBucket, ServiceStatus } from '../types';

export function LoopLogo({ className = 'w-6 h-6' }: { className?: string }) {
  const gradId = React.useId();
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="3" y1="9" x2="29" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" className="[stop-color:#1D4ED8] dark:[stop-color:#60A5FA]" />
          <stop offset="52%" className="[stop-color:#2563EB] dark:[stop-color:#3B82F6]" />
          <stop offset="100%" className="[stop-color:#0EA5E9] dark:[stop-color:#38BDF8]" />
        </linearGradient>
      </defs>
      <path
        d="M11.7 11.7C10.5 10.3 9.3 9.5 7.9 9.5C5.2 9.5 3.2 12.4 3.2 16C3.2 19.6 5.2 22.5 7.9 22.5C10.4 22.5 12.4 20.3 16 16C19.6 11.7 21.6 9.5 24.1 9.5C26.8 9.5 28.8 12.4 28.8 16C28.8 19.6 26.8 22.5 24.1 22.5C22.7 22.5 21.5 21.7 20.3 20.3"
        stroke={`url(#${gradId})`}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Unboxed semantic status label — always pairs color with an icon and text label
 * (never hue-only and never enclosed in a pill badge).
 */
export function StatusLabel({
  status,
  enabled = true,
}: {
  status: ServiceStatus | 'active' | 'acknowledged' | 'resolved' | 'success' | 'failed' | 'in_progress' | 'rolled_back';
  enabled?: boolean;
}) {
  if (!enabled) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
        <PauseCircle className="w-3.5 h-3.5 shrink-0" />
        Paused
      </span>
    );
  }

  switch (status) {
    case 'up':
    case 'resolved':
    case 'success':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          {status === 'up' ? 'Operational' : status === 'resolved' ? 'Resolved' : 'Success'}
        </span>
      );
    case 'degraded':
    case 'acknowledged':
    case 'rolled_back':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          {status === 'degraded' ? 'Degraded' : status === 'acknowledged' ? 'Acknowledged' : 'Rolled back'}
        </span>
      );
    case 'down':
    case 'active':
    case 'failed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-400 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          {status === 'down' ? 'Down' : status === 'active' ? 'Active' : 'Failed'}
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          {status === 'in_progress' ? 'In progress' : 'Pending'}
        </span>
      );
  }
}

export function AvailabilityStrip({
  buckets,
  heightClass = 'h-7',
}: {
  buckets: AvailabilityBucket[];
  heightClass?: string;
}) {
  return (
    <div
      className="flex items-end gap-[3px] w-full"
      role="img"
      aria-label="Service availability timeline"
    >
      {buckets.map((bucket, idx) => {
        const bg =
          bucket.status === 'up'
            ? 'bg-emerald-500 dark:bg-emerald-500'
            : bucket.status === 'degraded'
              ? 'bg-amber-500 dark:bg-amber-400'
              : bucket.status === 'down'
                ? 'bg-red-500 dark:bg-red-500'
                : 'bg-slate-200 dark:bg-slate-800';

        const tooltip =
          bucket.status === 'no_data'
            ? `${new Date(bucket.startMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}: No data recorded`
            : `${new Date(bucket.startMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}: ${bucket.uptimePct}% (${bucket.successfulChecks}/${bucket.totalChecks} checks${bucket.avgLatencyMs !== null ? `, ${bucket.avgLatencyMs}ms avg` : ''})`;

        return (
          <div
            key={`${bucket.startMs}-${idx}`}
            title={tooltip}
            className={`flex-1 rounded-[2px] transition-opacity hover:opacity-80 ${heightClass} ${bg}`}
          />
        );
      })}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900/40">
      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
        {description}
      </p>
      {action ? <div className="mt-5 flex items-center justify-center gap-3 flex-wrap">{action}</div> : null}
    </div>
  );
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-12 px-4 flex items-center justify-between gap-4 animate-pulse">
          <div className="h-3.5 w-40 bg-slate-200 dark:bg-slate-800 rounded" />
          <div className="h-3.5 w-24 bg-slate-200 dark:bg-slate-800 rounded" />
          <div className="h-3.5 w-16 bg-slate-200 dark:bg-slate-800 rounded" />
        </div>
      ))}
    </div>
  );
}

export function formatUptime(pct: number | null | undefined): string {
  if (pct === null || pct === undefined) return '—';
  return `${pct.toFixed(2)}%`;
}

export function formatLatency(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '—';
  return `${Math.round(ms)} ms`;
}

export function formatDateTime(ts: number | null | undefined): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatRelative(ts: number | null | undefined): string {
  if (!ts) return 'Never';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return 'Ongoing';
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const remSec = seconds % 60;
  if (mins < 60) return remSec ? `${mins}m ${remSec}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}
