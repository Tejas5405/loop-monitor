import React from 'react';

export interface LoopLogoProps {
  className?: string;
}

/**
 * Official Loop infinity mark. Preserves brand geometry and refined monochrome/indigo aura stops.
 */
export function LoopLogo({ className = 'w-6 h-6' }: LoopLogoProps) {
  const gradId = React.useId();
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="3" y1="9" x2="29" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" className="[stop-color:#0A0A0A] dark:[stop-color:#FAFAFA]" />
          <stop offset="52%" className="[stop-color:#4F46E5] dark:[stop-color:#818CF8]" />
          <stop offset="100%" className="[stop-color:#0284C7] dark:[stop-color:#38BDF8]" />
        </linearGradient>
      </defs>
      <path
        d="M11.7 11.7C10.5 10.3 9.3 9.5 7.9 9.5C5.2 9.5 3.2 12.4 3.2 16C3.2 19.6 5.2 22.5 7.9 22.5C10.4 22.5 12.4 20.3 16 16C19.6 11.7 21.6 9.5 24.1 9.5C26.8 9.5 28.8 12.4 28.8 16C28.8 19.6 26.8 22.5 24.1 22.5C22.7 22.5 21.5 21.7 20.3 20.3"
        stroke={`url(#${gradId})`}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
