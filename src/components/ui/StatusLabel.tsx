import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, PauseCircle, XCircle } from 'lucide-react';
import type { ServiceStatus } from '../../types';
import { cn } from './cn';

export type StatusLabelValue =
  | ServiceStatus
  | 'operational'
  | 'paused'
  | 'pending'
  | 'unknown'
  | 'active'
  | 'acknowledged'
  | 'resolved'
  | 'success'
  | 'failed'
  | 'in_progress'
  | 'rolled_back';

export interface StatusLabelProps {
  status: StatusLabelValue;
  enabled?: boolean;
  label?: string;
  className?: string;
}

/**
 * Unboxed semantic status label — always pairs color with an icon and text label
 * (never hue-only and never enclosed in a pill badge).
 */
export function StatusLabel({
  status,
  enabled = true,
  label,
  className,
}: StatusLabelProps) {
  if (!enabled || status === 'paused') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-muted)] whitespace-nowrap',
          className
        )}
      >
        <PauseCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        {label ?? 'Paused'}
      </span>
    );
  }

  switch (status) {
    case 'up':
    case 'operational':
    case 'resolved':
    case 'success':
      return (
        <span
          className={cn(
            'inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-up)] whitespace-nowrap',
            className
          )}
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {label ?? (status === 'resolved' ? 'Resolved' : status === 'success' ? 'Success' : 'Operational')}
        </span>
      );
    case 'degraded':
    case 'acknowledged':
    case 'rolled_back':
      return (
        <span
          className={cn(
            'inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-degraded)] whitespace-nowrap',
            className
          )}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {label ??
            (status === 'degraded'
              ? 'Degraded'
              : status === 'acknowledged'
                ? 'Acknowledged'
                : 'Rolled back')}
        </span>
      );
    case 'down':
    case 'active':
    case 'failed':
      return (
        <span
          className={cn(
            'inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-down)] whitespace-nowrap',
            className
          )}
        >
          <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {label ?? (status === 'down' ? 'Down' : status === 'active' ? 'Active' : 'Failed')}
        </span>
      );
    default:
      return (
        <span
          className={cn(
            'inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-muted)] whitespace-nowrap',
            className
          )}
        >
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {label ?? (status === 'in_progress' ? 'In progress' : status === 'unknown' ? 'Unknown' : 'Pending')}
        </span>
      );
  }
}
