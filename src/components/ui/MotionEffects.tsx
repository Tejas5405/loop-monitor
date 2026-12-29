import React, { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from './cn';

function useMotionAllowed(): boolean {
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pointerQuery = window.matchMedia('(pointer: fine)');

    const update = () => setAllowed(!reduceQuery.matches && pointerQuery.matches);
    update();

    reduceQuery.addEventListener('change', update);
    pointerQuery.addEventListener('change', update);
    return () => {
      reduceQuery.removeEventListener('change', update);
      pointerQuery.removeEventListener('change', update);
    };
  }, []);

  return allowed;
}

export interface TiltFrameProps {
  children: React.ReactNode;
  className?: string;
  /** Maximum tilt rotation in degrees (kept subtle for SaaS craft). */
  maxDegrees?: number;
}

/**
 * Zero-dependency subtle 3D perspective tilt strictly for non-operational marketing frames.
 * Automatically disables on touch devices and when prefers-reduced-motion is active.
 */
export function TiltFrame({ children, className, maxDegrees = 2.2 }: TiltFrameProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const motionAllowed = useMotionAllowed();

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleMouseMove = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!motionAllowed) return;
      const el = frameRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const relX = (event.clientX - rect.left) / rect.width - 0.5;
      const relY = (event.clientY - rect.top) / rect.height - 0.5;
      const rotateY = Number((relX * maxDegrees * 2).toFixed(2));
      const rotateX = Number((-relY * maxDegrees * 2).toFixed(2));

      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        el.style.transform = `perspective(1200px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateZ(0)`;
      });
    },
    [maxDegrees, motionAllowed]
  );

  const handleMouseLeave = useCallback(() => {
    const el = frameRef.current;
    if (!el) return;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    el.style.transform = 'perspective(1200px) rotateX(0deg) rotateY(0deg) translateZ(0)';
  }, []);

  return (
    <div
      ref={frameRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={cn(
        'transition-transform duration-300 ease-[var(--ease-standard)] will-change-transform motion-reduce:transform-none',
        className
      )}
    >
      {children}
    </div>
  );
}

export interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

/**
 * Subtle cobalt pointer-tracking sheen for landing bento cards.
 * Uses CSS custom properties so React never re-renders on pointer move.
 */
export function SpotlightCard({ children, className, onMouseMove, ...props }: SpotlightCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const motionAllowed = useMotionAllowed();

  const handleMove = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (motionAllowed && ref.current) {
        const rect = ref.current.getBoundingClientRect();
        ref.current.style.setProperty('--spot-x', `${event.clientX - rect.left}px`);
        ref.current.style.setProperty('--spot-y', `${event.clientY - rect.top}px`);
      }
      onMouseMove?.(event);
    },
    [motionAllowed, onMouseMove]
  );

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      className={cn('loop-spotlight-card', className)}
      {...props}
    >
      {children}
    </div>
  );
}
