/**
 * Loop – Google Account Resolution & Explicit Linking Service
 *
 * Keeps account creation, conflict protection, and explicit linking rules in one
 * database-agnostic service so Express routes and automated tests execute the
 * exact same business logic.
 */
import { sanitizeSlug } from './auth';
import {
  type DbAdapter,
  generateId,
  generateWebhookSecret,
  isUniqueViolation,
  toUserIdentityRow,
  toUserRow,
  type UserIdentityRow,
  type UserRow,
} from './db';
import type { VerifiedGoogleIdentity } from './google-auth';

export class IdentityConflictError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(code: string, message: string, statusCode = 409) {
    super(message);
    this.name = 'IdentityConflictError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export async function listUserIdentities(
  db: DbAdapter,
  userId: string
): Promise<UserIdentityRow[]> {
  const rows = await db.query(
    `SELECT id, user_id, provider, provider_subject, provider_email, created_at, updated_at
     FROM user_identities
     WHERE user_id = ?
     ORDER BY created_at ASC`,
    [userId]
  );
  return rows.map(toUserIdentityRow);
}

/**
 * Resolves a verified Google identity into a Loop account.
 *
 * Rules:
 * 1. If (provider='google', provider_subject=sub) exists, sign into that linked Loop user.
 * 2. Otherwise, if a Loop user already exists with the same email, DO NOT auto-merge.
 *    Throw IdentityConflictError (409) so the user can sign in with their password and link explicitly.
 * 3. Otherwise, create a new Loop user with NULL password_hash and link the Google identity.
 */
export async function resolveOrCreateGoogleUser(
  db: DbAdapter,
  identity: VerifiedGoogleIdentity,
  options: { defaultQuota?: number; nowMs?: number } = {}
): Promise<{ user: UserRow; created: boolean }> {
  const now = options.nowMs ?? Date.now();
  const quota = Math.max(5, options.defaultQuota ?? 25);

  const existingIdentityRaw = await db.queryOne(
    `SELECT * FROM user_identities WHERE provider = 'google' AND provider_subject = ?`,
    [identity.subject]
  );

  if (existingIdentityRaw) {
    const existingIdentity = toUserIdentityRow(existingIdentityRaw);
    const linkedUserRaw = await db.queryOne('SELECT * FROM users WHERE id = ?', [
      existingIdentity.user_id,
    ]);
    if (!linkedUserRaw) {
      throw new IdentityConflictError(
        'orphaned_identity',
        'Linked Loop account could not be found.',
        500
      );
    }

    if (existingIdentity.provider_email !== identity.email) {
      await db.execute(
        'UPDATE user_identities SET provider_email = ?, updated_at = ? WHERE id = ?',
        [identity.email, now, existingIdentity.id]
      );
    }

    return { user: toUserRow(linkedUserRaw), created: false };
  }

  // Never auto-merge accounts based solely on email equality
  const emailConflict = await db.queryOne('SELECT id FROM users WHERE email = ?', [
    identity.email,
  ]);
  if (emailConflict) {
    throw new IdentityConflictError(
      'email_already_registered',
      'An account with this email already exists. Sign in with your email and password, then link Google from Account Settings.',
      409
    );
  }

  const baseSlug =
    sanitizeSlug(identity.name || identity.email.split('@')[0]) || 'loop-status';
  let slug = baseSlug;
  let suffix = 1;
  while (await db.queryOne('SELECT id FROM users WHERE status_page_slug = ?', [slug])) {
    suffix += 1;
    slug = `${baseSlug.slice(0, 42)}-${suffix}`;
  }

  const userId = generateId();
  const identityId = generateId();
  const webhookSecret = generateWebhookSecret();

  try {
    await db.withTransaction(async (tx) => {
      await tx.execute(
        `INSERT INTO users
          (id, email, full_name, password_hash, role, status_page_slug, status_page_title,
           webhook_secret, monitor_quota, created_at)
         VALUES (?, ?, ?, NULL, 'user', ?, ?, ?, ?, ?)`,
        [
          userId,
          identity.email,
          identity.name,
          slug,
          `${identity.name} Status`,
          webhookSecret,
          quota,
          now,
        ]
      );

      await tx.execute(
        `INSERT INTO user_identities
          (id, user_id, provider, provider_subject, provider_email, created_at, updated_at)
         VALUES (?, ?, 'google', ?, ?, ?, ?)`,
        [identityId, userId, identity.subject, identity.email, now, now]
      );
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new IdentityConflictError(
        'account_conflict',
        'An account with this email or Google identity already exists. Please try signing in again.',
        409
      );
    }
    throw err;
  }

  const createdUserRaw = await db.queryOne('SELECT * FROM users WHERE id = ?', [userId]);
  if (!createdUserRaw) {
    throw new Error('Failed to load newly created Google account.');
  }

  return { user: toUserRow(createdUserRaw), created: true };
}

/**
 * Explicitly links a verified Google identity to an already-authenticated Loop user.
 */
export async function linkGoogleIdentityToUser(
  db: DbAdapter,
  user: UserRow,
  identity: VerifiedGoogleIdentity,
  nowMs: number = Date.now()
): Promise<UserIdentityRow> {
  const existingBySubjectRaw = await db.queryOne(
    `SELECT * FROM user_identities WHERE provider = 'google' AND provider_subject = ?`,
    [identity.subject]
  );

  if (existingBySubjectRaw) {
    const existing = toUserIdentityRow(existingBySubjectRaw);
    if (existing.user_id === user.id) {
      throw new IdentityConflictError(
        'already_linked',
        'This Google account is already linked to your Loop account.',
        409
      );
    }
    throw new IdentityConflictError(
      'linked_to_another_user',
      'This Google account is already linked to a different Loop account.',
      409
    );
  }

  const existingForUserRaw = await db.queryOne(
    `SELECT * FROM user_identities WHERE user_id = ? AND provider = 'google'`,
    [user.id]
  );
  if (existingForUserRaw) {
    throw new IdentityConflictError(
      'provider_already_linked',
      'A Google account is already linked to your Loop profile. Unlink it first to switch accounts.',
      409
    );
  }

  const id = generateId();
  try {
    await db.execute(
      `INSERT INTO user_identities
        (id, user_id, provider, provider_subject, provider_email, created_at, updated_at)
       VALUES (?, ?, 'google', ?, ?, ?, ?)`,
      [id, user.id, identity.subject, identity.email, nowMs, nowMs]
    );
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new IdentityConflictError(
        'linked_to_another_user',
        'This Google account is already linked to a Loop account.',
        409
      );
    }
    throw err;
  }

  const createdRaw = await db.queryOne('SELECT * FROM user_identities WHERE id = ?', [id]);
  if (!createdRaw) {
    throw new Error('Failed to load newly linked Google identity.');
  }
  return toUserIdentityRow(createdRaw);
}

/**
 * Unlinks a Google identity from a Loop user while preventing lockout of the last auth method.
 */
export async function unlinkGoogleIdentityFromUser(
  db: DbAdapter,
  user: UserRow
): Promise<void> {
  const existing = await db.queryOne(
    `SELECT id FROM user_identities WHERE user_id = ? AND provider = 'google'`,
    [user.id]
  );
  if (!existing) {
    throw new IdentityConflictError(
      'identity_not_found',
      'No Google account is currently linked to your Loop profile.',
      404
    );
  }

  if (!user.password_hash) {
    throw new IdentityConflictError(
      'cannot_unlink_last_auth_method',
      'Cannot unlink Google because it is your only sign-in method. Set a password first or contact support.',
      400
    );
  }

  await db.execute(
    `DELETE FROM user_identities WHERE user_id = ? AND provider = 'google'`,
    [user.id]
  );
}
