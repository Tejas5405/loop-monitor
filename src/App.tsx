/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { apiFetch, setAccessToken, setOnUnauthorized } from './api';
import { RouteErrorBoundary, RouteFallback } from './components/RouteBoundary';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { OfflineBanner, useToast, type BreadcrumbItem } from './components/ui';
import { startWebVitalsObserver } from './utils/vitals';
import type { User } from './types';

const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const AuthPage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.AuthPage }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const MonitorsListPage = lazy(() =>
  import('./pages/MonitorsPages').then((m) => ({ default: m.MonitorsListPage }))
);
const CreateMonitorPage = lazy(() =>
  import('./pages/MonitorsPages').then((m) => ({ default: m.CreateMonitorPage }))
);
const MonitorDetailPage = lazy(() =>
  import('./pages/MonitorsPages').then((m) => ({ default: m.MonitorDetailPage }))
);
const IncidentsListPage = lazy(() =>
  import('./pages/IncidentsPages').then((m) => ({ default: m.IncidentsListPage }))
);
const IncidentDetailPage = lazy(() =>
  import('./pages/IncidentsPages').then((m) => ({ default: m.IncidentDetailPage }))
);
const DeploymentsPage = lazy(() =>
  import('./pages/DeploymentsPage').then((m) => ({ default: m.DeploymentsPage }))
);
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const StatusDirectoryPage = lazy(() =>
  import('./pages/StatusPage').then((m) => ({ default: m.StatusDirectoryPage }))
);
const PublicStatusPage = lazy(() =>
  import('./pages/StatusPage').then((m) => ({ default: m.PublicStatusPage }))
);

const PROTECTED_PREFIXES = [
  '/dashboard',
  '/monitors',
  '/incidents',
  '/deployments',
  '/notifications',
  '/settings',
];

function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved =
      window.localStorage.getItem('loop_theme') ??
      window.localStorage.getItem('pulse_theme');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

export default function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');
  const [user, setUser] = useState<User | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const { toast } = useToast();

  const navigate = useCallback((nextPath: string, replace = false) => {
    if (replace) {
      window.history.replaceState({}, '', nextPath);
    } else {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  // Start lightweight native laboratory Core Web Vitals observer (no external telemetry)
  useEffect(() => startWebVitalsObserver(), []);

  // Sync Tailwind v4 .dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('loop_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }, []);

  // History navigation
  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname || '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Unauthorized handler clears in-memory session and redirects to /login once
  useEffect(() => {
    setOnUnauthorized((reason) => {
      setUser(null);
      toast({
        title: 'Session expired',
        description: reason || 'Please sign in again to continue using Loop.',
        variant: 'warning',
        dedupeKey: 'session-expired',
      });
      navigate('/login', true);
    });
  }, [navigate, toast]);

  // Redirect unauthenticated visitors from protected routes
  useEffect(() => {
    if (!user && PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
      navigate('/login', true);
    }
  }, [pathname, user, navigate]);

  const refreshUser = useCallback(() => {
    apiFetch<{ user: User }>('/api/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => undefined);
  }, []);

  const handleAuthSuccess = useCallback(
    (token: string, authenticatedUser: User, context?: { isRegister?: boolean; provider?: 'google' | 'password' }) => {
      setAccessToken(token);
      setUser(authenticatedUser);
      toast({
        title: context?.isRegister ? 'Account created' : 'Signed in',
        description: context?.isRegister
          ? `Welcome to Loop, ${authenticatedUser.fullName}.`
          : `Welcome back, ${authenticatedUser.fullName}.`,
        variant: 'success',
        dedupeKey: 'auth-success',
      });
      navigate('/dashboard', true);
    },
    [navigate, toast]
  );

  const handleLogout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // best effort revocation
    } finally {
      setAccessToken(null);
      setUser(null);
      toast({
        title: 'Signed out',
        description: 'Your session token has been cleared.',
        variant: 'info',
        dedupeKey: 'auth-logout',
      });
      navigate('/', true);
    }
  }, [navigate, toast]);

  // Public routes
  if (pathname === '/') {
    return (
      <RouteErrorBoundary resetKey={pathname}>
        <Suspense fallback={<RouteFallback fullscreen />}>
          <LandingPage
            theme={theme}
            onToggleTheme={toggleTheme}
            onNavigate={navigate}
            isAuthenticated={Boolean(user)}
          />
        </Suspense>
      </RouteErrorBoundary>
    );
  }

  if (pathname === '/login') {
    return (
      <RouteErrorBoundary resetKey={pathname}>
        <Suspense fallback={<RouteFallback fullscreen />}>
          <AuthPage
            mode="login"
            theme={theme}
            onToggleTheme={toggleTheme}
            onSuccess={handleAuthSuccess}
            onNavigate={navigate}
          />
        </Suspense>
      </RouteErrorBoundary>
    );
  }

  if (pathname === '/register') {
    return (
      <RouteErrorBoundary resetKey={pathname}>
        <Suspense fallback={<RouteFallback fullscreen />}>
          <AuthPage
            mode="register"
            theme={theme}
            onToggleTheme={toggleTheme}
            onSuccess={handleAuthSuccess}
            onNavigate={navigate}
          />
        </Suspense>
      </RouteErrorBoundary>
    );
  }

  if (pathname === '/status') {
    return (
      <RouteErrorBoundary resetKey={pathname}>
        <Suspense fallback={<RouteFallback fullscreen />}>
          <StatusDirectoryPage
            theme={theme}
            onToggleTheme={toggleTheme}
            onNavigate={navigate}
          />
        </Suspense>
      </RouteErrorBoundary>
    );
  }

  if (pathname.startsWith('/status/')) {
    const slug = decodeURIComponent(pathname.slice('/status/'.length).split('/')[0] || '');
    return (
      <>
        <OfflineBanner />
        <RouteErrorBoundary resetKey={pathname}>
          <Suspense fallback={<RouteFallback fullscreen />}>
            <PublicStatusPage
              slug={slug}
              theme={theme}
              onToggleTheme={toggleTheme}
              onNavigate={navigate}
            />
          </Suspense>
        </RouteErrorBoundary>
      </>
    );
  }

  // Protected workspace routes
  if (!user) {
    return null;
  }

  let breadcrumbs: BreadcrumbItem[] = [
    { label: 'Loop', onClick: () => navigate('/dashboard') },
    { label: 'Dashboard' },
  ];
  let content: React.ReactNode = null;

  if (pathname === '/dashboard') {
    breadcrumbs = [
      { label: 'Loop', onClick: () => navigate('/dashboard') },
      { label: 'Dashboard' },
    ];
    content = (
      <DashboardPage
        user={user}
        onNavigate={navigate}
        onRefreshUser={refreshUser}
        theme={theme}
      />
    );
  } else if (pathname === '/monitors') {
    breadcrumbs = [
      { label: 'Loop', onClick: () => navigate('/dashboard') },
      { label: 'Monitors' },
    ];
    content = <MonitorsListPage onNavigate={navigate} onRefreshUser={refreshUser} />;
  } else if (pathname === '/monitors/new') {
    breadcrumbs = [
      { label: 'Loop', onClick: () => navigate('/dashboard') },
      { label: 'Monitors', onClick: () => navigate('/monitors') },
      { label: 'New Monitor' },
    ];
    content = <CreateMonitorPage onNavigate={navigate} onRefreshUser={refreshUser} />;
  } else if (pathname.startsWith('/monitors/')) {
    const id = pathname.slice('/monitors/'.length).split('/')[0];
    breadcrumbs = [
      { label: 'Loop', onClick: () => navigate('/dashboard') },
      { label: 'Monitors', onClick: () => navigate('/monitors') },
      { label: 'Details' },
    ];
    content = (
      <MonitorDetailPage
        monitorId={id}
        theme={theme}
        onNavigate={navigate}
        onRefreshUser={refreshUser}
      />
    );
  } else if (pathname === '/incidents') {
    breadcrumbs = [
      { label: 'Loop', onClick: () => navigate('/dashboard') },
      { label: 'Incidents' },
    ];
    content = <IncidentsListPage onNavigate={navigate} />;
  } else if (pathname.startsWith('/incidents/')) {
    const id = pathname.slice('/incidents/'.length).split('/')[0];
    breadcrumbs = [
      { label: 'Loop', onClick: () => navigate('/dashboard') },
      { label: 'Incidents', onClick: () => navigate('/incidents') },
      { label: 'Details' },
    ];
    content = <IncidentDetailPage incidentId={id} onNavigate={navigate} />;
  } else if (pathname === '/deployments') {
    breadcrumbs = [
      { label: 'Loop', onClick: () => navigate('/dashboard') },
      { label: 'Deployments' },
    ];
    content = <DeploymentsPage onNavigate={navigate} />;
  } else if (pathname === '/notifications') {
    breadcrumbs = [
      { label: 'Loop', onClick: () => navigate('/dashboard') },
      { label: 'Notifications' },
    ];
    content = <NotificationsPage />;
  } else if (pathname === '/settings') {
    breadcrumbs = [
      { label: 'Loop', onClick: () => navigate('/dashboard') },
      { label: 'Settings' },
    ];
    content = (
      <SettingsPage
        user={user}
        theme={theme}
        onToggleTheme={toggleTheme}
        onUserUpdated={setUser}
        onNavigate={navigate}
      />
    );
  } else {
    breadcrumbs = [
      { label: 'Loop', onClick: () => navigate('/dashboard') },
      { label: 'Dashboard' },
    ];
    content = (
      <DashboardPage
        user={user}
        onNavigate={navigate}
        onRefreshUser={refreshUser}
        theme={theme}
      />
    );
  }

  return (
    <WorkspaceLayout
      user={user}
      currentPath={pathname}
      breadcrumbs={breadcrumbs}
      theme={theme}
      onToggleTheme={toggleTheme}
      onNavigate={navigate}
      onLogout={() => void handleLogout()}
    >
      <RouteErrorBoundary resetKey={pathname}>
        <Suspense fallback={<RouteFallback />}>
          {content}
        </Suspense>
      </RouteErrorBoundary>
    </WorkspaceLayout>
  );
}
