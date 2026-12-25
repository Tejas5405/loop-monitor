import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from './cn';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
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
  info: 'border-l-[var(--brand-primary)]',
  success: 'border-l-[var(--status-up-solid)]',
  warning: 'border-l-[var(--status-degraded-solid)]',
  error: 'border-l-[var(--status-down-solid)]',
};

function ToastRow({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  useEffect(() => {
    if (item.durationMs <= 0) return;
    const timer = window.setTimeout(() => onDismiss(item.id), item.durationMs);
    return () => window.clearTimeout(timer);
  }, [item.id, item.durationMs, onDismiss]);

  return (
    <div
      role={item.variant === 'error' ? 'alert' : 'status'}
      aria-live={item.variant === 'error' ? 'assertive' : 'polite'}
      className={cn(
        'pointer-events-auto w-full max-w-sm rounded-[var(--radius-lg)] border border-[var(--border-subtle)] border-l-[3px]',
        'bg-[var(--surface-elevated)] shadow-[var(--shadow-md)] p-3.5 flex items-start gap-3',
        borderMap[item.variant]
      )}
    >
      {iconMap[item.variant]}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[var(--text-primary)] leading-5">{item.title}</p>
        {item.description ? (
          <p className="mt-0.5 text-xs text-[var(--text-muted)] leading-4">{item.description}</p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="Dismiss notification"
        className="h-7 w-7 shrink-0 inline-flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
      >
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seqRef = useRef(0);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clear = useCallback(() => {
    setItems([]);
  }, []);

  const toast = useCallback((options: ToastOptions): string => {
    seqRef.current += 1;
    const id = `loop-toast-${seqRef.current}`;
    const next: ToastItem = {
      id,
      title: options.title,
      description: options.description,
      variant: options.variant ?? 'info',
      durationMs: options.durationMs ?? (options.variant === 'error' ? 7000 : 4500),
    };
    setItems((prev) => [...prev.slice(-4), next]);
    return id;
  }, []);

  return (
    <ToastContext.Provider value={{ toast, dismiss, clear }}>
      {children}
      <div
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-4 right-4 z-[var(--z-toast)] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm"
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
