import type { CSSProperties } from 'react';

/**
 * Shared Recharts theme derived strictly from CSS custom properties so every chart
 * switches cleanly between light and dark themes without duplicating hex literals.
 */
export const CHART_THEME = {
  grid: 'var(--chart-grid)',
  tick: 'var(--chart-tick)',
  primary: 'var(--chart-primary)',
  secondary: 'var(--chart-secondary)',
  barMuted: 'var(--chart-bar-muted)',
  areaStart: 'var(--chart-area-start)',
  areaEnd: 'var(--chart-area-end)',
  statusUp: 'var(--chart-status-up)',
  statusDegraded: 'var(--chart-status-degraded)',
  statusDown: 'var(--chart-status-down)',
  tooltipStyle: {
    backgroundColor: 'var(--chart-tooltip-bg)',
    border: '1px solid var(--chart-tooltip-border)',
    borderRadius: '8px',
    color: 'var(--chart-tooltip-text)',
    fontSize: '12px',
    boxShadow: 'var(--shadow-sm)',
  } satisfies CSSProperties,
  tooltipLabelStyle: {
    color: 'var(--text-muted)',
    fontSize: '11px',
    marginBottom: '4px',
  } satisfies CSSProperties,
  tooltipItemStyle: {
    color: 'var(--chart-tooltip-text)',
    fontWeight: 500,
    padding: 0,
  } satisfies CSSProperties,
} as const;
