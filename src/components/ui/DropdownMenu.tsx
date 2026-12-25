import React, { useEffect, useId, useRef, useState } from 'react';
import { cn } from './cn';

export interface DropdownMenuItem {
  id: string;
  label: React.ReactNode;
  icon?: React.ReactNode;
  onSelect: () => void;
  destructive?: boolean;
  disabled?: boolean;
}

export interface DropdownMenuProps {
  trigger: React.ReactElement<{
    onClick?: React.MouseEventHandler;
    onKeyDown?: React.KeyboardEventHandler;
    'aria-haspopup'?: 'menu';
    'aria-expanded'?: boolean;
    'aria-controls'?: string;
    ref?: React.Ref<HTMLButtonElement>;
  }>;
  header?: React.ReactNode;
  items: DropdownMenuItem[];
  align?: 'left' | 'right';
  label?: string;
  className?: string;
}

export function DropdownMenu({
  trigger,
  header,
  items,
  align = 'right',
  label = 'Menu options',
  className,
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  };

  useEffect(() => {
    if (!open) return;

    const firstEnabled = items.findIndex((item) => !item.disabled);
    if (firstEnabled >= 0) {
      requestAnimationFrame(() => itemRefs.current[firstEnabled]?.focus());
    }

    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        closeMenu(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(true);
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, items]);

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const enabledIndexes = items
      .map((item, idx) => (item.disabled ? -1 : idx))
      .filter((idx) => idx >= 0);
    if (!enabledIndexes.length) return;

    const activeIdx = itemRefs.current.findIndex((el) => el === document.activeElement);
    const currentPos = enabledIndexes.indexOf(activeIdx);

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = enabledIndexes[(currentPos + 1) % enabledIndexes.length];
      itemRefs.current[next]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prev =
        enabledIndexes[(currentPos - 1 + enabledIndexes.length) % enabledIndexes.length];
      itemRefs.current[prev]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      itemRefs.current[enabledIndexes[0]]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      itemRefs.current[enabledIndexes[enabledIndexes.length - 1]]?.focus();
    } else if (event.key === 'Tab') {
      closeMenu(false);
    }
  };

  return (
    <div ref={containerRef} className={cn('relative inline-flex', className)}>
      {React.cloneElement(trigger, {
        ref: triggerRef,
        'aria-haspopup': 'menu',
        'aria-expanded': open,
        'aria-controls': open ? menuId : undefined,
        onClick: (e: React.MouseEvent) => {
          trigger.props.onClick?.(e);
          if (!e.defaultPrevented) setOpen((prev) => !prev);
        },
        onKeyDown: (e: React.KeyboardEvent) => {
          trigger.props.onKeyDown?.(e);
          if (!e.defaultPrevented && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            setOpen(true);
          }
        },
      })}

      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={handleMenuKeyDown}
          className={cn(
            'absolute top-full mt-2 min-w-52 z-[var(--z-dropdown)] rounded-[var(--radius-lg)]',
            'border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-1.5 shadow-[var(--shadow-md)]',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {header ? (
            <div className="px-3 py-2 mb-1 border-b border-[var(--border-subtle)]">
              {header}
            </div>
          ) : null}
          {items.map((item, idx) => (
            <button
              key={item.id}
              ref={(el) => {
                itemRefs.current[idx] = el;
              }}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                if (item.disabled) return;
                closeMenu(true);
                item.onSelect();
              }}
              className={cn(
                'w-full flex items-center gap-2.5 min-h-9 px-3 rounded-[var(--radius-md)] text-sm text-left cursor-pointer',
                'transition-colors duration-[var(--duration-fast)]',
                'disabled:opacity-50 disabled:cursor-not-allowed',
                item.destructive
                  ? 'text-[var(--status-down)] hover:bg-[var(--status-down-bg)]'
                  : 'text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
              )}
            >
              {item.icon ? (
                <span className="shrink-0 w-4 h-4 flex items-center justify-center" aria-hidden="true">
                  {item.icon}
                </span>
              ) : null}
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
