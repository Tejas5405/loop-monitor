/**
 * Deterministic mocked unit & SQLite integration tests for Google Sign-In
 * and explicit account linking.
 *
 * NOTE: These tests use an injected mock verifier and do NOT make live network
 * calls to Google or simulate real Google user sign-in.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';
import { createAccessToken, hashPassword, verifyAccessToken, verifyPassword } from './auth';
import { validateStartupConfig } from './config';
import { generateId, generateWebhookSecret, toUserRow } from './db';
import { createSqliteAdapter } from './db-sqlite';
import {
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
  GoogleAuthError,
  type GoogleTokenPayloadLike,
  validateAuthRequestOrigin,
  verifyGoogleIdToken,
} from './google-auth';
import {
  IdentityConflictError,
  linkGoogleIdentityToUser,
  listUserIdentities,
  resolveOrCreateGoogleUser,
  unlinkGoogleIdentityFromUser,
} from './google-auth-service';

const TEST_CLIENT_ID = '1234567890-testclient.apps.googleusercontent.com';
const NOW_SEC = 1_800_000_000;

function validPayload(overrides: Partial<GoogleTokenPayloadLike> = {}): GoogleTokenPayloadLike {
  return {
    sub: 'google-sub-1001',
    email: 'Engineer@Example.com',
    email_verified: true,
    name: 'Alex Engineer',
    iss: 'https://accounts.google.com',
    aud: TEST_CLIENT_ID,
    exp: NOW_SEC + 3600,
    ...overrides,
  };
}

function makeTempDbPath(name: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'loop-gauth-'));
  return path.join(dir, `${name}.sqlite`);
}

function makeMockReq(headers: Record<string, string | undefined>, protocol = 'https') {
  return {
    protocol,
    header(name: string) {
      return headers[name.toLowerCase()];
    },
  };
}

describe('Google ID token verification (mocked verifier)', () => {
  it('accepts a valid Google ID token with https issuer', async () => {
    const result = await verifyGoogleIdToken('mock-google-id-token', {
      clientId: TEST_CLIENT_ID,
      nowSec: NOW_SEC,
      verifier: async () => validPayload(),
    });

    assert.equal(result.subject, 'google-sub-1001');
    assert.equal(result.email, 'engineer@example.com');
    assert.equal(result.emailVerified, true);
    assert.equal(result.name, 'Alex Engineer');
    assert.equal(result.audience, TEST_CLIENT_ID);
  });

  it('accepts accounts.google.com issuer without protocol prefix', async () => {
    const result = await verifyGoogleIdToken('mock-google-id-token', {
      clientId: TEST_CLIENT_ID,
      nowSec: NOW_SEC,
      verifier: async () => validPayload({ iss: 'accounts.google.com' }),
    });
    assert.equal(result.issuer, 'accounts.google.com');
  });

  it('rejects when Google Client ID is not configured', async () => {
    await assert.rejects(
      () =>
        verifyGoogleIdToken('mock-google-id-token', {
          clientId: null,
          verifier: async () => validPayload(),
        }),
      (err: unknown) => err instanceof GoogleAuthError && err.code === 'google_not_configured' && err.httpStatus === 503
    );
  });

  it('rejects empty or invalid tokens', async () => {
    await assert.rejects(
      () =>
        verifyGoogleIdToken('   ', {
          clientId: TEST_CLIENT_ID,
          verifier: async () => validPayload(),
        }),
      (err: unknown) => err instanceof GoogleAuthError && err.code === 'missing_credential'
    );

    await assert.rejects(
      () =>
        verifyGoogleIdToken('bad-signature', {
          clientId: TEST_CLIENT_ID,
          verifier: async () => {
            throw new Error('Invalid token signature');
          },
        }),
      (err: unknown) => err instanceof GoogleAuthError && err.code === 'invalid_token' && err.httpStatus === 401
    );
  });

  it('rejects wrong audience', async () => {
    await assert.rejects(
      () =>
        verifyGoogleIdToken('wrong-aud', {
          clientId: TEST_CLIENT_ID,
          nowSec: NOW_SEC,
          verifier: async () => validPayload({ aud: 'other-client.apps.googleusercontent.com' }),
        }),
      (err: unknown) => err instanceof GoogleAuthError && err.code === 'audience_mismatch'
    );
  });

  it('rejects expired token', async () => {
    await assert.rejects(
      () =>
        verifyGoogleIdToken('expired-token', {
          clientId: TEST_CLIENT_ID,
          nowSec: NOW_SEC,
          verifier: async () => validPayload({ exp: NOW_SEC - 10 }),
        }),
      (err: unknown) => err instanceof GoogleAuthError && err.code === 'token_expired'
    );
  });

  it('rejects invalid issuer', async () => {
    await assert.rejects(
      () =>
        verifyGoogleIdToken('wrong-iss', {
          clientId: TEST_CLIENT_ID,
          nowSec: NOW_SEC,
          verifier: async () => validPayload({ iss: 'https://evil.example.com' }),
        }),
      (err: unknown) => err instanceof GoogleAuthError && err.code === 'invalid_issuer'
    );
  });

  it('rejects missing subject claim', async () => {
    await assert.rejects(
      () =>
        verifyGoogleIdToken('no-sub', {
          clientId: TEST_CLIENT_ID,
          nowSec: NOW_SEC,
          verifier: async () => validPayload({ sub: '' }),
        }),
      (err: unknown) => err instanceof GoogleAuthError && err.code === 'missing_subject'
    );
  });

  it('rejects unverified email', async () => {
    await assert.rejects(
      () =>
        verifyGoogleIdToken('unverified', {
          clientId: TEST_CLIENT_ID,
          nowSec: NOW_SEC,
          verifier: async () => validPayload({ email_verified: false }),
        }),
      (err: unknown) => err instanceof GoogleAuthError && err.code === 'email_unverified' && err.httpStatus === 403
    );
  });

  it('verifies nonce when expectedNonce is supplied', async () => {
    await assert.rejects(
      () =>
        verifyGoogleIdToken('bad-nonce', {
          clientId: TEST_CLIENT_ID,
          nowSec: NOW_SEC,
          expectedNonce: 'expected-123',
          verifier: async () => validPayload({ nonce: 'wrong-456' }),
        }),
      (err: unknown) => err instanceof GoogleAuthError && err.code === 'nonce_mismatch'
    );

    const ok = await verifyGoogleIdToken('good-nonce', {
      clientId: TEST_CLIENT_ID,
      nowSec: NOW_SEC,
      expectedNonce: 'expected-123',
      verifier: async () => validPayload({ nonce: 'expected-123' }),
    });
    assert.equal(ok.nonce, 'expected-123');
  });
});

describe('Auth CSRF & origin validation', () => {
  it('requires X-Requested-With: Loop header', () => {
    const req = makeMockReq({ host: 'loop.example.com', origin: 'https://loop.example.com' });
    const res = validateAuthRequestOrigin(req, []);
    assert.equal(res.ok, false);
  });

  it('allows same-origin requests with valid CSRF header', () => {
    const req = makeMockReq({
      host: 'loop.example.com',
      origin: 'https://loop.example.com',
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    });
    assert.deepEqual(validateAuthRequestOrigin(req, []), { ok: true });
  });

  it('allows explicitly allowlisted origins with valid CSRF header', () => {
    const req = makeMockReq({
      host: 'api.loop.example.com',
      origin: 'https://app.loop.example.com',
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    });
    assert.deepEqual(validateAuthRequestOrigin(req, ['https://app.loop.example.com']), { ok: true });
  });

  it('blocks unauthorized origins and cross-site fetch metadata', () => {
    const badOrigin = makeMockReq({
      host: 'loop.example.com',
      origin: 'https://attacker.example.com',
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    });
    assert.equal(validateAuthRequestOrigin(badOrigin, []).ok, false);

    const crossSite = makeMockReq({
      host: 'loop.example.com',
      'sec-fetch-site': 'cross-site',
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    });
    assert.equal(validateAuthRequestOrigin(crossSite, []).ok, false);
  });
});

describe('Google identity resolution, conflict protection, and explicit linking', () => {
  it('creates a new Google-only user with NULL password_hash and signs back in on repeat Google auth', async () => {
    const dbPath = makeTempDbPath('new-google-user');
    const db = createSqliteAdapter(dbPath);
    try {
      const verified = await verifyGoogleIdToken('tok', {
        clientId: TEST_CLIENT_ID,
        nowSec: NOW_SEC,
        verifier: async () => validPayload({ sub: 'sub-new-1', email: 'new@example.com', name: 'New Dev' }),
      });

      const first = await resolveOrCreateGoogleUser(db, verified);
      assert.equal(first.created, true);
      assert.equal(first.user.email, 'new@example.com');
      assert.equal(first.user.password_hash, null);
      assert.equal(verifyPassword('anything', first.user.password_hash), false);

      // Issue normal Loop session JWT (never reuse Google ID token)
      const { token } = createAccessToken(
        { id: first.user.id, email: first.user.email, role: first.user.role },
        'test-secret-for-unit-tests-123456',
        3600,
        NOW_SEC
      );
      assert.notEqual(token, 'tok');
      assert.equal(verifyAccessToken(token, 'test-secret-for-unit-tests-123456', NOW_SEC)?.sub, first.user.id);

      // Second sign-in with same sub resolves to same user without duplication
      const second = await resolveOrCreateGoogleUser(db, verified);
      assert.equal(second.created, false);
      assert.equal(second.user.id, first.user.id);

      // Cannot unlink Google when no password exists
      await assert.rejects(
        () => unlinkGoogleIdentityFromUser(db, first.user),
        (err: unknown) => err instanceof IdentityConflictError && err.code === 'cannot_unlink_last_auth_method' && err.statusCode === 400
      );
    } finally {
      await db.close();
      fs.rmSync(path.dirname(dbPath), { recursive: true, force: true });
    }
  });

  it('refuses auto-merge when Google email matches an existing password account', async () => {
    const dbPath = makeTempDbPath('no-automerge');
    const db = createSqliteAdapter(dbPath);
    try {
      const userId = generateId();
      await db.execute(
        `INSERT INTO users
          (id, email, full_name, password_hash, role, status_page_slug, status_page_title,
           webhook_secret, monitor_quota, created_at)
         VALUES (?, ?, ?, ?, 'user', ?, ?, ?, 25, ?)`,
        [
          userId,
          'existing@example.com',
          'Existing User',
          hashPassword('StrongPassword123!'),
          'existing-user',
          'Existing Status',
          generateWebhookSecret(),
          Date.now(),
        ]
      );

      const verified = await verifyGoogleIdToken('tok', {
        clientId: TEST_CLIENT_ID,
        nowSec: NOW_SEC,
        verifier: async () => validPayload({ sub: 'sub-conflict-1', email: 'existing@example.com' }),
      });

      await assert.rejects(
        () => resolveOrCreateGoogleUser(db, verified),
        (err: unknown) => err instanceof IdentityConflictError && err.code === 'email_already_registered' && err.statusCode === 409
      );

      const identities = await listUserIdentities(db, userId);
      assert.equal(identities.length, 0);
    } finally {
      await db.close();
      fs.rmSync(path.dirname(dbPath), { recursive: true, force: true });
    }
  });

  it('supports explicit linking, rejects cross-account takeover, and allows unlinking when password exists', async () => {
    const dbPath = makeTempDbPath('link-unlink');
    const db = createSqliteAdapter(dbPath);
    try {
      const userAId = generateId();
      const userBId = generateId();
      for (const [id, email, slug] of [
        [userAId, 'user-a@example.com', 'user-a'],
        [userBId, 'user-b@example.com', 'user-b'],
      ]) {
        await db.execute(
          `INSERT INTO users
            (id, email, full_name, password_hash, role, status_page_slug, status_page_title,
             webhook_secret, monitor_quota, created_at)
           VALUES (?, ?, ?, ?, 'user', ?, ?, ?, 25, ?)`,
          [id, email, slug, hashPassword('StrongPassword123!'), slug, `${slug} Status`, generateWebhookSecret(), Date.now()]
        );
      }

      const userA = toUserRow((await db.queryOne('SELECT * FROM users WHERE id = ?', [userAId]))!);
      const userB = toUserRow((await db.queryOne('SELECT * FROM users WHERE id = ?', [userBId]))!);

      const verified = await verifyGoogleIdToken('tok', {
        clientId: TEST_CLIENT_ID,
        nowSec: NOW_SEC,
        verifier: async () => validPayload({ sub: 'sub-link-1', email: 'user-a@example.com' }),
      });

      // Link to User A succeeds
      const linked = await linkGoogleIdentityToUser(db, userA, verified);
      assert.equal(linked.user_id, userA.id);
      assert.equal(linked.provider, 'google');

      // Linking same Google identity to User A again fails 409
      await assert.rejects(
        () => linkGoogleIdentityToUser(db, userA, verified),
        (err: unknown) => err instanceof IdentityConflictError && err.code === 'already_linked' && err.statusCode === 409
      );

      // Linking same Google identity to User B fails 409
      await assert.rejects(
        () => linkGoogleIdentityToUser(db, userB, verified),
        (err: unknown) => err instanceof IdentityConflictError && err.code === 'linked_to_another_user' && err.statusCode === 409
      );

      // Unlinking succeeds because User A has a password_hash
      await unlinkGoogleIdentityFromUser(db, userA);
      assert.equal((await listUserIdentities(db, userA.id)).length, 0);
    } finally {
      await db.close();
      fs.rmSync(path.dirname(dbPath), { recursive: true, force: true });
    }
  });
});

describe('SQLite legacy migration & startup config validation', () => {
  it('migrates legacy NOT NULL password_hash SQLite table without losing rows', async () => {
    const dbPath = makeTempDbPath('legacy-migration');
    const legacy = new DatabaseSync(dbPath);
    const existingId = generateId();
    legacy.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        status_page_slug TEXT NOT NULL UNIQUE,
        status_page_title TEXT NOT NULL,
        webhook_secret TEXT NOT NULL,
        monitor_quota INTEGER NOT NULL DEFAULT 25,
        created_at INTEGER NOT NULL
      );
    `);
    legacy
      .prepare(
        `INSERT INTO users (id, email, full_name, password_hash, role, status_page_slug, status_page_title, webhook_secret, monitor_quota, created_at)
         VALUES (?, ?, ?, ?, 'user', ?, ?, ?, 25, ?)`
      )
      .run(
        existingId,
        'legacy@example.com',
        'Legacy User',
        hashPassword('LegacyPass123!'),
        'legacy-user',
        'Legacy Status',
        generateWebhookSecret(),
        Date.now()
      );
    legacy.close();

    const migrated = createSqliteAdapter(dbPath);
    try {
      const preserved = await migrated.queryOne('SELECT * FROM users WHERE id = ?', [existingId]);
      assert.ok(preserved);
      assert.equal(String(preserved.email), 'legacy@example.com');

      const verified = await verifyGoogleIdToken('tok', {
        clientId: TEST_CLIENT_ID,
        nowSec: NOW_SEC,
        verifier: async () => validPayload({ sub: 'sub-after-mig', email: 'after@example.com' }),
      });
      const created = await resolveOrCreateGoogleUser(migrated, verified);
      assert.equal(created.user.password_hash, null);
    } finally {
      await migrated.close();
      fs.rmSync(path.dirname(dbPath), { recursive: true, force: true });
    }
  });

  it('rejects placeholder GOOGLE_CLIENT_ID in production mode', () => {
    assert.throws(
      () =>
        validateStartupConfig({
          NODE_ENV: 'production',
          DATABASE_URL: 'postgresql://loop:strongpassword@db:5432/loop_monitor',
          JWT_SECRET: 'a-very-strong-production-secret-at-least-32-chars',
          GOOGLE_CLIENT_ID: 'your-google-client-id.apps.googleusercontent.com',
        }),
      /placeholder/i
    );
  });
});
