import React from 'react';
import { ArrowRight, CheckCircle2, Circle, X } from 'lucide-react';
import type { OnboardingStep } from '../utils/ux';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, cn } from './ui';

interface OnboardingChecklistProps {
  steps: OnboardingStep[];
  onNavigate: (path: string) => void;
  onDismiss: () => void;
}

/**
 * Guided workspace onboarding checklist driven strictly by persisted backend state.
 * Steps never complete on click alone.
 */
export function OnboardingChecklist({
  steps,
  onNavigate,
  onDismiss,
}: OnboardingChecklistProps) {
  const completedCount = steps.filter((s) => s.completed).length;
  const pct = Math.round((completedCount / Math.max(1, steps.length)) * 100);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle>Workspace setup checklist</CardTitle>
          <CardDescription>
            Progress updates automatically from real monitoring records — never from clicks alone.
          </CardDescription>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs font-mono font-semibold tabular-nums text-[var(--text-primary)]">
            {completedCount}/{steps.length} complete
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={onDismiss}
            aria-label="Dismiss setup checklist"
            className="text-[var(--text-muted)]"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Dismiss</span>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="pt-0 space-y-4">
        <div
          className="h-2 w-full rounded-full bg-[var(--surface-subtle)] border border-[var(--border-subtle)] overflow-hidden"
          role="progressbar"
          aria-valuenow={completedCount}
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-label="Workspace onboarding progress"
        >
          <div
            className="h-full rounded-full bg-[var(--brand-solid)] transition-[width] duration-[var(--duration-base)] ease-[var(--ease-standard)]"
            style={{ width: `${pct}%` }}
          />
        </div>

        <ol className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-[var(--radius-md)]">
          {steps.map((step, idx) => (
            <li
              key={step.id}
              className={cn(
                'px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3',
                step.completed && 'bg-[var(--surface-subtle)]/35'
              )}
            >
              <div className="flex items-start gap-3 min-w-0">
                {step.completed ? (
                  <CheckCircle2
                    className="w-4 h-4 text-[var(--status-up)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                ) : (
                  <Circle
                    className="w-4 h-4 text-[var(--border-strong)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <p
                      className={cn(
                        'text-sm font-medium',
                        step.completed
                          ? 'text-[var(--text-secondary)]'
                          : 'text-[var(--text-primary)]'
                      )}
                    >
                      <span className="font-mono text-xs text-[var(--text-muted)] mr-1.5">
                        {idx + 1}.
                      </span>
                      {step.title}
                    </p>
                    <span
                      className={cn(
                        'text-[11px] font-medium tabular-nums',
                        step.completed ? 'text-[var(--status-up)]' : 'text-[var(--text-muted)]'
                      )}
                    >
                      {step.statusText}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">{step.description}</p>
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigate(step.actionPath)}
                className="shrink-0 self-start sm:self-center"
              >
                <span>{step.actionLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
