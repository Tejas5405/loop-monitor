import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import { ApiError, apiFetch } from '../api';
import { EmptyState, formatDateTime, SkeletonRows } from '../components/ui';
import type { NotificationItem } from '../types';

export function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<{ notifications: NotificationItem[]; smtpConfigured: boolean }>(
        '/api/notifications'
      );
      setItems(res.notifications);
      setSmtpConfigured(res.smtpConfigured);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleTestAlert() {
    setSending(true);
    setError(null);
    try {
      await apiFetch('/api/notifications/test', { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to send test alert.');
    } finally {
      setSending(false);
    }
  }

  async function handleRetry(id: string) {
    setRetryingId(id);
    try {
      await apiFetch(`/api/notifications/${id}/retry`, { method: 'POST' });
      await load();
    } finally {
      setRetryingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Notifications</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Service-down alerts, recovery notifications, and delivery retry history.
          </p>
        </div>
        <button
          type="button"
          disabled={sending}
          onClick={() => void handleTestAlert()}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-md whitespace-nowrap"
        >
          <Send className="w-4 h-4" />
          {sending ? 'Sending...' : 'Send test alert'}
        </button>
      </div>

      <div className="px-4 py-3 text-xs border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md text-slate-600 dark:text-slate-400">
        {smtpConfigured
          ? 'SMTP credentials are configured. Alerts are delivered via your configured mail relay.'
          : 'SMTP_HOST is not configured in this environment. Alerts are persisted here and written to structured server logs in development mode.'}
      </div>

      {error ? (
        <div role="alert" className="px-4 py-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-md">
          {error}
        </div>
      ) : null}

      {loading ? (
        <SkeletonRows rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No alerts sent yet"
          description="Service-down and recovery notifications appear automatically when incidents open or resolve."
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-5 py-3">Subject</th>
                  <th className="px-5 py-3">Event</th>
                  <th className="px-5 py-3">Delivery</th>
                  <th className="px-5 py-3 text-right">Attempts</th>
                  <th className="px-5 py-3 text-right">Sent</th>
                  <th className="px-5 py-3 text-right">Retry</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {items.map((n) => (
                  <tr key={n.id}>
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900 dark:text-white">{n.subject}</p>
                      <p className="text-xs text-slate-500">{n.recipient_email}</p>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {n.event_type === 'service_down'
                        ? 'Service down'
                        : n.event_type === 'service_recovered'
                          ? 'Recovered'
                          : 'Test alert'}
                    </td>
                    <td className="px-5 py-3 text-xs font-medium">
                      <span
                        className={
                          n.delivery_status === 'sent'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : n.delivery_status === 'failed'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-slate-600 dark:text-slate-400'
                        }
                      >
                        {n.delivery_status === 'sent'
                          ? 'Delivered'
                          : n.delivery_status === 'failed'
                            ? 'Failed'
                            : 'Logged (dev)'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs tabular-nums">
                      {n.attempts}
                    </td>
                    <td className="px-5 py-3 text-right text-xs tabular-nums text-slate-500 whitespace-nowrap">
                      {formatDateTime(n.last_attempt_at)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        disabled={retryingId === n.id}
                        onClick={() => void handleRetry(n.id)}
                        aria-label={`Retry notification ${n.subject}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
                      >
                        <RefreshCw className={`w-3 h-3 ${retryingId === n.id ? 'animate-spin' : ''}`} />
                        Retry
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
