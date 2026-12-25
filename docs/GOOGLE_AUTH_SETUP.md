# Google Sign-In Setup Guide — Loop (`loop-monitor`)

Loop uses the modern **Google Identity Services (GIS)** ID-token flow with server-side signature verification via `google-auth-library`.

- **No legacy `gapi.auth2` library** is used.
- **No `GOOGLE_CLIENT_SECRET` is required or used** because Loop verifies Google-signed ID tokens directly against Google's public keys instead of exchanging authorization codes for long-lived Google API tokens.
- **Only minimal identity scopes** (`openid`, `email`, `profile`) are requested by GIS automatically.
- **Google ID tokens are never stored as Loop session tokens.** After verifying the ID token, Loop issues its own short-lived HS256 JWT session token.

---

## 1. Create a Google OAuth 2.0 Web Client

1. Open Google Cloud Console Auth Clients:
   <https://console.cloud.google.com/auth/clients>
2. Select (or create) your Google Cloud project.
3. Under **Google Auth platform**:
   - Configure **Branding** (app name: `Loop`, support email, developer contact).
   - Under **Audience**, choose **External** (or **Internal** for Google Workspace-only teams).
   - Under **Data Access**, ensure only basic identity scopes (`openid`, `email`, `profile`) are enabled. No sensitive Workspace scopes are required.
4. Go to **Clients** → **Create client**:
   - Application type: **Web application**
   - Name: `Loop Web Client` (or separate clients for local dev and production)

---

## 2. Configure Authorized JavaScript Origins

Add the exact origins where Loop is served (protocol + domain + optional port, **no trailing slash**, **no paths**, **no wildcards**):

### Local Development
- `http://localhost:3000`
- `http://127.0.0.1:3000`

### Production
- `https://loop.your-domain.com` (replace with your real HTTPS domain)

> **Important:** Because Loop uses the GIS ID-token popup/button flow (`ux_mode: 'popup'`), you do **not** need a server-side OAuth redirect URI or client secret.

---

## 3. Configure Environment Variables

Copy the generated **Client ID** (it ends with `.apps.googleusercontent.com`) into your environment configuration:

```env
# Server-side verification & runtime config endpoint (GET /api/auth/google/config)
GOOGLE_CLIENT_ID=<your-web-client-id>.apps.googleusercontent.com

# Optional build-time fallback only if your frontend is deployed on a separate origin
VITE_GOOGLE_CLIENT_ID=<your-web-client-id>.apps.googleusercontent.com
```

### Runtime Behavior
- **Docker / Node.js:** Setting `GOOGLE_CLIENT_ID` at runtime is enough. The frontend reads `GET /api/auth/google/config` automatically without needing a frontend rebuild.
- **Unconfigured state:** When `GOOGLE_CLIENT_ID` is unset, Loop remains fully functional with email/password authentication and displays a clear configuration notice in place of the Google button.
- **Production safety:** Placeholder values (such as `your-google-client-id...`) cause startup validation to fail in `NODE_ENV=production`.

---

## 4. Test Users & Publishing Status

While your OAuth consent screen is in **Testing** mode:
- Only email addresses explicitly added under **Audience → Test users** can complete Google Sign-In.
- When you are ready for general availability, publish the app from **Audience → Publish app** (basic `openid`, `email`, and `profile` scopes generally do not require restricted-scope verification).

---

## 5. Security & Account Linking Model

- Loop identifies Google users strictly by Google's immutable `sub` claim inside the verified ID token — never by trusting browser-supplied emails or user IDs.
- Loop requires `email_verified === true` and checks signature, `iss`, `aud`, and `exp` on every request.
- **No automatic account merging:** If a Google account email matches an existing password-based Loop account, sign-in returns `409 Conflict` with instructions to sign in using your password and explicitly link Google under **Settings → Connected sign-in methods**.
- **Lockout prevention:** A Google-only account (no password set) cannot unlink Google until another authentication method exists.
- **CSRF protection:** State-changing Google auth and account-linking requests require both origin validation (`Origin` / `ALLOWED_ORIGINS`) and the `X-Requested-With: Loop` header.

---

## 6. Database Migration

Apply the additive migration before enabling Google Sign-In on PostgreSQL:

```bash
npm run migrate
```

This runs `migrations/003_user_identities.sql`, which:
1. Makes `users.password_hash` nullable (so Google-only users never store fake passwords).
2. Creates the `user_identities` table with a unique `(provider, provider_subject)` constraint and cascading FK to `users(id)`.

SQLite development/test databases apply the equivalent non-destructive upgrade automatically at startup, preserving all existing rows.
