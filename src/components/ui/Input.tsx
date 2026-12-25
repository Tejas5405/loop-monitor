import React from 'react';
import { cn } from './cn';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  leadingIcon?: React.ReactNode;
  trailingElement?: React.ReactNode;
  containerClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    id,
    label,
    helperText,
    error,
    leadingIcon,
    trailingElement,
    containerClassName,
    className,
    disabled,
    required,
    ...props
  },
  ref
) {
  const generatedId = React.useId();
  const inputId = id ?? generatedId;
  const helperId = helperText ? `${inputId}-helper` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [errorId, helperId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('w-full', containerClassName)}>
      {label ? (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
        >
          {label}
          {required ? (
            <span className="text-[var(--status-down)] ml-0.5" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
      ) : null}
      <div className="relative flex items-center">
        {leadingIcon ? (
          <span
            className="pointer-events-none absolute left-3 text-[var(--text-muted)] flex items-center"
            aria-hidden="true"
          >
            {leadingIcon}
          </span>
        ) : null}
        <input
          ref={ref}
          id={inputId}
          disabled={disabled}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'w-full min-h-11 rounded-[var(--radius-md)] border bg-[var(--surface-input)] text-sm text-[var(--text-primary)]',
            'placeholder:text-[var(--text-muted)]',
            'transition-colors duration-[var(--duration-fast)] ease-[var(--ease-standard)]',
            'focus:bg-[var(--surface-elevated)]',
            'disabled:opacity-60 disabled:bg-[var(--surface-subtle)] disabled:cursor-not-allowed',
            error
              ? 'border-[var(--status-down)] focus:border-[var(--status-down)]'
              : 'border-[var(--border-default)] hover:border-[var(--border-strong)] focus:border-[var(--brand-primary)]',
            leadingIcon ? 'pl-9' : 'pl-3.5',
            trailingElement ? 'pr-10' : 'pr-3.5',
            className
          )}
          {...props}
        />
        {trailingElement ? (
          <div className="absolute right-2 flex items-center">{trailingElement}</div>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="mt-1.5 text-xs font-medium text-[var(--status-down)]">
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className="mt-1.5 text-xs text-[var(--text-muted)]">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});
