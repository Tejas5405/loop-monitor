import React, { createContext, useContext, useId, useMemo, useRef, useState } from 'react';
import { cn } from './cn';

interface TabsContextValue {
  activeValue: string;
  setActiveValue: (value: string) => void;
  baseId: string;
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
  className?: string;
  children: React.ReactNode;
}

export function Tabs({
  value,
  defaultValue = '',
  onValueChange,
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
    [activeValue, baseId, onValueChange, value]
  );

  return (
    <TabsContext.Provider value={ctx}>
      <div className={cn('w-full', className)}>{children}</div>
    </TabsContext.Provider>
  );
}

export interface TabsListProps extends React.HTMLAttributes<HTMLDivElement> {
  label?: string;
}

export function TabsList({ label, className, children, ...props }: TabsListProps) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        'inline-flex max-w-full overflow-x-auto items-center gap-1 border-b border-[var(--border-subtle)]',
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
  const { activeValue, setActiveValue, baseId, registerTrigger, getTriggerOrder, focusTrigger } =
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
        'relative inline-flex items-center justify-center gap-2 min-h-10 px-3.5 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer',
        'border-b-2 -mb-px transition-colors duration-[var(--duration-fast)] ease-[var(--ease-standard)]',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        isActive
          ? 'border-[var(--brand-primary)] text-[var(--text-primary)]'
          : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]',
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
      className={cn('mt-4 focus:outline-none', className)}
      {...props}
    >
      {children}
    </div>
  );
}
