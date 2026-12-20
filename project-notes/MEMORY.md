# AuthForest Project Memory

## Approved v2 Direction

- v1 reference is the `develop` branch; do not treat the incomplete feature-branch scaffold as the compatibility source.
- Target a root Vite+ monorepo with `apps/*` and `packages/*`, root Vite+ hooks/config, and SvelteKit 3 + Svelte 5 integrated with Void.
- Use the globally available `vp` CLI for development, checks, builds, linting, formatting, and hooks. Keep framework-specific Vite plugins in `apps/web`.
- Position AuthForest around explainable authentication decisions, verifiable OIDC integrations, and portable identity migration—not generic feature parity. Deliver these after the P0 provider, security, and cutover gates, proving first with CliCure and BillEase.
- Follow Void's SvelteKit guide: `voidPlugin()`, Cloudflare adapter config and platform proxy pointed at `.void-wrangler.jsonc`, and generated Void/SvelteKit types.
- Keep `@sveltejs/kit` declared in `apps/web/package.json`: Void's framework detector reads the Vite app-root manifest, not only the monorepo root manifest. If the framework dependency is only at the root, Void can misclassify the app and dev routes may return 404.
- Use Valibot schemas with `sveltekit-superforms`' Valibot adapter. Keep UI field names independent from legacy wire names where compatibility requires mapping.
- TypeScript 6 with bundler resolution needs explicit `.ts` suffixes in package-import targets for TS modules (for example `#server/*` → `./src/lib/server/*.ts`); retain broad `#lib/*` mapping for assets.
- Void reads local environment values from the root `.env`; secret schema keys must not have credential defaults. Default-admin bootstrap is disabled unless explicit username, email, and password are configured.
- The v1 Go backend uses bcrypt's default cost 10. Verify imported bcrypt hashes before upgrading them to PBKDF2-HMAC-SHA256 at 600,000 iterations; do not assume v1 passwords require resets.
- D1 is authoritative for auth-code consumption, refresh-token families, revoked access-token JTIs, and UI sessions. Hash opaque authorization codes, refresh tokens, and session IDs at rest; make auth-code-plus-refresh creation and refresh rotation atomic.
- The authorize/login action requires explicit approval, exact registered redirect URI membership, S256 PKCE for every client, and preserved OAuth state. The token endpoint authenticates public/confidential clients, atomically consumes authorization codes, and issues scope-filtered RS256 access/ID tokens. Refresh grants rotate opaque hashed tokens; reuse revokes the active family, and refreshes preserve the original `auth_time`.
- Refresh tokens currently use a sliding inactivity lifetime capped by `refresh_token_expiry_hours`; a separate absolute family lifetime is not enforced and must be decided before production.
- Advertise only implemented OIDC capabilities. The current local provider supports `authorization_code`, `refresh_token` with `offline_access`, scope-filtered UserInfo, `/oauth2/revoke`, and GET/POST RP-initiated logout; discovery includes `end_session_endpoint`.
- UserInfo accepts only RS256 access tokens with the configured issuer, `token_use: "access"`, a client-matching audience, and an unrevoked JTI. Always return `sub`; gate profile/email claims by scope and preserve `email_verified: false`.
- `/oauth2/revoke` authenticates the OAuth client, revokes only its owned access-token JTIs or refresh-token families, and returns HTTP 200 without disclosing unknown-token validity; advertise the endpoint only while its handler is available.
- `/oauth2/logout` verifies ID-token hints against the active RS256 key, configured issuer, ID-token purpose, and single-client audience. Redirect only to an exact URI in the dedicated `post_logout_redirect_uris_json` allowlist, echo `state`, clear the hashed UI session and cookie, and require a short-lived session-bound confirmation when the hint is absent. This is local RP-initiated logout only; front-/back-channel logout is not implemented.
- `sveltekit-superforms` v3 is required for this SvelteKit 3 runtime; v2 imports the removed `$app/stores` API. Keep `@sveltejs/kit` excluded from both Vite dependency optimization and SSR optimization so action failures use the same Kit class at runtime.
- Login throttling uses atomic D1 fixed-window counters keyed by HMAC hashes; do not log raw account identifiers or client addresses. Rate limits beyond login and production workload validation are still required.
- Generate and apply local D1 migrations with `vp -C apps/web exec void db generate` and `vp -C apps/web exec void db migrate`; never use a remote flag without explicit approval.
- The initial public UI includes a branded homepage and refreshed OIDC authorize/login/consent screen. Use `@nostyle/svelte` components plus one shared theme/dialog/toast service set per layout; `@nostyle/svelte@0.1.1` has a broken root barrel importing missing `dist/timing.js`, so use direct component imports and the existing Vite alias to `dist/components` until upstream fixes it. Its dependency already provides `@nostyle/core`.
- Apply an explicit saved theme before styles load via `apps/web/static/theme-init.js` to avoid a theme flash; keep `a:not(.btn)` inheritance scoped so NoStyle button text colors retain sufficient contrast.
- NoStyle Svelte named component exports exist in `@nostyle/svelte` declarations, but the root barrel is currently unusable because `DataTable.svelte` imports unpublished `dist/timing.js` (#53). `useToastService` and `useDialogService` are factories that return new stores per call, and there are no shared service hosts/providers in Svelte (#52); keep AuthForest's per-layout service instances and hosts until the package provides these APIs.
- Centralize unexpected route failures in `apps/web/src/hooks.server.ts` and `hooks.client.ts`; log only request IDs, route/path, method, status, and safe error code. Use `GlobalErrorToastBridge` for toast notifications, and keep OIDC protocol errors in their existing protocol-specific response formats.
- Keep the public landing page plain-language and product-focused; put local-preview setup, protocol support, and release readiness on the separate `/docs` route.

## Compatibility and Migration Invariants

- Preserve existing OIDC and `/api/v1/*` paths and JSON contracts; see `COMPATIBILITY_CONTRACTS.md`.
- Preserve stable `sub` values, OAuth client identifiers/secrets, legacy password access, and the active RSA signing key/key ID through cutover.
- Invalidate active v1 JWT access/refresh tokens at cutover; require reauthentication but do not reset user passwords. V2 bearer tokens require `token_use: "access"`.
- The v1 issues #30–#33 are explicit requirements: admin RBAC, working password reset, RP-initiated logout/profile claims, and no password-hash uniqueness.
- Do not rely on eventually-consistent KV for atomic auth-code use, refresh rotation, or immediate token revocation; select D1 conditional writes or Durable Objects for authoritative transitions.
- Keep password-reset tokens and client/password credentials out of logs and responses except where v1 explicitly returns a newly created client secret once.

## Runtime and Security

- Avoid Node filesystem dependencies in Workers. Use WebCrypto/`jose` and Cloudflare bindings.
- D1 holds durable identity/client data. KV is appropriate for cacheable/ephemeral data only where its consistency guarantees are acceptable.
- Production must require explicit issuer, strong signing/JWT secrets, configured bindings, and an intentional admin bootstrap; development defaults must not silently become production credentials.
- Keep scope-gated OIDC claims, exact redirect URI validation, PKCE S256, state/nonce checks, issuer/audience verification, and no-store token responses.

## Verification

- Root validation: `vp run -r check` and `vp run -r build`.
- Worker integration tests run with `vp -C apps/web run test:worker`: the script builds the app, applies migrations to local D1, and verifies discovery, schema, unknown-token revocation, and logout confirmation in local workerd. Keep `*.worker.test.ts` excluded from the normal unit suite; these checks are not a full OIDC contract or production deployment verification.
- SvelteKit Worker tests wrap requests in `withFrameworkRequest(env, ...)` from `void/_env` to provide Void's framework-request context. Recheck this internal helper when upgrading Void.
- Add focused tests for each changed behavior and executable OIDC/API contract tests before cutover.
- Keep this file and `AUTHFOREST_V2_PLAN.md` updated when architecture decisions or migration status change.
