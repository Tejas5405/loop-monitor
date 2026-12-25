import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from './Button';
import { cn } from './cn';

export interface SkeletonRowsProps {
  rows?: number;
  className?: string;
}

export function SkeletonRows({ rows = 4, className }: SkeletonRowsProps) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading content"
      className={cn(
        'divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-[var(--radius-lg)] bg-[var(--surface-elevated)]',
        className
      )}
    >
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-12 px-4 flex items-center justify-between gap-4 animate-pulse">
          <div className="h-3.5 w-40 bg-[var(--surface-subtle)] rounded-[var(--radius-sm)]" />
          <div className="h-3.5 w-24 bg-[var(--surface-subtle)] rounded-[var(--radius-sm)]" />
          <div className="h-3.5 w-16 bg-[var(--surface-subtle)] rounded-[var(--radius-sm)]" />
        </div>
      ))}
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
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorPanel({
  title = 'Unable to load data',
  message,
  onRetry,
  retryLabel = 'Try again',
  className,
}: ErrorPanelProps) {
  return (
    <div
      role="alert"
      className={cn(
        'rounded-[var(--radius-lg)] border border-[var(--status-down-border)] bg-[var(--status-down-bg)] p-5',
        className
      )}
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[var(--status-down)] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-[var(--status-down)]">{title}</h3>
          <p className="mt-1 text-sm text-[var(--text-primary)]">{message}</p>
          {onRetry ? (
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
