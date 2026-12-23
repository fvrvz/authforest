# AuthForest v2 Production Readiness & Cutover Checklist

Status: **pre-production** (branch `feat/v2-void-svelte`). Do not deploy, migrate, or modify Cloudflare production resources without explicit approval.

## Verified in local tests (64+ tests passing)

- **OIDC Core 1.0 & Discovery**
  - `GET /.well-known/openid-configuration` advertises endpoints, `code` response type, `authorization_code` + `refresh_token`, `RS256`, `ES256` private-key JWT, `S256` PKCE, `prompt_values_supported: ["none", "login"]`, and `claims_supported` including `org_id`, `org_roles`, `org_groups`, `picture`, and `email_verified`.
  - `GET /.well-known/jwks.json`, `/oauth2/authorize`, `/oauth2/token`, `/oauth2/userinfo`, `/oauth2/revoke`, `/oauth2/logout`.
  - `GET /health` performs a D1 liveness query (`SELECT 1`) with `cache-control: no-store`.
- **Multi-tenant security & isolation**
  - Every admin request revalidates tenant access; `af_organization` cookie is only a selector.
  - Cross-tenant denial tested for clients, roles, groups, group memberships, sessions, and audit logs.
  - SSO session reuse on `/oauth2/authorize` honors `prompt=login` and `prompt=none`.
  - Refresh-token rotation enforces an immutable `family_expires_at` boundary (no sliding extension).
  - Per-organization `session_lifetime_hours` (1–720h) enforced for browser SSO sessions.
- **Admin console & governance**
  - `/admin/overview`, `/admin/clients`, `/admin/users`, `/admin/roles`, `/admin/groups`, `/admin/sessions`, `/admin/audit-logs`, `/admin/authentication-policy`, `/admin/organizations/new`.
  - Full audit instrumentation across all admin mutations (minimal metadata only, no secrets/tokens/JWKs).
  - Login and passkey rate limiting persisted in D1 (`auth_login_rate_limits`).
- **Password reset flow (issue [#31](https://github.com/fvrvz/authforest/issues/31))**
  - `POST /api/v1/users/request-password-reset` (enumeration-safe identical `200` response).
  - `POST /api/v1/users/reset-password` (one-time SHA-256 hashed expiring token, revokes active UI & refresh sessions on success).
  - `/reset-password` UI page powered by Superforms + Valibot.
- **CliCure integration verified against source**
  - CliCure (`apps/web/src/auth/authforest.ts` & `routes/api/profile/identity.ts`) uses pure OIDC + PKCE + ES256 `private_key_jwt` (`/.well-known/openid-configuration`, `openid profile email offline_access profile:write`, `postLogoutRedirectURI: "/login"`) plus `PATCH /api/v1/users/me`. All of these are already implemented in v2.
- **D1 hygiene helper**
  - `cleanupExpiredAuthRecords(nowMs)` in `apps/web/src/lib/server/services/maintenance.ts` prunes expired `authorization_codes`, `revoked_access_tokens`, `ui_sessions`, `passkey_enrollments`, `passkey_challenges`, `client_assertion_jtis`, and `auth_login_rate_limits` in one D1 batch. Wire to a Cloudflare Cron Trigger when deploying.

## Gaps to close before production cutover

1. **Legacy `/api/v1` compatibility routes** (see `COMPATIBILITY_CONTRACTS.md`):
   - Implemented in v2: `PATCH /api/v1/users/me`, `PATCH /api/v1/users/:userId`, `POST /api/v1/users/request-password-reset`, `POST /api/v1/users/reset-password`.
   - Not needed for CliCure (verified against source). Only add remaining legacy `/api/v1/auth/*`, `/api/v1/roles/*`, `/api/v1/oauth2/*` routes if BillEase or another consumer still requires them.
2. **Scheduled D1 cleanup & email delivery** (requires Cloudflare config/approval):
   - Wire `cleanupExpiredAuthRecords()` to a daily Cloudflare Workers Cron Trigger.
   - Wire transactional email delivery for `createPasswordResetToken()` once email provider/secrets are configured.
3. **Production secrets & key continuity** (requires explicit approval):
   - Configure `JWT_SECRET`, RSA signing key (`kid: authforest-key-1` or planned JWKS rollover), and D1 database bindings in Cloudflare.
   - Do not commit production secrets or run remote migrations without approval.
4. **Pre-cutover E2E verification**:
   - Test import of v1 users (bcrypt hashes), roles, OAuth clients, and RSA key material in a disposable D1 database.
   - Run full OIDC login/refresh/userinfo/logout verification against staging CliCure and BillEase.
   - Remember approved cutover policy: invalidate all active v1 access/refresh tokens so users re-authenticate with `token_use: "access"`.

## Local verification commands

```sh
vp -C apps/web run check
vp -C apps/web run test --run
vp -C apps/web run test:worker
vp -C apps/web run lint
```
