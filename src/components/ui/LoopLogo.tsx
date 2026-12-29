import React from 'react';

export interface LoopLogoProps {
  className?: string;
}

/**
 * Redesigned Loop mark: two interlocking geometric rings forming a continuous
 * monitoring loop with Ink Obsidian and Cobalt Signal stops.
 */
export function LoopLogo({ className = 'w-6 h-6' }: LoopLogoProps) {
  const gradA = React.useId();
  const gradB = React.useId();
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradA} x1="2" y1="8" x2="20" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" className="[stop-color:#0F172A] dark:[stop-color:#F8FAFC]" />
          <stop offset="100%" className="[stop-color:#2563EB] dark:[stop-color:#60A5FA]" />
        </linearGradient>
        <linearGradient id={gradB} x1="12" y1="8" x2="30" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" className="[stop-color:#2563EB] dark:[stop-color:#60A5FA]" />
          <stop offset="100%" className="[stop-color:#0F172A] dark:[stop-color:#CBD5E1]" />
        </linearGradient>
      </defs>
      <path
        d="M17.8 21.8C15.9 23.4 13.7 24 11.2 24C6.1 24 2.5 20.5 2.5 16C2.5 11.5 6.1 8 11.2 8C15.4 8 18.2 10.6 20.8 14.3"
        stroke={`url(#${gradA})`}
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14.2 10.2C16.1 8.6 18.3 8 20.8 8C25.9 8 29.5 11.5 29.5 16C29.5 20.5 25.9 24 20.8 24C16.6 24 13.8 21.4 11.2 17.7"
        stroke={`url(#${gradB})`}
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

