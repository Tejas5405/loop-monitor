import React, { useEffect, useRef, useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { Button, LoopLogo } from '../ui';

interface LandingNavbarProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigate: (path: string) => void;
  isAuthenticated: boolean;
}

const NAV_LINKS = [
  { label: 'Product', href: '#product' },
  { label: 'Features', href: '#features' },
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Security', href: '#security' },
  { label: 'Documentation', href: '#documentation' },
];

export function LandingNavbar({
  theme,
  onToggleTheme,
  onNavigate,
  isAuthenticated,
}: LandingNavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const toggleBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        toggleBtnRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const handleAnchorClick = () => {
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-[var(--z-sticky)] border-b border-[var(--border-subtle)] bg-[var(--surface-canvas)]/95 backdrop-blur">
      <div className="max-w-[1200px] mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Brand mark & wordmark */}
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onNavigate('/');
          }}
          className="inline-flex items-center gap-2 min-h-10 font-display text-lg font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LoopLogo className="w-6 h-6 shrink-0" />
          <span>Loop</span>
        </button>

        {/* Zone 2: Primary navigation links (desktop) */}
        <nav
          className="hidden lg:flex items-center gap-6 text-sm font-medium text-[var(--text-secondary)]"
          aria-label="Primary navigation"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="py-2 hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4" aria-hidden="true" />
            )}
          </Button>

          <div className="hidden lg:flex items-center gap-2">
            {isAuthenticated ? (
              <Button size="md" onClick={() => onNavigate('/dashboard')}>
                Open dashboard
              </Button>
            ) : (
              <>
                <Button variant="ghost" size="md" onClick={() => onNavigate('/login')}>
                  Sign in
                </Button>
                <Button size="md" onClick={() => onNavigate('/register')}>
                  Get started
                </Button>
              </>
            )}
          </div>

          <Button
            ref={toggleBtnRef}
            variant="outline"
            size="icon"
            className="lg:hidden"
            aria-expanded={mobileOpen}
            aria-controls="landing-mobile-menu"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? (
              <X className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Menu className="w-4 h-4" aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>

      {/* Accessible mobile menu drawer */}
      {mobileOpen ? (
        <div
          id="landing-mobile-menu"
          className="lg:hidden border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)] shadow-[var(--shadow-md)]"
        >
          <nav
            aria-label="Mobile navigation"
            className="max-w-[1200px] mx-auto px-4 sm:px-6 py-4 flex flex-col gap-1"
          >
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={handleAnchorClick}
                className="min-h-11 px-3 flex items-center rounded-[var(--radius-md)] text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors"
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onNavigate('/status');
              }}
              className="min-h-11 px-3 flex items-center text-left rounded-[var(--radius-md)] text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
            >
              View status
            </button>

            <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] flex flex-col gap-2">
              {isAuthenticated ? (
                <Button
                  fullWidth
                  size="lg"
                  onClick={() => {
                    setMobileOpen(false);
                    onNavigate('/dashboard');
                  }}
                >
                  Open dashboard
                </Button>
              ) : (
                <>
                  <Button
                    variant="outline"
                    fullWidth
                    size="lg"
                    onClick={() => {
                      setMobileOpen(false);
                      onNavigate('/login');
                    }}
                  >
                    Sign in
                  </Button>
                  <Button
                    fullWidth
                    size="lg"
                    onClick={() => {
                      setMobileOpen(false);
                      onNavigate('/register');
                    }}
                  >
                    Get started
                  </Button>
                </>
              )}
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
