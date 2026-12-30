import React from 'react';
import { Check } from 'lucide-react';
import { cn } from './cn';

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: React.ReactNode;
  description?: string;
  error?: string;
  containerClassName?: string;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  {
    id,
    label,
    description,
    error,
    disabled,
    className,
    containerClassName,
    ...props
  },
  ref
) {
  const generatedId = React.useId();
  const inputId = id ?? generatedId;
  const descriptionId = description ? `${inputId}-desc` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [errorId, descriptionId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('flex flex-col', containerClassName)}>
      <label
        htmlFor={inputId}
        className={cn(
          'inline-flex items-start gap-2.5 min-h-10 py-1.5 select-none',
          disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
        )}
      >
        <span className="relative flex h-5 w-5 shrink-0 items-center justify-center mt-0.5">
          <input
            ref={ref}
            id={inputId}
            type="checkbox"
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={cn(
              'peer h-4 w-4 appearance-none rounded-[4px] border bg-[var(--surface-elevated)]',
              'transition-colors duration-[var(--duration-fast)] ease-[var(--ease-standard)]',
              'checked:bg-[var(--brand-solid)] checked:border-[var(--brand-solid)]',
              'disabled:cursor-not-allowed cursor-pointer',
              error
                ? 'border-[var(--status-down)]'
                : 'border-[var(--border-strong)] hover:border-[var(--brand-primary)]',
              className
            )}
            {...props}
          />
          <Check
            className="pointer-events-none absolute w-3 h-3 text-[var(--brand-solid-fg)] opacity-0 peer-checked:opacity-100 stroke-[3]"
            aria-hidden="true"
          />
        </span>
        {(label || description) ? (
          <span className="flex flex-col">
            {label ? (
              <span className="text-sm font-medium text-[var(--text-primary)] leading-5">
                {label}
              </span>
            ) : null}
            {description ? (
              <span id={descriptionId} className="text-xs text-[var(--text-muted)] mt-0.5">
                {description}
              </span>
            ) : null}
          </span>
        ) : null}
      </label>
      {error ? (
        <p id={errorId} role="alert" className="mt-0.5 text-xs font-medium text-[var(--status-down)]">
          {error}
        </p>
      ) : null}
    </div>
  );
});
