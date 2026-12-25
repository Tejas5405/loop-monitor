import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, HelpCircle, PauseCircle, XCircle } from 'lucide-react';
import type { ServiceStatus } from '../../types';
import { cn } from './cn';
import { Tooltip } from './Tooltip';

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
  /** Optional accessible tooltip explaining the current status in plain English. */
  tooltip?: string;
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
  tooltip,
  className,
}: StatusLabelProps) {
  let content: React.ReactNode;

  if (!enabled || status === 'paused') {
    content = (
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
  } else {
    switch (status) {
      case 'up':
      case 'operational':
      case 'resolved':
      case 'success':
        content = (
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
        break;
      case 'degraded':
      case 'acknowledged':
      case 'rolled_back':
        content = (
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
        break;
      case 'down':
      case 'active':
      case 'failed':
        content = (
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
        break;
      case 'unknown':
        content = (
          <span
            className={cn(
              'inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-muted)] whitespace-nowrap',
              className
            )}
          >
            <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {label ?? 'Unknown'}
          </span>
        );
        break;
      default:
        content = (
          <span
            className={cn(
              'inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-muted)] whitespace-nowrap',
              className
            )}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {label ?? (status === 'in_progress' ? 'In progress' : 'Pending')}
          </span>
        );
        break;
    }
  }

  return tooltip ? <Tooltip content={tooltip}>{content}</Tooltip> : content;
}
