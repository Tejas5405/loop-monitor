import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X } from 'lucide-react';
import { Button } from './Button';
import { cn } from './cn';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg';
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** Prevents backdrop/Escape closing while a critical operation is in flight. */
  closeDisabled?: boolean;
  /** ARIA role override; defaults to 'dialog', use 'alertdialog' for confirmations. */
  role?: 'dialog' | 'alertdialog';
  /** Optional explicit element to focus when the dialog opens. */
  initialFocusRef?: React.RefObject<HTMLElement | null>;
}

const sizeClasses: Record<NonNullable<DialogProps['size']>, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Dialog({
  open,
  onClose,
  title,
  description,
  size = 'md',
  footer,
  children,
  className,
  closeDisabled = false,
  role = 'dialog',
  initialFocusRef,
}: DialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const closeDisabledRef = useRef(closeDisabled);
  const roleRef = useRef(role);
  const initialFocusRefRef = useRef(initialFocusRef);

  onCloseRef.current = onClose;
  closeDisabledRef.current = closeDisabled;
  roleRef.current = role;
  initialFocusRefRef.current = initialFocusRef;

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const raf = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const isVisibleFocusable = (el: HTMLElement | null): el is HTMLElement =>
        Boolean(el && !el.hasAttribute('disabled') && el.offsetParent !== null);

      const explicitTarget = initialFocusRefRef.current?.current ?? null;
      if (isVisibleFocusable(explicitTarget)) {
        explicitTarget.focus();
        return;
      }

      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter((el) => el.offsetParent !== null);
      const nonCloseFocusables = focusables.filter(
        (el) => el.getAttribute('data-dialog-close') !== 'true'
      );

      if (roleRef.current === 'alertdialog') {
        const safeTarget =
          nonCloseFocusables.find((el) => el.getAttribute('data-dialog-cancel') === 'true') ??
          nonCloseFocusables[0];
        if (safeTarget) {
          safeTarget.focus();
          return;
        }
        panel.focus();
        return;
      }

      const bodyFocusables = bodyRef.current
        ? Array.from(bodyRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
            (el) => el.offsetParent !== null
          )
        : [];
      const target = bodyFocusables[0] ?? nonCloseFocusables[0] ?? focusables[0];
      if (target) {
        target.focus();
      } else {
        panel.focus();
      }
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!closeDisabledRef.current) {
          onCloseRef.current();
        }
        return;
      }

      if (event.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) {
          event.preventDefault();
          panelRef.current.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (event.shiftKey && (active === first || !panelRef.current.contains(active))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (active === last || !panelRef.current.contains(active))) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
      const target = previousFocusRef.current;
      if (target && typeof target.focus === 'function' && document.contains(target)) {
        target.focus();
      }
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[var(--z-dialog)] flex items-center justify-center p-4"
      role="presentation"
    >
      <div
        className="loop-fade-in absolute inset-0 bg-[var(--surface-overlay)] backdrop-blur-[2px]"
        aria-hidden="true"
        onClick={() => {
          if (!closeDisabled) onClose();
        }}
      />
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          'loop-scale-in relative w-full rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] shadow-[var(--shadow-lg)]',
          'flex flex-col max-h-[calc(100vh-2rem)] overflow-hidden',
          sizeClasses[size],
          className
        )}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4.5 border-b border-[var(--border-subtle)]">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-base font-semibold leading-6 text-[var(--text-primary)]"
            >
              {title}
            </h2>
            {description ? (
              <p
                id={descriptionId}
                className="mt-1 text-sm text-[var(--text-muted)]"
              >
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            data-dialog-close="true"
            disabled={closeDisabled}
            onClick={onClose}
            aria-label="Close dialog"
            className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-[var(--radius-md)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div ref={bodyRef} className="px-6 py-5 overflow-y-auto text-sm text-[var(--text-secondary)]">
          {children}
        </div>

        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2.5 px-6 py-4 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)]/55">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'destructive' | 'warning' | 'primary';
  loading?: boolean;
  error?: string | null;
  children?: React.ReactNode;
}

/**
 * Reusable accessible confirmation dialog for destructive or sensitive actions.
 * Prevents closing or duplicate submissions while loading.
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'destructive',
  loading = false,
  error = null,
  children,
}: ConfirmDialogProps) {
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const buttonVariant = variant === 'destructive' ? 'destructive' : 'primary';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      role="alertdialog"
      closeDisabled={loading}
      initialFocusRef={cancelBtnRef}
      footer={
        <>
          <Button
            ref={cancelBtnRef}
            data-dialog-cancel="true"
            variant="outline"
            disabled={loading}
            onClick={onClose}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={buttonVariant}
            loading={loading}
            disabled={loading}
            onClick={onConfirm}
            className={
              variant === 'warning'
                ? 'bg-[var(--btn-warning-bg)] text-[var(--btn-warning-fg)] hover:bg-[var(--btn-warning-hover)]'
                : undefined
            }
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {children}
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--status-down-border)] bg-[var(--status-down-bg)] px-3 py-2 text-xs text-[var(--status-down)]"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
