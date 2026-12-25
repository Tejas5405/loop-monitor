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
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Capabilities', href: '#features' },
  { label: 'Workspace', href: '#product' },
  { label: 'Security', href: '#security' },
  { label: 'FAQ', href: '#faq' },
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

  return (
    <header className="sticky top-0 z-[var(--z-sticky)] border-b border-[var(--border-subtle)] bg-[var(--surface-canvas)]/92 backdrop-blur-md">
      <div className="max-w-[1200px] mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Clean single-line Brand wordmark */}
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onNavigate('/');
          }}
          className="inline-flex items-center gap-2.5 min-h-10 font-display text-lg font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LoopLogo className="w-6 h-6 shrink-0" />
          <span>Loop</span>
        </button>

        {/* Zone 2: 5 concise single-line text navigation links */}
        <nav
          className="hidden lg:flex items-center gap-7 text-sm font-medium text-[var(--text-secondary)]"
          aria-label="Primary navigation"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="py-1.5 hover:text-[var(--text-primary)] hover:underline underline-offset-4 transition-colors duration-[var(--duration-fast)] whitespace-nowrap shrink-0"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Theme switch + Sign in + 1 Primary CTA */}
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

          <div className="hidden lg:flex items-center gap-2.5 pl-1">
            {isAuthenticated ? (
              <Button size="md" onClick={() => onNavigate('/dashboard')}>
                Open dashboard
              </Button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('/login')}
                  className="min-h-10 px-3 rounded-[var(--radius-md)] text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors duration-[var(--duration-fast)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign in
                </button>
                <Button size="md" onClick={() => onNavigate('/register')}>
                  Start monitoring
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

      {/* Mobile navigation drawer */}
      {mobileOpen ? (
        <div
          id="landing-mobile-menu"
          className="lg:hidden border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)] shadow-[var(--shadow-md)]"
        >
          <nav
            aria-label="Mobile navigation"
            className="max-w-[1400px] mx-auto px-4 sm:px-6 py-4 flex flex-col gap-1"
          >
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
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
              Public status directory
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
                    Start monitoring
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
