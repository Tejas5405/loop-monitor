import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, FileText, Info, RefreshCw, Send, XCircle } from 'lucide-react';
import { apiFetch } from '../api';
import { classifyApiError } from '../utils/ux';
import {
  Button,
  Card,
  EmptyState,
  ErrorPanel,
  formatDateTime,
  PageHeader,
  SkeletonRows,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  useToast,
} from '../components/ui';
import type { NotificationItem } from '../types';

function DeliveryStatus({ status }: { status: NotificationItem['delivery_status'] }) {
  if (status === 'sent') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-up)] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Delivered
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-down)] whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap">
      <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      Logged (dev)
    </span>
  );
}

function eventLabel(type: NotificationItem['event_type']): string {
  if (type === 'service_down') return 'Service down';
  if (type === 'service_recovered') return 'Recovered';
  return 'Test alert';
}

export function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [errorObj, setErrorObj] = useState<unknown>(null);
  const { toast } = useToast();

  const load = useCallback(async () => {
    setErrorObj(null);
    try {
      const res = await apiFetch<{ notifications: NotificationItem[]; smtpConfigured: boolean }>(
        '/api/notifications'
      );
      setItems(res.notifications);
      setSmtpConfigured(res.smtpConfigured);
    } catch (err) {
      setErrorObj(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function announceDelivery(notification: NotificationItem, isRetry: boolean) {
    const prefix = isRetry ? 'Retry' : 'Test alert';
    if (notification.delivery_status === 'sent') {
      toast({
        title: `${prefix} delivered`,
        description: `Sent to ${notification.recipient_email}.`,
        variant: 'success',
      });
    } else if (notification.delivery_status === 'failed') {
      toast({
        title: `${prefix} failed`,
        description:
          notification.error_message || 'Delivery attempt failed. Please try again shortly.',
        variant: 'error',
      });
    } else {
      toast({
        title: `${prefix} recorded`,
        description:
          'Live email delivery is not enabled in this environment, so this alert was recorded in your history.',
        variant: 'info',
      });
    }
  }

  async function handleTestAlert() {
    if (sending) return;
    setSending(true);
    setErrorObj(null);
    try {
      const res = await apiFetch<{ notification: NotificationItem }>('/api/notifications/test', {
        method: 'POST',
      });
      await load();
      announceDelivery(res.notification, false);
    } catch (err) {
      setErrorObj(err);
      const classified = classifyApiError(err, { fallbackMessage: 'Failed to send test alert.' });
      toast({ title: 'Test alert failed', description: classified.message, variant: 'error' });
    } finally {
      setSending(false);
    }
  }

  async function handleRetry(item: NotificationItem) {
    if (retryingId) return;
    setRetryingId(item.id);
    setErrorObj(null);
    try {
      const res = await apiFetch<{ notification: NotificationItem }>(
        `/api/notifications/${item.id}/retry`,
        { method: 'POST' }
      );
      await load();
      announceDelivery(res.notification, true);
    } catch (err) {
      setErrorObj(err);
      const classified = classifyApiError(err, { fallbackMessage: 'Retry failed.' });
      toast({ title: 'Retry failed', description: classified.message, variant: 'error' });
    } finally {
      setRetryingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Service-down alerts, recovery messages, and delivery retry history."
        actions={
          <Button
            variant="primary"
            size="sm"
            loading={sending}
            onClick={() => void handleTestAlert()}
          >
            {!sending ? <Send className="w-3.5 h-3.5" aria-hidden="true" /> : null}
            <span>{sending ? 'Sending...' : 'Send test alert'}</span>
          </Button>
        }
      />

      <Card
        className={`p-4 flex items-start gap-3 text-xs ${
          smtpConfigured
            ? 'border-[var(--status-up-border)] bg-[var(--status-up-bg)] text-[var(--status-up)]'
            : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]'
        }`}
        role="status"
      >
        <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-5">
          {smtpConfigured ? (
            <>
              <strong className="font-semibold">Email delivery active.</strong> Alerts are sent automatically to your account email address.
            </>
          ) : (
            <>
              <strong className="font-semibold text-[var(--text-primary)]">Email delivery is in preview mode.</strong>{' '}
              Alerts are recorded in your history below and marked <strong>Logged</strong> instead of sent until email delivery is enabled for this workspace.
            </>
          )}
        </p>
      </Card>

      {errorObj ? (
        <ErrorPanel apiError={errorObj} onRetry={() => void load()} />
      ) : null}

      {loading ? (
        <SkeletonRows rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-5 h-5" aria-hidden="true" />}
          title="No alerts recorded yet"
          description="Service-down and recovery notifications appear automatically when incidents open or resolve."
          action={
            <Button variant="outline" loading={sending} onClick={() => void handleTestAlert()}>
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              Send test alert
            </Button>
          }
        />
      ) : (
        <>
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Subject</TableHead>
                  <TableHead>Event</TableHead>
                  <TableHead>Delivery</TableHead>
                  <TableHead align="right">Attempts</TableHead>
                  <TableHead align="right">Last Attempt</TableHead>
                  <TableHead align="right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((n) => (
                  <TableRow key={n.id}>
                    <TableCell>
                      <p className="font-semibold text-[var(--text-primary)]">{n.subject}</p>
                      <p className="text-xs text-[var(--text-muted)]">{n.recipient_email}</p>
                      {n.error_message ? (
                        <p className="text-xs text-[var(--status-down)] mt-0.5 truncate max-w-[340px]">
                          {n.error_message}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-xs text-[var(--text-secondary)] whitespace-nowrap">
                      {eventLabel(n.event_type)}
                    </TableCell>
                    <TableCell>
                      <DeliveryStatus status={n.delivery_status} />
                    </TableCell>
                    <TableCell numeric>{n.attempts}</TableCell>
                    <TableCell align="right" className="text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                      {formatDateTime(n.last_attempt_at)}
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={retryingId === n.id}
                        onClick={() => void handleRetry(n)}
                        aria-label={`Retry notification ${n.subject}`}
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${retryingId === n.id ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        Retry
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="md:hidden space-y-3">
            {items.map((n) => (
              <Card key={n.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-[var(--text-primary)]">{n.subject}</p>
                    <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                      {n.recipient_email} · {eventLabel(n.event_type)}
                    </p>
                  </div>
                  <DeliveryStatus status={n.delivery_status} />
                </div>
                {n.error_message ? (
                  <p className="text-xs text-[var(--status-down)] break-words">{n.error_message}</p>
                ) : null}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                  <span className="tabular-nums">
                    {n.attempts} attempt{n.attempts === 1 ? '' : 's'} · {formatDateTime(n.last_attempt_at)}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={retryingId === n.id}
                    onClick={() => void handleRetry(n)}
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${retryingId === n.id ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    Retry
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
