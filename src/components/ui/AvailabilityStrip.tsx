import React from 'react';
import type { AvailabilityBucket } from '../../types';
import { cn } from './cn';

export interface AvailabilityStripProps {
  buckets: AvailabilityBucket[];
  heightClass?: string;
  className?: string;
  label?: string;
}

export function AvailabilityStrip({
  buckets,
  heightClass = 'h-7',
  className,
  label = 'Service availability timeline',
}: AvailabilityStripProps) {
  return (
    <div
      className={cn('flex items-end gap-[3px] w-full', className)}
      role="img"
      aria-label={label}
    >
      {buckets.map((bucket, idx) => {
        const bg =
          bucket.status === 'up'
            ? 'bg-[var(--status-up-solid)]'
            : bucket.status === 'degraded'
              ? 'bg-[var(--status-degraded-solid)]'
              : bucket.status === 'down'
                ? 'bg-[var(--status-down-solid)]'
                : 'bg-[var(--status-muted-solid)]';

        const tooltip =
          bucket.status === 'no_data'
            ? `${new Date(bucket.startMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}: No data recorded`
            : `${new Date(bucket.startMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}: ${bucket.uptimePct}% (${bucket.successfulChecks}/${bucket.totalChecks} checks${bucket.avgLatencyMs !== null ? `, ${bucket.avgLatencyMs}ms avg` : ''})`;

        return (
          <div
            key={`${bucket.startMs}-${idx}`}
            title={tooltip}
            className={cn(
              'flex-1 rounded-[2px] transition-opacity duration-[var(--duration-fast)] hover:opacity-80',
              heightClass,
              bg
            )}
          />
        );
      })}
    </div>
  );
}
