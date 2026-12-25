/**
 * Loop – SMTP-Compatible Notification Service
 * Sends real email alerts when SMTP_HOST is configured; otherwise persists and
 * logs alerts cleanly in development mode with retry tracking.
 */
import nodemailer from 'nodemailer';
import {
  generateId,
  getDb,
  type NotificationRow,
  toNotificationRow,
} from './db';
import { logStructured, metrics } from './metrics';

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  if (!host) return null;
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true';
  const user = process.env.SMTP_USER?.trim() || undefined;
  const pass = process.env.SMTP_PASS?.trim() || undefined;
  const from = process.env.SMTP_FROM?.trim() || 'Loop Alerts <alerts@loop-monitor.local>';
  return { host, port, secure, user, pass, from };
}

export function isSmtpConfigured(): boolean {
  return getSmtpConfig() !== null;
}

function sanitizeSmtpErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message.toLowerCase() : '';
  if (raw.includes('auth') || raw.includes('535') || raw.includes('credentials')) {
    return 'Email server authentication failed.';
  }
  if (raw.includes('timeout') || raw.includes('etimedout')) {
    return 'Email delivery timed out while contacting the mail server.';
  }
  if (raw.includes('econnrefused') || raw.includes('enotfound') || raw.includes('eai_again')) {
    return 'Unable to reach the configured email delivery server.';
  }
  if (raw.includes('tls') || raw.includes('certificate') || raw.includes('ssl')) {
    return 'Secure connection to the email server failed.';
  }
  return 'Email delivery failed. Please retry shortly.';
}

async function deliverEmail(params: {
  to: string;
  subject: string;
  body: string;
}): Promise<{ status: 'sent' | 'logged_dev' | 'failed'; errorMessage: string | null }> {
  const smtp = getSmtpConfig();
  if (!smtp) {
    logStructured('info', 'loop-notifications', 'notification_logged_dev', {
      recipient: params.to,
      subject: params.subject,
    });
    return { status: 'logged_dev', errorMessage: null };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: smtp.user && smtp.pass ? { user: smtp.user, pass: smtp.pass } : undefined,
      connectionTimeout: 8000,
    });
    await transporter.sendMail({
      from: smtp.from,
      to: params.to,
      subject: params.subject,
      text: params.body,
    });
    logStructured('info', 'loop-notifications', 'notification_sent_smtp', {
      recipient: params.to,
      subject: params.subject,
    });
    return { status: 'sent', errorMessage: null };
  } catch (err) {
    const internalMsg = err instanceof Error ? err.message : 'SMTP delivery failed';
    const safeMessage = sanitizeSmtpErrorMessage(err);
    logStructured('error', 'loop-notifications', 'notification_failed', {
      recipient: params.to,
      error: internalMsg,
    });
    return { status: 'failed', errorMessage: safeMessage };
  }
}

export async function dispatchNotification(params: {
  userId: string;
  monitorId: string | null;
  incidentId: string | null;
  eventType: NotificationRow['event_type'];
  recipientEmail: string;
  subject: string;
  body: string;
}): Promise<NotificationRow> {
  const now = Date.now();
  const id = generateId();
  const result = await deliverEmail({
    to: params.recipientEmail,
    subject: params.subject,
    body: params.body,
  });

  const db = getDb();
  await db.execute(
    `INSERT INTO notifications
      (id, user_id, monitor_id, incident_id, event_type, recipient_email, subject, body,
       delivery_status, attempts, error_message, created_at, last_attempt_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
    [
      id,
      params.userId,
      params.monitorId,
      params.incidentId,
      params.eventType,
      params.recipientEmail,
      params.subject,
      params.body,
      result.status,
      result.errorMessage,
      now,
      now,
    ]
  );

  metrics.notificationsSentTotal += 1;

  const row = await db.queryOne('SELECT * FROM notifications WHERE id = ?', [id]);
  if (!row) {
    throw new Error('Failed to load newly persisted notification.');
  }
  return toNotificationRow(row);
}

export async function retryNotification(
  notificationId: string,
  userId: string
): Promise<NotificationRow | null> {
  const db = getDb();
  const existing = await db.queryOne(
    'SELECT * FROM notifications WHERE id = ? AND user_id = ?',
    [notificationId, userId]
  );

  if (!existing) return null;
  const row = toNotificationRow(existing);

  const result = await deliverEmail({
    to: row.recipient_email,
    subject: row.subject,
    body: row.body,
  });

  const now = Date.now();
  await db.execute(
    `UPDATE notifications
     SET delivery_status = ?, attempts = attempts + 1, error_message = ?, last_attempt_at = ?
     WHERE id = ?`,
    [result.status, result.errorMessage, now, row.id]
  );

  metrics.notificationsSentTotal += 1;
  const updated = await db.queryOne('SELECT * FROM notifications WHERE id = ?', [row.id]);
  return updated ? toNotificationRow(updated) : null;
}
