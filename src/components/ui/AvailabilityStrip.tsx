import React, { useMemo, useState } from 'react';
import type { AvailabilityBucket } from '../../types';
import { cn } from './cn';

export interface AvailabilityStripProps {
  buckets: AvailabilityBucket[];
  heightClass?: string;
  className?: string;
  label?: string;
  /** Show inline hover readout + bucket breakdown summary below the strip */
  showInspector?: boolean;
  /** Show compact color-key legend with explicit text labels */
  showLegend?: boolean;
}

export function AvailabilityStrip({
  buckets,
  heightClass = 'h-7',
  className,
  label = 'Service availability timeline',
  showInspector = true,
  showLegend = false,
}: AvailabilityStripProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const { items, computedLabel, breakdownSummary } = useMemo(() => {
    let up = 0;
    let degraded = 0;
    let down = 0;
    let noData = 0;
    const formatter = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

    const mapped = buckets.map((bucket, idx) => {
      if (bucket.status === 'up') up += 1;
      else if (bucket.status === 'degraded') degraded += 1;
      else if (bucket.status === 'down') down += 1;
      else noData += 1;

      const bg =
        bucket.status === 'up'
          ? 'bg-[var(--status-up-solid)]'
          : bucket.status === 'degraded'
            ? 'bg-[var(--status-degraded-solid)]'
            : bucket.status === 'down'
              ? 'bg-[var(--status-down-solid)]'
              : 'bg-[var(--status-muted-solid)]';

      const statusText =
        bucket.status === 'up'
          ? 'Operational'
          : bucket.status === 'degraded'
            ? 'Degraded'
            : bucket.status === 'down'
              ? 'Down'
              : 'No data';

      const timeStr = formatter.format(bucket.startMs);
      const detail =
        bucket.status === 'no_data'
          ? `${timeStr} · Unrecorded interval (excluded from uptime math)`
          : `${timeStr} · ${statusText} · ${bucket.uptimePct}% (${bucket.successfulChecks}/${bucket.totalChecks} passed${bucket.avgLatencyMs !== null ? `, ${bucket.avgLatencyMs} ms avg` : ''})`;

      return {
        key: `${bucket.startMs}-${idx}`,
        bg,
        status: bucket.status,
        detail,
      };
    });

    const parts: string[] = [];
    if (up > 0) parts.push(`${up} operational`);
    if (degraded > 0) parts.push(`${degraded} degraded`);
    if (down > 0) parts.push(`${down} down`);
    if (noData > 0) parts.push(`${noData} unrecorded`);

    const summary = `${label}: ${up} operational, ${degraded} degraded, ${down} down, ${noData} with no data out of ${buckets.length} intervals.`;
    return {
      items: mapped,
      computedLabel: summary,
      breakdownSummary: parts.join(' · '),
    };
  }, [buckets, label]);

  const activeItem = hoveredIdx !== null ? items[hoveredIdx] : null;

  return (
    <div className={cn('space-y-2', className)}>
      <div
        className="flex items-end gap-[2px] w-full rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1"
        role="img"
        aria-label={computedLabel}
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {items.map((item, idx) => (
          <div
            key={item.key}
            title={item.detail}
            aria-hidden="true"
            onMouseEnter={() => setHoveredIdx(idx)}
            className={cn(
              'flex-1 rounded-[2px] transition-[transform,opacity,filter] duration-[var(--duration-fast)] ease-[var(--ease-standard)] origin-bottom cursor-crosshair',
              hoveredIdx === idx
                ? 'scale-y-[1.12] brightness-110 ring-1 ring-[var(--text-primary)]/35'
                : hoveredIdx !== null
                  ? 'opacity-65'
                  : 'hover:opacity-90',
              heightClass,
              item.bg
            )}
          />
        ))}
      </div>

      {(showInspector || showLegend) ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[11px] text-[var(--text-muted)]">
          {showInspector ? (
            <p className="font-mono tabular-nums leading-snug">
              {activeItem ? (
                <span className="text-[var(--text-primary)] font-medium">{activeItem.detail}</span>
              ) : (
                breakdownSummary
              )}
            </p>
          ) : (
            <span />
          )}

          {showLegend ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 shrink-0" aria-hidden="true">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--status-up-solid)]" />
                <span>Operational</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--status-degraded-solid)]" />
                <span>Degraded</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--status-down-solid)]" />
                <span>Down</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--status-muted-solid)]" />
                <span>No data</span>
              </span>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
