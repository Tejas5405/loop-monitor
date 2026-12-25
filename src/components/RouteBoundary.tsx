import React from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';
import { Button } from './ui/Button';

interface RouteErrorBoundaryState {
  hasError: boolean;
}

/**
 * Guards lazy-loaded route chunks against transient network failures or
 * stale asset hashes after deployments without leaving a blank screen.
 */
export class RouteErrorBoundary extends React.Component<
  { children: React.ReactNode; resetKey?: string },
  RouteErrorBoundaryState
> {
  state: RouteErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): RouteErrorBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: { resetKey?: string }) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="min-h-[50vh] flex items-center justify-center px-4 py-12"
      >
        <div className="max-w-md w-full rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-elevated)] p-6 text-center space-y-4 shadow-[var(--shadow-sm)]">
          <div className="mx-auto h-10 w-10 rounded-full bg-[var(--status-down-bg)] text-[var(--status-down)] flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Unable to load this view
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              A page module failed to load. Check your connection or reload to fetch the latest version.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <Button
              variant="primary"
              size="sm"
              onClick={() => window.location.reload()}
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reload page</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => this.setState({ hasError: false })}
            >
              Try again
            </Button>
          </div>
        </div>
      </div>
    );
  }
}

export function RouteFallback({ fullscreen = false }: { fullscreen?: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={
        fullscreen
          ? 'min-h-screen bg-[var(--surface-canvas)] flex flex-col items-center justify-center px-4 gap-4'
          : 'min-h-[360px] w-full space-y-4 py-2'
      }
    >
      <span className="sr-only">Loading page content…</span>
      {fullscreen ? (
        <div className="w-full max-w-md space-y-3">
          <div className="h-6 w-28 rounded-[var(--radius-md)] bg-[var(--surface-subtle)] animate-pulse motion-reduce:animate-none mx-auto" />
          <div className="h-32 w-full rounded-[var(--radius-lg)] bg-[var(--surface-elevated)] border border-[var(--border-subtle)] animate-pulse motion-reduce:animate-none" />
        </div>
      ) : (
        <>
          <div className="h-8 w-48 rounded-[var(--radius-md)] bg-[var(--surface-subtle)] animate-pulse motion-reduce:animate-none" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="h-24 rounded-[var(--radius-lg)] bg-[var(--surface-elevated)] border border-[var(--border-subtle)] animate-pulse motion-reduce:animate-none" />
            <div className="h-24 rounded-[var(--radius-lg)] bg-[var(--surface-elevated)] border border-[var(--border-subtle)] animate-pulse motion-reduce:animate-none" />
            <div className="h-24 rounded-[var(--radius-lg)] bg-[var(--surface-elevated)] border border-[var(--border-subtle)] animate-pulse motion-reduce:animate-none" />
          </div>
          <div className="h-64 rounded-[var(--radius-lg)] bg-[var(--surface-elevated)] border border-[var(--border-subtle)] animate-pulse motion-reduce:animate-none" />
        </>
      )}
    </div>
  );
}
