/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch, setAccessToken, setOnUnauthorized } from './api';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { AuthPage } from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import { DeploymentsPage } from './pages/DeploymentsPage';
import { IncidentDetailPage, IncidentsListPage } from './pages/IncidentsPages';
import { LandingPage } from './pages/LandingPage';
import { CreateMonitorPage, MonitorDetailPage, MonitorsListPage } from './pages/MonitorsPages';
import { NotificationsPage } from './pages/NotificationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { PublicStatusPage, StatusDirectoryPage } from './pages/StatusPage';
import type { User } from './types';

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

  const navigate = useCallback((nextPath: string, replace = false) => {
    if (replace) {
      window.history.replaceState({}, '', nextPath);
    } else {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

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

  // Unauthorized handler clears in-memory session and redirects to /login
  useEffect(() => {
    setOnUnauthorized(() => {
      setUser(null);
      navigate('/login', true);
    });
  }, [navigate]);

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
    (token: string, authenticatedUser: User) => {
      setAccessToken(token);
      setUser(authenticatedUser);
      navigate('/dashboard', true);
    },
    [navigate]
  );

  const handleLogout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // best effort revocation
    } finally {
      setAccessToken(null);
      setUser(null);
      navigate('/', true);
    }
  }, [navigate]);

  // Public routes
  if (pathname === '/') {
    return (
      <LandingPage
        theme={theme}
        onToggleTheme={toggleTheme}
        onNavigate={navigate}
        isAuthenticated={Boolean(user)}
      />
    );
  }

  if (pathname === '/login') {
    return (
      <AuthPage
        mode="login"
        theme={theme}
        onToggleTheme={toggleTheme}
        onSuccess={handleAuthSuccess}
        onNavigate={navigate}
      />
    );
  }

  if (pathname === '/register') {
    return (
      <AuthPage
        mode="register"
        theme={theme}
        onToggleTheme={toggleTheme}
        onSuccess={handleAuthSuccess}
        onNavigate={navigate}
      />
    );
  }

  if (pathname === '/status') {
    return (
      <StatusDirectoryPage
        theme={theme}
        onToggleTheme={toggleTheme}
        onNavigate={navigate}
      />
    );
  }

  if (pathname.startsWith('/status/')) {
    const slug = decodeURIComponent(pathname.slice('/status/'.length).split('/')[0] || '');
    return (
      <PublicStatusPage
        slug={slug}
        theme={theme}
        onToggleTheme={toggleTheme}
        onNavigate={navigate}
      />
    );
  }

  // Protected workspace routes
  if (!user) {
    return null;
  }

  let breadcrumb = 'Loop / Dashboard';
  let content: React.ReactNode = null;

  if (pathname === '/dashboard') {
    breadcrumb = 'Loop / Dashboard';
    content = (
      <DashboardPage
        onNavigate={navigate}
        onRefreshUser={refreshUser}
        theme={theme}
      />
    );
  } else if (pathname === '/monitors') {
    breadcrumb = 'Loop / Monitors';
    content = <MonitorsListPage onNavigate={navigate} onRefreshUser={refreshUser} />;
  } else if (pathname === '/monitors/new') {
    breadcrumb = 'Loop / Monitors / New';
    content = <CreateMonitorPage onNavigate={navigate} onRefreshUser={refreshUser} />;
  } else if (pathname.startsWith('/monitors/')) {
    const id = pathname.slice('/monitors/'.length).split('/')[0];
    breadcrumb = 'Loop / Monitors / Details';
    content = (
      <MonitorDetailPage
        monitorId={id}
        theme={theme}
        onNavigate={navigate}
        onRefreshUser={refreshUser}
      />
    );
  } else if (pathname === '/incidents') {
    breadcrumb = 'Loop / Incidents';
    content = <IncidentsListPage onNavigate={navigate} />;
  } else if (pathname.startsWith('/incidents/')) {
    const id = pathname.slice('/incidents/'.length).split('/')[0];
    breadcrumb = 'Loop / Incidents / Details';
    content = <IncidentDetailPage incidentId={id} onNavigate={navigate} />;
  } else if (pathname === '/deployments') {
    breadcrumb = 'Loop / Deployments';
    content = <DeploymentsPage />;
  } else if (pathname === '/notifications') {
    breadcrumb = 'Loop / Notifications';
    content = <NotificationsPage />;
  } else if (pathname === '/settings') {
    breadcrumb = 'Loop / Settings';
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
    breadcrumb = 'Loop / Dashboard';
    content = (
      <DashboardPage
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
      breadcrumb={breadcrumb}
      theme={theme}
      onToggleTheme={toggleTheme}
      onNavigate={navigate}
      onLogout={() => void handleLogout()}
    >
      {content}
    </WorkspaceLayout>
  );
}
