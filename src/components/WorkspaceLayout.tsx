import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  ChevronDown,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Rocket,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import type { User } from '../types';
import { Breadcrumbs, type BreadcrumbItem, Button, cn, DropdownMenu, LoopLogo, OfflineBanner } from './ui';

interface WorkspaceLayoutProps {
  user: User;
  currentPath: string;
  breadcrumbs: BreadcrumbItem[];
  primaryAction?: React.ReactNode;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigate: (path: string) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

interface NavItemConfig {
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
  matchPrefix?: boolean;
}

interface NavSection {
  id: string;
  label: string;
  items: NavItemConfig[];
}

const SIDEBAR_STORAGE_KEY = 'loop_sidebar_collapsed';

function getInitialCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function getUserInitials(user: User): string {
  const parts = (user.fullName || user.email || 'U')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

function getAuthMethodLabel(user: User): string {
  const providers = Array.isArray(user.linkedProviders) ? user.linkedProviders : [];
  const hasGoogle = providers.includes('google');
  const hasPassword = user.hasPassword !== false;
  if (hasPassword && hasGoogle) return 'Password & Google';
  if (hasGoogle) return 'Google sign-in';
  return 'Email & password';
}

export function WorkspaceLayout({
  user,
  currentPath,
  breadcrumbs,
  primaryAction,
  theme,
  onToggleTheme,
  onNavigate,
  onLogout,
  children,
}: WorkspaceLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(getInitialCollapsed);

  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);
  const wasMobileOpenRef = useRef(false);

  const sections = useMemo<NavSection[]>(
    () => [
      {
        id: 'overview',
        label: 'Overview',
        items: [
          { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, matchPrefix: false },
        ],
      },
      {
        id: 'monitoring',
        label: 'Monitoring',
        items: [
          { label: 'Monitors', path: '/monitors', icon: Activity, matchPrefix: true },
        ],
      },
      {
        id: 'operations',
        label: 'Operations',
        items: [
          { label: 'Incidents', path: '/incidents', icon: AlertTriangle, matchPrefix: true },
          { label: 'Deployments', path: '/deployments', icon: Rocket, matchPrefix: true },
          {
            label: 'Status Pages',
            path: user.statusPageSlug ? `/status/${user.statusPageSlug}` : '/status',
            icon: Globe,
            matchPrefix: false,
          },
        ],
      },
      {
        id: 'preferences',
        label: 'Preferences',
        items: [
          { label: 'Notifications', path: '/notifications', icon: Bell, matchPrefix: true },
          { label: 'Settings', path: '/settings', icon: Settings, matchPrefix: true },
        ],
      },
    ],
    [user.statusPageSlug]
  );

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Focus management and Escape handling for mobile drawer
  useEffect(() => {
    if (mobileOpen) {
      wasMobileOpenRef.current = true;
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      requestAnimationFrame(() => {
        mobileCloseRef.current?.focus();
      });

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          setMobileOpen(false);
          return;
        }
        if (event.key === 'Tab' && mobileDrawerRef.current) {
          const focusables = Array.from(
            mobileDrawerRef.current.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
          ).filter((el) => el.offsetParent !== null);
          if (focusables.length === 0) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          const active = document.activeElement as HTMLElement | null;
          if (event.shiftKey) {
            if (!active || active === first || !mobileDrawerRef.current.contains(active)) {
              event.preventDefault();
              last.focus();
            }
          } else if (!active || active === last || !mobileDrawerRef.current.contains(active)) {
            event.preventDefault();
            first.focus();
          }
        }
      };

      document.addEventListener('keydown', handleKeyDown);
      return () => {
        document.removeEventListener('keydown', handleKeyDown);
        document.body.style.overflow = prevOverflow;
      };
    } else if (wasMobileOpenRef.current) {
      wasMobileOpenRef.current = false;
      requestAnimationFrame(() => {
        mobileTriggerRef.current?.focus();
      });
    }
  }, [mobileOpen]);

  const isActive = (item: NavItemConfig) => {
    if (currentPath === item.path) return true;
    if (item.matchPrefix && currentPath.startsWith(`${item.path}/`)) return true;
    return false;
  };

  const handleNav = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  const initials = getUserInitials(user);
  const authMethod = getAuthMethodLabel(user);
  const quotaPct = Math.min(100, Math.round((user.monitorsUsed / Math.max(1, user.monitorQuota)) * 100));

  const renderSidebarNav = (isCompact: boolean, isMobileDrawer: boolean) => (
    <div className="flex flex-col h-full bg-[var(--surface-elevated)] border-r border-[var(--border-subtle)]">
      {/* Brand header */}
      <div
        className={cn(
          'h-15 flex items-center border-b border-[var(--border-subtle)] shrink-0',
          isCompact ? 'justify-center px-2' : 'justify-between px-4'
        )}
      >
        <button
          type="button"
          onClick={() => handleNav('/dashboard')}
          title="Loop Dashboard"
          className={cn(
            'inline-flex items-center gap-2.5 text-left font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap rounded-[var(--radius-md)] py-1.5 px-1 cursor-pointer',
            isCompact && 'justify-center'
          )}
        >
          <LoopLogo className="w-6 h-6 shrink-0" />
          {!isCompact ? (
            <span className="font-display text-base font-bold tracking-tight">Loop</span>
          ) : null}
        </button>

        {isMobileDrawer ? (
          <button
            ref={mobileCloseRef}
            type="button"
            onClick={() => setMobileOpen(false)}
            className="h-10 w-10 inline-flex items-center justify-center rounded-[var(--radius-md)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Grouped Navigation */}
      <nav
        className={cn('flex-1 overflow-y-auto py-4', isCompact ? 'px-2 space-y-4' : 'px-3 space-y-5')}
        aria-label="Workspace navigation"
      >
        {sections.map((section) => (
          <div key={section.id} className="space-y-1">
            {!isCompact ? (
              <p className="px-2.5 pb-1 text-xs font-medium text-[var(--text-muted)]">
                {section.label}
              </p>
            ) : (
              <div className="h-px mx-2 bg-[var(--border-subtle)] first:hidden" aria-hidden="true" />
            )}

            {section.items.map((item) => {
              const Icon = item.icon;
              const active = isActive(item);
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleNav(item.path)}
                  aria-current={active ? 'page' : undefined}
                  aria-label={isCompact ? item.label : undefined}
                  title={isCompact ? item.label : undefined}
                  className={cn(
                    'w-full flex items-center rounded-[var(--radius-md)] text-sm font-medium transition-colors duration-[var(--duration-fast)] whitespace-nowrap cursor-pointer min-h-10',
                    isCompact ? 'justify-center px-0' : 'gap-2.5 px-3',
                    active
                      ? 'bg-[var(--brand-solid)] text-[var(--brand-solid-fg)] font-semibold shadow-[var(--shadow-xs)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                  )}
                >
                  <Icon
                    className={cn(
                      'w-4 h-4 shrink-0',
                      active && 'text-[var(--accent-signal)]'
                    )}
                    aria-hidden="true"
                  />
                  {!isCompact ? <span className="truncate">{item.label}</span> : null}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Quota + Collapse footer */}
      <div className={cn('border-t border-[var(--border-subtle)] shrink-0', isCompact ? 'p-2' : 'p-3.5 space-y-3')}>
        {!isCompact ? (
          <div className="rounded-[var(--radius-md)] bg-[var(--surface-subtle)]/70 border border-[var(--border-subtle)] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--text-secondary)]">Monitor quota</span>
              <span className="font-mono tabular-nums text-[var(--text-primary)] font-semibold">
                {user.monitorsUsed}/{user.monitorQuota}
              </span>
            </div>
            <div
              className="mt-2 h-1.5 w-full rounded-full bg-[var(--border-subtle)] overflow-hidden"
              role="progressbar"
              aria-valuenow={user.monitorsUsed}
              aria-valuemin={0}
              aria-valuemax={user.monitorQuota}
              aria-label="Monitor quota usage"
            >
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-[var(--duration-base)]',
                  quotaPct >= 90 ? 'bg-[var(--status-degraded-solid)]' : 'bg-[var(--accent-signal)]'
                )}
                style={{ width: `${quotaPct}%` }}
              />
            </div>
          </div>
        ) : null}

        {!isMobileDrawer ? (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
            title={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'w-full flex items-center min-h-10 rounded-[var(--radius-md)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer',
              isCompact ? 'justify-center px-0' : 'gap-2 px-2.5'
            )}
          >
            {isCompact ? (
              <PanelLeftOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <>
                <PanelLeftClose className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Collapse sidebar</span>
              </>
            )}
          </button>
        ) : (
          <div className="flex items-center gap-2 pt-1">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() => {
                setMobileOpen(false);
                onLogout();
              }}
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </Button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--surface-canvas)] text-[var(--text-primary)] overflow-x-clip">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Desktop sidebar */}
      <aside
        className={cn(
          'hidden lg:block shrink-0 sticky top-0 h-screen transition-[width] duration-[var(--duration-base)] ease-[var(--ease-standard)]',
          collapsed ? 'w-[68px]' : 'w-[248px]'
        )}
      >
        {renderSidebarNav(collapsed, false)}
      </aside>

      {/* Mobile navigation drawer */}
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-[var(--z-dialog)] lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
        >
          <div
            className="loop-fade-in fixed inset-0 bg-[var(--surface-overlay)] backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div
            ref={mobileDrawerRef}
            className="loop-slide-in-left relative w-[272px] max-w-[85vw] h-full z-10 shadow-[var(--shadow-lg)]"
          >
            {renderSidebarNav(false, true)}
          </div>
        </div>
      ) : null}

      {/* Main Workspace Area */}
      <div className="flex-1 min-w-0 flex flex-col bg-[var(--surface-canvas)]">
        <OfflineBanner />
        <header className="sticky top-0 z-[var(--z-sticky)] h-15 px-4 sm:px-6 bg-[var(--surface-canvas)]/92 backdrop-blur-md border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              ref={mobileTriggerRef}
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden h-10 w-10 -ml-1.5 inline-flex items-center justify-center rounded-[var(--radius-md)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer shrink-0"
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <div className="min-w-0 flex items-center">
              <Breadcrumbs
                items={breadcrumbs}
                className="text-xs sm:text-sm"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {primaryAction ?? null}

            <button
              type="button"
              onClick={() => onNavigate('/notifications')}
              aria-label="Notifications"
              title="Notifications"
              className={cn(
                'h-10 w-10 inline-flex items-center justify-center rounded-[var(--radius-md)] transition-colors cursor-pointer shrink-0',
                currentPath === '/notifications'
                  ? 'bg-[var(--brand-solid)] text-[var(--brand-solid-fg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
              )}
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="h-10 w-10 inline-flex items-center justify-center rounded-[var(--radius-md)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <DropdownMenu
              align="right"
              label="Account menu"
              trigger={
                <button
                  type="button"
                  className="inline-flex items-center gap-2 min-h-10 pl-1.5 pr-2.5 rounded-[var(--radius-md)] border border-transparent hover:border-[var(--border-subtle)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer shrink-0"
                  aria-label="Open account menu"
                >
                  <span
                    className="h-7 w-7 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-default)] text-[var(--text-primary)] text-xs font-semibold inline-flex items-center justify-center shrink-0"
                    aria-hidden="true"
                  >
                    {initials}
                  </span>
                  <span className="hidden md:flex flex-col items-start min-w-0 max-w-[140px]">
                    <span className="text-xs font-semibold leading-tight text-[var(--text-primary)] truncate w-full">
                      {user.fullName}
                    </span>
                    <span className="text-[11px] leading-tight text-[var(--text-muted)] truncate w-full">
                      {authMethod}
                    </span>
                  </span>
                  <ChevronDown className="hidden md:block w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                </button>
              }
              header={
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {user.fullName}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">{user.email}</p>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{authMethod}</p>
                </div>
              }
              items={[
                {
                  id: 'settings',
                  label: 'Settings & security',
                  icon: <Settings className="w-4 h-4" />,
                  onSelect: () => onNavigate('/settings'),
                },
                {
                  id: 'status-page',
                  label: 'Public status page',
                  icon: <Globe className="w-4 h-4" />,
                  onSelect: () =>
                    onNavigate(user.statusPageSlug ? `/status/${user.statusPageSlug}` : '/status'),
                },
                {
                  id: 'logout',
                  label: 'Sign out',
                  icon: <LogOut className="w-4 h-4" />,
                  destructive: true,
                  onSelect: onLogout,
                },
              ]}
            />
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1280px] w-full mx-auto min-w-0 focus:outline-none"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
