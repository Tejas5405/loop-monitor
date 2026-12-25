import React, { useId, useState } from 'react';
import { cn } from './cn';

export interface TooltipProps {
  content: string;
  children: React.ReactNode;
  side?: 'top' | 'bottom';
  className?: string;
}

/**
 * Lightweight WAI-ARIA Tooltip: opens on hover or keyboard focus, dismisses on Escape/blur.
 */
export function Tooltip({ content, children, side = 'top', className }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();

  if (!content) {
    return <>{children}</>;
  }

  return (
    <span
      className={cn('relative inline-flex items-center', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setOpen(false);
        }
      }}
    >
      <span
        tabIndex={0}
        aria-describedby={open ? tooltipId : undefined}
        className="inline-flex items-center rounded-[var(--radius-sm)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
      >
        {children}
      </span>
      {open ? (
        <span
          id={tooltipId}
          role="tooltip"
          className={cn(
            'loop-fade-in pointer-events-none absolute left-1/2 -translate-x-1/2 z-[var(--z-dropdown)]',
            'w-max max-w-[260px] rounded-[var(--radius-md)] border border-[var(--border-default)]',
            'bg-[var(--surface-inverse)] text-[var(--text-inverse)] px-2.5 py-1.5 text-[11px] leading-4 font-normal shadow-[var(--shadow-md)] whitespace-normal text-left',
            side === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          )}
        >
          {content}
        </span>
      ) : null}
    </span>
  );
}
