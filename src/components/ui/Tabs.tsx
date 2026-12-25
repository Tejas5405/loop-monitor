import React, { createContext, useContext, useId, useMemo, useRef, useState } from 'react';
import { cn } from './cn';

export type TabsVariant = 'underline' | 'pill';

interface TabsContextValue {
  activeValue: string;
  setActiveValue: (value: string) => void;
  baseId: string;
  variant: TabsVariant;
  registerTrigger: (value: string, el: HTMLButtonElement | null) => void;
  getTriggerOrder: () => string[];
  focusTrigger: (value: string) => void;
}

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabsContext() {
  const ctx = useContext(TabsContext);
  if (!ctx) throw new Error('Tabs subcomponents must be used within <Tabs>');
  return ctx;
}

export interface TabsProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  variant?: TabsVariant;
  fullWidth?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function Tabs({
  value,
  defaultValue = '',
  onValueChange,
  variant = 'underline',
  fullWidth = true,
  className,
  children,
}: TabsProps) {
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const baseId = useId();
  const triggersRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const activeValue = value !== undefined ? value : uncontrolledValue;

  const ctx = useMemo<TabsContextValue>(
    () => ({
      activeValue,
      setActiveValue: (next) => {
        if (value === undefined) setUncontrolledValue(next);
        onValueChange?.(next);
      },
      baseId,
      variant,
      registerTrigger: (tabValue, el) => {
        if (el) {
          triggersRef.current.set(tabValue, el);
        } else {
          triggersRef.current.delete(tabValue);
        }
      },
      getTriggerOrder: () =>
        Array.from(triggersRef.current.entries())
          .filter(([, el]) => !el.disabled)
          .map(([key]) => key),
      focusTrigger: (tabValue) => {
        triggersRef.current.get(tabValue)?.focus();
      },
    }),
    [activeValue, baseId, onValueChange, value, variant]
  );

  return (
    <TabsContext.Provider value={ctx}>
      <div className={cn(fullWidth ? 'w-full' : 'w-fit max-w-full', className)}>{children}</div>
    </TabsContext.Provider>
  );
}

export interface TabsListProps extends React.HTMLAttributes<HTMLDivElement> {
  label?: string;
}

export function TabsList({ label, className, children, ...props }: TabsListProps) {
  const { variant } = useTabsContext();
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        variant === 'pill'
          ? 'inline-flex max-w-full overflow-x-auto items-center gap-1 rounded-[var(--radius-md)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] p-1'
          : 'inline-flex max-w-full overflow-x-auto items-center gap-1 border-b border-[var(--border-subtle)]',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export interface TabsTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  value: string;
}

export function TabsTrigger({
  value,
  disabled,
  className,
  children,
  onKeyDown,
  onClick,
  ...props
}: TabsTriggerProps) {
  const { activeValue, setActiveValue, baseId, variant, registerTrigger, getTriggerOrder, focusTrigger } =
    useTabsContext();
  const isActive = activeValue === value;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;
    const order = getTriggerOrder();
    const idx = order.indexOf(value);
    if (idx === -1) return;

    let nextValue: string | undefined;
    if (event.key === 'ArrowRight') nextValue = order[(idx + 1) % order.length];
    else if (event.key === 'ArrowLeft') nextValue = order[(idx - 1 + order.length) % order.length];
    else if (event.key === 'Home') nextValue = order[0];
    else if (event.key === 'End') nextValue = order[order.length - 1];

    if (nextValue) {
      event.preventDefault();
      setActiveValue(nextValue);
      focusTrigger(nextValue);
    }
  };

  return (
    <button
      ref={(el) => registerTrigger(value, el)}
      type="button"
      role="tab"
      id={`${baseId}-tab-${value}`}
      aria-selected={isActive}
      aria-controls={`${baseId}-panel-${value}`}
      tabIndex={isActive ? 0 : -1}
      disabled={disabled}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) setActiveValue(value);
      }}
      onKeyDown={handleKeyDown}
      className={cn(
        'relative inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer',
        'transition-all duration-[var(--duration-fast)] ease-[var(--ease-standard)]',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        variant === 'pill'
          ? cn(
              'min-h-8.5 px-3.5 rounded-[var(--radius-sm)]',
              isActive
                ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] font-semibold shadow-[var(--shadow-xs)] border border-[var(--border-subtle)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border border-transparent'
            )
          : cn(
              'min-h-10 px-3.5 border-b-2 -mb-px',
              isActive
                ? 'border-[var(--accent-signal)] text-[var(--text-primary)] font-semibold'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
            ),
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export interface TabsContentProps extends React.HTMLAttributes<HTMLDivElement> {
  value: string;
}

export function TabsContent({ value, className, children, ...props }: TabsContentProps) {
  const { activeValue, baseId } = useTabsContext();
  if (activeValue !== value) return null;

  return (
    <div
      role="tabpanel"
      id={`${baseId}-panel-${value}`}
      aria-labelledby={`${baseId}-tab-${value}`}
      tabIndex={0}
      className={cn(
        'mt-4 loop-scale-in rounded-[var(--radius-sm)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
