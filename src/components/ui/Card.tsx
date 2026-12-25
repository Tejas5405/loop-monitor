import React from 'react';
import { cn } from './cn';

export type CardVariant = 'default' | 'elevated' | 'interactive';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
}

const variantClasses: Record<CardVariant, string> = {
  default:
    'bg-[var(--surface-elevated)] border border-[var(--border-subtle)] transition-[border-color,box-shadow] duration-[var(--duration-base)] ease-[var(--ease-standard)]',
  elevated:
    'bg-[var(--surface-elevated)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)] transition-[border-color,box-shadow] duration-[var(--duration-base)] ease-[var(--ease-standard)]',
  interactive:
    'bg-[var(--surface-elevated)] border border-[var(--border-subtle)] shadow-[var(--shadow-xs)] transition-[transform,border-color,box-shadow] duration-[var(--duration-base)] ease-[var(--ease-standard)] hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-md)]',
};

export function Card({ variant = 'default', className, ...props }: CardProps) {
  return (
    <div
      className={cn('rounded-[var(--radius-lg)] text-[var(--text-primary)]', variantClasses[variant], className)}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex flex-col gap-1 px-5 py-4 border-b border-[var(--border-subtle)]', className)}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn('text-base font-semibold leading-6 text-[var(--text-primary)]', className)}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn('text-sm text-[var(--text-muted)]', className)}
      {...props}
    />
  );
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5', className)} {...props} />;
}

export function CardFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)]/50 rounded-b-[var(--radius-lg)]',
        className
      )}
      {...props}
    />
  );
}
