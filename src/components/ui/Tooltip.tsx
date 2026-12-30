import React, { useId, useState } from 'react';
import { cn } from './cn';

export interface TooltipProps {
  content: string;
  children: React.ReactNode;
  side?: 'top' | 'bottom';
  className?: string;
}

const INTERACTIVE_TAGS = new Set(['button', 'a', 'input', 'select', 'textarea', 'summary']);

type InteractiveChildProps = {
  href?: string;
  tabIndex?: number;
  'aria-describedby'?: string;
  onFocus?: React.FocusEventHandler;
  onBlur?: React.FocusEventHandler;
  onKeyDown?: React.KeyboardEventHandler;
};

function isFocusableElement(node: React.ReactNode): node is React.ReactElement<InteractiveChildProps> {
  if (!React.isValidElement<InteractiveChildProps>(node)) return false;
  if (typeof node.props.tabIndex === 'number' && node.props.tabIndex >= 0) return true;
  if (typeof node.type === 'string') {
    if (node.type === 'a') return Boolean(node.props.href);
    return INTERACTIVE_TAGS.has(node.type);
  }
  return false;
}

/**
 * Lightweight WAI-ARIA Tooltip: opens on hover or keyboard focus, dismisses on Escape/blur.
 * Avoids adding a redundant tabIndex wrapper when wrapping an already-focusable child.
 */
export function Tooltip({ content, children, side = 'top', className }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();

  if (!content) {
    return <>{children}</>;
  }

  const childIsFocusable = isFocusableElement(children);

  const renderTrigger = () => {
    if (childIsFocusable) {
      const existingDescribedBy = children.props['aria-describedby'];
      const mergedDescribedBy = open
        ? [existingDescribedBy, tooltipId].filter(Boolean).join(' ')
        : existingDescribedBy;

      return React.cloneElement(children, {
        'aria-describedby': mergedDescribedBy,
        onFocus: (e: React.FocusEvent) => {
          children.props.onFocus?.(e);
          setOpen(true);
        },
        onBlur: (e: React.FocusEvent) => {
          children.props.onBlur?.(e);
          setOpen(false);
        },
        onKeyDown: (e: React.KeyboardEvent) => {
          children.props.onKeyDown?.(e);
          if (e.key === 'Escape') {
            setOpen(false);
          }
        },
      });
    }

    return (
      <span
        tabIndex={0}
        aria-describedby={open ? tooltipId : undefined}
        className="inline-flex items-center rounded-[var(--radius-sm)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
      >
        {children}
      </span>
    );
  };

  return (
    <span
      className={cn('relative inline-flex items-center', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={!childIsFocusable ? () => setOpen(true) : undefined}
      onBlur={!childIsFocusable ? () => setOpen(false) : undefined}
      onKeyDown={
        !childIsFocusable
          ? (e) => {
              if (e.key === 'Escape') {
                setOpen(false);
              }
            }
          : undefined
      }
    >
      {renderTrigger()}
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
