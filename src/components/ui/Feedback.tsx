import React, { useEffect, useState } from 'react';
import { AlertCircle, RefreshCw, WifiOff } from 'lucide-react';
import { classifyApiError } from '../../utils/ux';
import { Button } from './Button';
import { cn } from './cn';

function ShimmerBar({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] animate-pulse motion-reduce:animate-none',
        className
      )}
    />
  );
}

export interface SkeletonRowsProps {
  rows?: number;
  className?: string;
}

export function SkeletonRows({ rows = 4, className }: SkeletonRowsProps) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading content"
      className={cn(
        'divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-[var(--radius-lg)] bg-[var(--surface-elevated)]',
        className
      )}
    >
      <span className="sr-only">Loading content…</span>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-14 px-4 flex items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0 flex-1">
            <ShimmerBar className="h-3.5 w-44 max-w-[60%]" />
            <ShimmerBar className="h-2.5 w-60 max-w-[80%]" />
          </div>
          <ShimmerBar className="h-3.5 w-20 hidden sm:block shrink-0" />
          <ShimmerBar className="h-3.5 w-14 shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading dashboard" className="space-y-6">
      <span className="sr-only">Loading dashboard…</span>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
        <div className="space-y-2">
          <ShimmerBar className="h-7 w-36" />
          <ShimmerBar className="h-4 w-72 max-w-full" />
        </div>
        <div className="flex items-center gap-2">
          <ShimmerBar className="h-9 w-24 rounded-[var(--radius-md)]" />
          <ShimmerBar className="h-9 w-28 rounded-[var(--radius-md)]" />
        </div>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <ShimmerBar className="h-10 w-80 max-w-full rounded-[var(--radius-md)]" />
        <ShimmerBar className="h-10 w-56 rounded-[var(--radius-md)]" />
      </div>

      <div className="rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] overflow-hidden grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="p-4 sm:p-5 flex flex-col justify-between gap-3">
            <ShimmerBar className="h-3 w-20" />
            <div className="space-y-2">
              <ShimmerBar className="h-7 w-16" />
              <ShimmerBar className="h-2.5 w-24" />
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <ShimmerBar className="h-5 w-48" />
            <ShimmerBar className="h-4 w-24" />
          </div>
          <ShimmerBar className="h-[240px] w-full rounded-[var(--radius-md)]" />
        </div>
        <div className="lg:col-span-4 rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5 space-y-3">
          <ShimmerBar className="h-5 w-36" />
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="py-2 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] last:border-0">
              <div className="space-y-1.5 flex-1">
                <ShimmerBar className="h-3.5 w-32" />
                <ShimmerBar className="h-2.5 w-20" />
              </div>
              <ShimmerBar className="h-3.5 w-12" />
            </div>
          ))}
        </div>
      </div>

      <SkeletonRows rows={4} />
    </div>
  );
}

export function DetailPageSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading details" className="space-y-6">
      <span className="sr-only">Loading details…</span>
      <div className="pb-5 border-b border-[var(--border-subtle)] space-y-2.5">
        <ShimmerBar className="h-3.5 w-28" />
        <ShimmerBar className="h-8 w-64 max-w-full" />
        <ShimmerBar className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-24 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 space-y-3"
          >
            <ShimmerBar className="h-3 w-20" />
            <ShimmerBar className="h-6 w-16" />
          </div>
        ))}
      </div>
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5 space-y-3">
        <ShimmerBar className="h-5 w-48" />
        <ShimmerBar className="h-6 w-full" />
        <ShimmerBar className="h-[200px] w-full" />
      </div>
      <SkeletonRows rows={4} />
    </div>
  );
}

export function StatusPageSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading status page" className="space-y-6">
      <span className="sr-only">Loading status page…</span>
      <div className="space-y-2">
        <ShimmerBar className="h-8 w-64 max-w-full" />
        <ShimmerBar className="h-3.5 w-80 max-w-full" />
      </div>
      <div className="h-14 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-5 flex items-center gap-3">
        <ShimmerBar className="h-5 w-5 rounded-full" />
        <ShimmerBar className="h-4 w-52" />
      </div>
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] divide-y divide-[var(--border-subtle)]">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="p-5 space-y-3">
            <div className="flex justify-between gap-4">
              <ShimmerBar className="h-4 w-40" />
              <ShimmerBar className="h-4 w-20" />
            </div>
            <ShimmerBar className="h-6 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading settings" className="space-y-6 max-w-3xl">
      <span className="sr-only">Loading settings…</span>
      <div className="space-y-2 pb-5 border-b border-[var(--border-subtle)]">
        <ShimmerBar className="h-7 w-32" />
        <ShimmerBar className="h-4 w-72 max-w-full" />
      </div>
      <ShimmerBar className="h-10 w-full max-w-md rounded-[var(--radius-md)]" />
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-6 space-y-5">
        <ShimmerBar className="h-5 w-48" />
        <ShimmerBar className="h-10 w-full" />
        <ShimmerBar className="h-10 w-full" />
        <ShimmerBar className="h-10 w-2/3" />
      </div>
    </div>
  );
}

export function OfflineBanner({ className }: { className?: string }) {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (online) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={cn(
        'w-full bg-[var(--status-degraded-bg)] border-b border-[var(--status-degraded-border)] px-4 py-2.5 text-xs text-[var(--status-degraded)] flex items-center justify-center gap-2 font-medium',
        className
      )}
    >
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>You appear to be offline. Live updates are paused until your connection returns.</span>
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'py-12 px-6 text-center border border-dashed border-[var(--border-default)] rounded-[var(--radius-lg)] bg-[var(--surface-elevated)]',
        className
      )}
    >
      {icon ? (
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] bg-[var(--surface-subtle)] text-[var(--text-muted)]">
          {icon}
        </div>
      ) : null}
      <h3 className="text-base font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="mt-1.5 text-sm text-[var(--text-muted)] max-w-md mx-auto">
        {description}
      </p>
      {action ? (
        <div className="mt-5 flex items-center justify-center gap-3 flex-wrap">{action}</div>
      ) : null}
    </div>
  );
}

export interface ErrorPanelProps {
  title?: string;
  message?: string;
  apiError?: unknown;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorPanel({
  title,
  message,
  apiError,
  onRetry,
  retryLabel = 'Try again',
  className,
}: ErrorPanelProps) {
  const classified = apiError !== undefined ? classifyApiError(apiError) : null;
  const resolvedTitle = title ?? classified?.title ?? 'Unable to load data';
  const resolvedMessage =
    message ?? classified?.message ?? 'An unexpected error occurred. Please try again.';
  const isRateLimit = classified?.code === 429;
  const showRetry = Boolean(onRetry) && (!classified || classified.retryable || classified.code === 'NETWORK');

  return (
    <div
      role="alert"
      className={cn(
        'rounded-[var(--radius-lg)] border p-5',
        isRateLimit || classified?.isOffline
          ? 'border-[var(--status-degraded-border)] bg-[var(--status-degraded-bg)]'
          : 'border-[var(--status-down-border)] bg-[var(--status-down-bg)]',
        className
      )}
    >
      <div className="flex items-start gap-3">
        {classified?.isOffline ? (
          <WifiOff
            className="w-5 h-5 text-[var(--status-degraded)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
        ) : (
          <AlertCircle
            className={cn(
              'w-5 h-5 shrink-0 mt-0.5',
              isRateLimit ? 'text-[var(--status-degraded)]' : 'text-[var(--status-down)]'
            )}
            aria-hidden="true"
          />
        )}
        <div className="min-w-0 flex-1">
          <h3
            className={cn(
              'text-sm font-semibold',
              isRateLimit || classified?.isOffline
                ? 'text-[var(--status-degraded)]'
                : 'text-[var(--status-down)]'
            )}
          >
            {resolvedTitle}
          </h3>
          <p className="mt-1 text-sm text-[var(--text-primary)]">{resolvedMessage}</p>
          {showRetry && onRetry ? (
            <div className="mt-4">
              <Button variant="outline" size="sm" onClick={onRetry}>
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                {retryLabel}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
