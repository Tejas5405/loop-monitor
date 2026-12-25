import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { buildToastDedupeKey, shouldSuppressToast } from '../../utils/ux';
import { cn } from './cn';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
  /** Optional explicit deduplication key to prevent duplicate concurrent toasts. */
  dedupeKey?: string;
}

interface ToastItem extends Required<Pick<ToastOptions, 'title' | 'variant'>> {
  id: string;
  description?: string;
  durationMs: number;
}

interface ToastContextValue {
  toast: (options: ToastOptions) => string;
  dismiss: (id: string) => void;
  clear: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const iconMap: Record<ToastVariant, React.ReactNode> = {
  info: <Info className="w-4 h-4 text-[var(--brand-primary)] shrink-0 mt-0.5" aria-hidden="true" />,
  success: <CheckCircle2 className="w-4 h-4 text-[var(--status-up)] shrink-0 mt-0.5" aria-hidden="true" />,
  warning: <AlertTriangle className="w-4 h-4 text-[var(--status-degraded)] shrink-0 mt-0.5" aria-hidden="true" />,
  error: <XCircle className="w-4 h-4 text-[var(--status-down)] shrink-0 mt-0.5" aria-hidden="true" />,
};

const borderMap: Record<ToastVariant, string> = {
  info: 'border-[var(--border-default)]',
  success: 'border-[var(--status-up-border)]',
  warning: 'border-[var(--status-degraded-border)]',
  error: 'border-[var(--status-down-border)]',
};

const defaultDurations: Record<ToastVariant, number> = {
  info: 4500,
  success: 4500,
  warning: 6000,
  error: 8000,
};

function ToastRow({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (item.durationMs <= 0 || paused) return;
    const timer = window.setTimeout(() => onDismiss(item.id), item.durationMs);
    return () => window.clearTimeout(timer);
  }, [item.id, item.durationMs, paused, onDismiss]);

  const isUrgent = item.variant === 'error';

  return (
    <div
      role={isUrgent ? 'alert' : 'status'}
      aria-live={isUrgent ? 'assertive' : 'polite'}
      aria-atomic="true"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onDismiss(item.id);
        }
      }}
      className={cn(
        'pointer-events-auto loop-toast-in w-full rounded-[var(--radius-lg)] border',
        'bg-[var(--surface-elevated)] shadow-[var(--shadow-md)] p-3.5 flex items-start gap-3',
        borderMap[item.variant]
      )}
    >
      {iconMap[item.variant]}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[var(--text-primary)] leading-5 break-words">
          {item.title}
        </p>
        {item.description ? (
          <p className="mt-0.5 text-xs text-[var(--text-muted)] leading-4 break-words">
            {item.description}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label={`Dismiss ${item.title}`}
        className="h-8 w-8 -mt-1 -mr-1 shrink-0 inline-flex items-center justify-center rounded-[var(--radius-md)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seqRef = useRef(0);
  const recentKeysRef = useRef<Map<string, number>>(new Map());

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clear = useCallback(() => {
    setItems([]);
  }, []);

  const toast = useCallback((options: ToastOptions): string => {
    const variant = options.variant ?? 'info';
    const key = options.dedupeKey ?? buildToastDedupeKey(variant, options.title, options.description);
    const cooldown = variant === 'error' ? 3500 : 1800;

    if (shouldSuppressToast(recentKeysRef.current, key, Date.now(), cooldown)) {
      return '';
    }

    seqRef.current += 1;
    const id = `loop-toast-${seqRef.current}`;
    const next: ToastItem = {
      id,
      title: options.title,
      description: options.description,
      variant,
      durationMs: options.durationMs ?? defaultDurations[variant],
    };
    setItems((prev) => [...prev.slice(-3), next]);
    return id;
  }, []);

  return (
    <ToastContext.Provider value={{ toast, dismiss, clear }}>
      {children}
      <div
        role="region"
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-3 left-3 right-3 sm:bottom-4 sm:left-auto sm:right-4 z-[var(--z-toast)] flex flex-col gap-2 sm:w-full sm:max-w-sm"
      >
        {items.map((item) => (
          <ToastRow key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a <ToastProvider>');
  }
  return ctx;
}
