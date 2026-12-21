# AuthForest v2 Migration Plan

**Status:** In progress and not production-ready. The current branch is `feat/v2-void-svelte`; tenant foundation/authorization, the tenant overview, and supported organization authentication-policy controls are pushed. Broader v1 API coverage, groups and organization provisioning, SSO session reuse, cutover tooling, and production readiness remain incomplete.
**v1 source of truth:** `develop` (verified at `7ba5184e50843cbae4507c3d5f612caaf6acdf41` during this audit).
**Target:** A single Cloudflare Worker application using Vite+ monorepo tooling, Void, SvelteKit 3, Svelte 5, D1/Drizzle, Valibot, and Superforms.
**Verified integration slice:** CliCure requests `profile:write` and `offline_access`; `PATCH /api/v1/users/me` accepts only a verified OIDC access token with that scope, resolves its subject to the same AuthForest user, and reuses the profile update service. CliCure name changes are applied upstream before local Better Auth synchronization. This does not complete the general profile/image API or the full v1 management API.

## Current Admin Console Work

The user wants the console delivered as small, maintainable slices: complete and push each slice before beginning the next. Do not deploy or change Cloudflare production resources without explicit approval. Omit the Copilot co-author trailer from every commit.

### Pushed slices

- `3ae3531` — multi-tenant identity foundation: organizations, memberships, tenant roles, client mappings, policies, audit storage, and platform-admin records.
- `730ce0a` — tenant-scoped authorization: organization selection and request-time authorization; scoped admin client/user operations; tenant-aware OIDC authorization, code exchange, refresh, UserInfo, token claims, and logout.
- `9a90f62` — organization overview: one aggregate query for tenant-scoped member/application/role counts; organization selection and single-organization login land on the overview.
- `e3dfd03` — tenant authentication policies: password/passkey allowance and verified-email requirement are configurable and enforced on OAuth authorization. MFA is explicitly unavailable and fails closed if its DB flag is set.

### Important behavior and guardrails

- The `af_organization` cookie is only a tenant selector. Every admin request revalidates the selected tenant against platform-admin access or active organization-admin membership.
- A client is mapped to exactly one organization. Cross-tenant client/user administration and OIDC grants are denied.
- Effective password/passkey sign-in requires both the client setting and organization policy to allow it. `requireVerifiedEmail` is checked before authorization-code issuance.
- Do not expose `session_lifetime_hours` yet. The OAuth authorize flow creates an `af_session` but does not reuse it on subsequent OAuth authorization requests; refresh-token families currently have sliding expiry. Define and test SSO/session reuse and absolute token-family semantics before presenting a tenant-wide session-lifetime setting.
- No Cloudflare production migration, resource change, or deployment has been run. Keep `apps/.web-stage/` untouched; it is a separate untracked snapshot.

### Remaining console and identity-provider work

1. Complete groups and organization provisioning/management in the tenant admin console.
2. Add tenant-scoped session revocation and audit events, with bounded pagination, data minimization, and D1-aware retention.
3. Implement upstream OIDC federation.
4. Implement a tenant-scoped SAML identity provider.
5. Implement inbound SCIM 2.0 provisioning.
6. Validate all changes with focused tests, `vp -C apps/web run check`, Worker integration tests, and lint; push each coherent slice.

Latest validation after the policy slice: `vp -C apps/web run check` passed with 0 diagnostics; `vp -C apps/web run test:worker` passed 15 tests across four files and built the app; lint passed with one existing warning in untouched `src/lib/server/passkeys.ts:132`. The last unit suite result was 40 tests across nine files and was not rerun for the latest admin slices.

## Goals and Invariants

- Preserve the v1 OIDC and `/api/v1/*` wire contracts for CliCure, BillEase, the admin UI, and other existing clients.
- Use SvelteKit route modules, server loads/actions, and `@sveltejs/adapter-cloudflare`; Void integrates through `voidPlugin()`.
- Use Valibot schemas shared by SvelteKit server handlers and Superforms forms.
- Return JSON with the standard `Response.json(body, init)` API; SvelteKit's imported `json` helper is deprecated.
- Keep Vite+ configuration and hooks at the monorepo root. Use the globally available `vp` CLI for project tasks.
- Preserve existing user subjects, OAuth client IDs/secrets, password access, and signing-key continuity during the data cutover.
- Invalidate all active v1 JWT access/refresh tokens at cutover; users sign in again without resetting passwords. New bearer tokens require an explicit `token_use: "access"` claim, so legacy tokens without it are rejected even if their signing key is retained.
- Treat authorization-code consumption, refresh rotation, and logout revocation as consistency-sensitive operations. KV may cache data but must not be the sole source of atomic consumption or immediate revocation.
- Do not ship development credentials, default secrets, or development-only admin seeding to production.

## Architecture

| Area | v1 on `develop` | v2 target |
| --- | --- | --- |
| Runtime | Go/Gin service and SvelteKit frontend | SvelteKit 3 + Svelte 5 on Cloudflare Workers |
| Platform integration | Docker, PostgreSQL | Void resources, D1/Drizzle, Cloudflare bindings |
| Validation/forms | Go DTO validation and frontend forms | Shared Valibot schemas + SvelteKit Superforms |
| Signing | RS256 key file; stable key ID `authforest-key-1` | WebCrypto/`jose`, imported/migrated JWK and an explicit rotation plan |
| Passwords | bcrypt hashes | Worker-compatible legacy bcrypt verification and gradual rehash or an explicitly approved reset strategy |
| Tooling | Go modules and pnpm frontend | Root Vite+ workspace/hooks; SvelteKit app configuration remains app-local |

Use the [Void SvelteKit integration guide](https://void.cloud/integrations/frameworks/sveltekit) as the configuration source. The Cloudflare adapter and `platformProxy` must point at `.void-wrangler.jsonc`; use SvelteKit's `src/routes` layout rather than a separate Pages abstraction.

## Product Direction and Differentiation

**Positioning:** Portable, observable identity infrastructure for SaaS teams: prove integrations work, understand authentication decisions, and keep control of identity data.

AuthForest should not compete as a generic login widget or a checklist clone. Its differentiators should be:

1. **Auth Decision Timeline:** Explain each login/token decision with redacted reason codes, protocol-step outcomes, and a correlation ID. Never log passwords, raw tokens, client secrets, or PKCE verifiers.
2. **OIDC Integration Lab:** Provide repeatable discovery, JWKS, PKCE, claim, and relying-party checks through a test client and CLI/CI command. Validate against CliCure and BillEase first; use the OpenID Foundation conformance suite before claiming interoperability.
3. **Migration and Portability Workbench:** Offer dry-run import/export, explicit field mapping, conflict reports, preserved subject IDs, checksums, and rehearsed rollback. Build the v1 migration path first; add other-provider importers only after customer validation.
4. **Safe identity changes:** Version policies and client configuration, preview changes against test flows, stage rollouts, and support rollback and overlapping signing-key rotation.
5. **Tenant-aware B2B identity:** Consider organization-scoped policy, SAML/OIDC federation, and SCIM after the core and first customer integrations are reliable.

Sequence: complete the P0 provider/security/cutover gates first. Then deliver the Integration Lab, Decision Timeline, and migration/portability workbench as the initial market differentiators. Treat B2B federation as a later validated expansion. Passkeys and MFA remain important security capabilities, but are not the positioning by themselves. Do not market AI-based risk decisions or compliance certification without validated controls and evidence.

## Work Phases

### 0. Repository Foundation

- Establish root Vite+ configuration, workspace scripts, and hooks (`prepare: vp config`).
- Remove routine Bun invocations from documented project tasks; use `vp` commands.
- Align `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, README, and project memory with the approved stack.
- Replace obsolete Go/Docker/GitHub Pages CI paths with checks for the new workspace.

### 1. v1 Contract Inventory

- Record all legacy endpoints, methods, request fields, response wrappers/statuses, OIDC claims, and authentication requirements.
- Add contract tests before replacing behavior.
- Include these existing v1 issues as acceptance requirements:
  - [#30 — enforce admin role RBAC](https://github.com/fvrvz/authforest/issues/30)
  - [#31 — implement password-reset route and flow](https://github.com/fvrvz/authforest/issues/31)
  - [#32 — add RP-initiated logout and OIDC profile claims](https://github.com/fvrvz/authforest/issues/32)
  - [#33 — remove password-hash uniqueness assumption](https://github.com/fvrvz/authforest/issues/33)

### 2. Data and Cutover Design

- Define a repeatable PostgreSQL-to-D1 import for users, roles, user-role links, OAuth clients, refresh tokens, and reset-token state.
- Preserve stable user/client identifiers and map legacy fields without changing v1 API serialization.
- Support legacy bcrypt user and confidential-client hashes until migration is complete; define safe rehashing and failure behavior.
- Preserve the active RSA key and key ID, or document a staged rollover that keeps existing consumers valid.
- Invalidate v1 access and refresh tokens at cutover because their formats do not reliably distinguish token purpose; preserve user records, stable subjects, client credentials, password hashes, and signing-key continuity, but require users to authenticate again.
- Use atomic D1/DO state transitions for authorization-code use, refresh rotation, and revocation where required.
- Define backup, rollback, and cutover checks before production data is moved.

### 3. OIDC and Authentication Core

- Implement Discovery, JWKS, authorize/login/consent, token exchange, PKCE S256, UserInfo, refresh rotation, token revocation, and RP-initiated logout. These flows are implemented locally, but the Worker suite only provides partial evidence for revocation and logout (unknown-token revocation and no-hint logout confirmation); full authenticated and end-to-end flow coverage remains open.
- Preserve issuer, audience, nonce, auth time, redirect URI validation, `Cache-Control: no-store`, and scope-gated claims.
- Keep legacy `/api/v1/auth/login`, `/logout`, and `/refresh` behavior compatible.

### 4. REST APIs

- Implement health, registration, user management, roles, OAuth client registry/statistics, and password reset. The first user-management slice now provides `PATCH /api/v1/users/:userId` with self/admin authorization, legacy profile fields and response wrapper, and email-verification reset after an email change. User list/detail/delete, admin-specific updates, and the other APIs remain outstanding.
- Apply admin RBAC to administrative APIs; keep public self-registration and reset flows deliberately scoped.
- Preserve legacy request/response field names and response wrappers while allowing newer UI-only form schemas.

### 5. SvelteKit UI

- [x] Deliver a responsive, user-facing homepage, a separate local-preview documentation page, and refreshed OIDC authorization/login/consent UI with shared NoStyle theme/dialog/toast services.
- [x] Add reusable application errors, server/client SvelteKit error hooks, a safe branded error page, and toast notifications for unexpected page failures without changing OIDC protocol error responses.
- [ ] Build standalone login, registration, reset-password, and callback routes.
- [x] Build tenant selection, scoped application/client and people/role administration, an organization overview, and supported authentication-policy controls.
- [ ] Add group management and organization provisioning. Tenant-wide session lifetime remains unavailable until SSO session/token expiry behavior is implemented.
- Use Valibot + Superforms server validation/actions and reusable Svelte 5 components.
- Ensure session cookies, CSRF/origin handling, error states, and accessibility are verified as part of each form.

### 6. Consumer Validation and Cutover

- Run OIDC contract tests for discovery, PKCE, tokens, JWKS verification, UserInfo, refresh rotation, and logout.
- The local CliCure issuer/client configuration and exact callback/logout allowlists are now provisioned for ports 5173/5174. Manually exercise discovery, login, profile, and RP-initiated sign-out using an existing AuthForest account or an explicitly configured local bootstrap account; verify any refresh behavior the consumer uses. Exercise BillEase's OIDC validation separately.
- Verify production bindings/secrets, deployment workflow, data import, and rollback before changing the issuer.

## Current Known Baseline

- `apps/web` remains incomplete, but now includes a responsive product homepage, `/docs`, refreshed OIDC authorization/consent UI, shared NoStyle theme/dialog/toast services, reusable errors/hooks, and a tenant-aware admin console. The console includes organization selection, tenant-scoped applications and people/roles, an organization overview, and supported authentication-policy controls. Group management, organization provisioning, standalone login/registration/reset/callback flows, and full accessibility verification remain outstanding. OIDC discovery, JWKS, authorize, code exchange, refresh rotation/reuse handling, UserInfo, revocation, and logout exist locally; CliCure and BillEase end-to-end flows and broader negative/concurrency tests remain unverified. `PATCH /api/v1/users/:userId` is the first management endpoint; broader v1 APIs and PostgreSQL import/cutover remain outstanding. Latest admin-slice validation passes `vp -C apps/web run check` with 0 diagnostics and 15 Worker tests across four files; lint has one existing warning in untouched `src/lib/server/passkeys.ts:132`. Generated D1 migrations are local only.
- `@nostyle/svelte@0.1.1` has a broken root barrel that imports an unpublished `dist/timing.js`; use direct component imports and the existing Vite alias to `dist/components` until an upstream release fixes it (reported in [NoStyle issue #53](https://github.com/fvrvz/nostyle-css/issues/53)). The package already brings in `@nostyle/core`; its `useToastService`/`useDialogService` wrappers create fresh instances and it has no service provider/hosts, so AuthForest shares one service set and renders its own hosts per layout (reported in [NoStyle issue #52](https://github.com/fvrvz/nostyle-css/issues/52)). `theme-init.js` applies an explicit saved theme before styles render.
- Root Vite+ config, the `vp` workspace scripts, Vite+ hook dispatcher, Valibot schemas, and the Void-documented adapter config are now in place.
- The package import map uses explicit `.ts` targets for TS modules; without them TypeScript 6's bundler resolution reported unresolved `#server/*` imports.
- `sveltekit-superforms` is on v3 for SvelteKit 3 compatibility. Vite SSR dependency optimization excludes `@sveltejs/kit` to avoid duplicate Kit action-failure classes; without that exclusion, form-action failures are not recognized by the SSR runtime.
- The end-to-end Worker contract verifies OIDC token behavior and profile API authorization. Current added admin coverage verifies tenant-isolated overview counts, policy saves, policy-gated password/passkey login, and verified-email enforcement. Latest checks pass `vp -C apps/web run check` and 15 Worker tests across four files; the last known unit result (40 tests across nine files) was not rerun in the latest admin slices. Worker tests use local D1 and `remoteBindings: false`; they do not prove production deployment, full OIDC conformance, or end-to-end relying-party behavior.
- Consumer audit (local configuration provisioned; authorization form verified, full CliCure flow pending): Better Auth 1.7.30 uses discovery, `openid profile email`, PKCE, and the discovered end-session endpoint. CliCure is pinned to port 5174 and its ignored local env points to AuthForest at `http://localhost:5173`. AuthForest's development-only seed provisions confidential client `clicure-local-dev` with exact callback `http://localhost:5174/api/auth/callback/authforest` and post-logout URI `http://localhost:5174/login`; a generated secret is held only in the two ignored local env files. CliCure's sign-out action suppresses Better Auth's automatic redirect and follows the provider logout URL; its provider config now sets `/login` as the post-logout return URI. The initial Svelte hydration failure was caused by stale Vite optimized dependencies (`504 Outdated Optimize Dep`); restarting with `vp -C apps/web dev --force` fixed it. Vite then lazily optimized auth-route SSR dependencies and returned one 500 before the reload; these dependencies are now included in `apps/web/vite.config.ts`. A fresh CliCure sign-in reached and rendered AuthForest's login/consent form. For current local testing, ignored `apps/web/.env` enables bootstrap user `localadmin` at `localadmin@authforest.test`; its generated password is only in that ignored file. Credentials were not entered; full login/profile/sign-out remain untested, and no default username/password is provisioned.
- The authorize page creates the `af_session` cookie after login, but its load/action path does not read or reuse an existing AuthForest UI session. SSO across authorization requests is not implemented yet; add and test session reuse while preserving per-client consent requirements. Do not expose tenant-wide session lifetime until session reuse and refresh-family expiry semantics are implemented together.
- Password verification now accepts v1 Go bcrypt hashes (default cost 10) and PBKDF2 hashes; new hashes use PBKDF2-HMAC-SHA256 at 600,000 iterations, while older hashes retain their encoded work factor. Rehashing on a successful legacy login is not yet connected to an auth service.
- The source-code JWT secret default and fixed bootstrap-admin credentials have been removed. `JWT_SECRET` is required; admin seeding is opt-in and requires explicit bootstrap credentials.
- D1 stores hashed authorization codes, refresh tokens, and UI sessions plus revoked access-token JTIs. The token endpoint validates confidential/public client authentication, registered redirect URI, S256 PKCE, scopes, one-time code use, and issues RS256 access/ID tokens. Refresh-token creation is atomic with code consumption; rotation is a D1 batch, replay revokes the active family, and refreshes preserve the original authentication time. UserInfo validates RS256 access tokens and JTI revocation, then returns scope-gated profile/email claims. `/oauth2/revoke` authenticates the client and revokes owned access-token JTIs or refresh-token families while returning a validity-neutral success response for unknown tokens. `/oauth2/logout` supports GET/POST, verifies ID-token hints, requires a CSRF-bound confirmation when no hint is supplied, clears the UI session, and redirects only to the client’s exact-match `post_logout_redirect_uris_json` allowlist while returning `state`. It does not notify other relying parties through front-/back-channel logout. Login limiter keys are HMAC-hashed with `JWT_SECRET`; production abuse budgets, scheduled cleanup, and load/concurrency validation remain pending. KV remains only for development signing-key storage; production key continuity and PostgreSQL import remain pending.
- Refresh-token expiry currently slides on rotation up to the configured per-token maximum; an absolute family lifetime and compatibility with v1 refresh expiry behavior remain product/security decisions before launch.
- Void generated the initial schema migration and it applied successfully to the local D1 database. This creates schema only; it does not import v1 PostgreSQL data or authorize a remote migration.
- The root README identifies the migration as incomplete and documents required local environment setup. CI now runs the Vite+ workspace checks; v1 Go/pnpm/Docker/Pages workflows have been removed or updated. No deployment workflow is enabled before OIDC and cutover checks are complete.
- The `.web-stage` directory is a separate stale implementation snapshot and is not the SvelteKit app source.

## Production Release Gates

AuthForest is not production-ready until every P0 gate below is implemented and verified in a production-like environment. A successful build or the initial local authorization-flow smoke test is not a readiness signal.

| Priority | Release gate | Evidence required |
| --- | --- | --- |
| P0 | Complete provider and management features | Discovery/JWKS, authorization login/consent, authorization-code exchange, refresh-token rotation/reuse handling, UserInfo, revocation, and RP-initiated logout exist locally. Worker-runtime coverage now includes PKCE, JWKS/ID-token verification, UserInfo, replay, refresh rotation/reuse, authenticated revocation, and exact logout redirects; finish negative scope/concurrency cases and consumer validation. Implement password reset, all `/api/v1/*` endpoints, and the complete SvelteKit public/admin UI. |
| P0 | Enforce token and session boundaries | Validate issuer, audience, expiry, token use, scopes, client authentication, redirect URIs, cookie flags, origin/CSRF checks, and admin RBAC. Add negative tests for token confusion and cross-site requests. The approved cutover policy is to invalidate all v1 access/refresh tokens and require reauthentication while preserving users, passwords, client identifiers/secrets, and signing-key continuity; new bearer tokens require `token_use: "access"`. |
| P0 | Complete data/key cutover | Build a repeatable, idempotent PostgreSQL-to-D1 import; preserve user/client IDs and bcrypt hashes; import the real signing key with its legacy `kid`; verify counts/checksums; exercise backup and rollback. |
| P0 | Make state transitions atomic | Test one-time code consumption, refresh rotation/reuse rejection, logout revocation, and password-reset token use against local D1 under concurrency; add expiry cleanup. Do not rely on KV for authoritative auth state. |
| P0 | Configure production resources and secrets | Replace local D1/KV IDs and localhost defaults with production bindings, canonical issuer, explicit CORS/callback allowlists, production `JWT_SECRET`, signing-key secret, and email-provider credentials. No deployment workflow is currently enabled. |
| P0 | Protect public auth endpoints | D1-backed per-account/per-address login throttling is implemented locally. Add abuse controls for registration, token, and reset flows; validate limiter cost, cleanup, and operational thresholds in a production-like workload. Make reset responses enumeration-safe and test delivery/expiry/one-time use. Benchmark bcrypt/PBKDF2 in the deployed Worker runtime and set a CPU budget/plan that supports the chosen work factors. |
| P0 | Establish release verification | A local Worker-runtime harness now passes eight tests across smoke, OIDC, and profile API contract files; finish negative scope/concurrency cases, test CliCure and BillEase login/profile/refresh/sign-out/JWKS verification, and validate data restore and cutover/rollback before switching traffic. |
| P1 | Operate the service safely | Enable structured, redacted logs and traces; define alerting, retention, D1 cleanup/backup procedures, key/client-secret rotation, incident response, and an owner for production changes. |
| P1 | Meet product quality expectations | Complete accessible Superforms-based screens, error/loading states, responsive layouts, documentation, and performance/load testing at expected user and token volumes. |

## Production-Readiness Execution Plan

Treat these as ordered work packages with evidence-based exit criteria. A checkbox is complete only when its tests, operational evidence, and consumer impact are recorded; a passing build is not sufficient.

### 1. Finish the OIDC provider

Progress: authorization-code exchange, refresh-token rotation/reuse handling, UserInfo, token revocation, and RP-initiated logout are implemented locally. Refresh-token and post-logout-allowlist D1 migrations are applied locally. The local Worker harness now covers discovery, migrations, PKCE exchange, JWKS/ID-token claims, UserInfo, code replay, refresh rotation/reuse, authenticated access-token revocation, logout confirmation, and exact post-logout redirects. Remaining evidence includes negative scope filtering and concurrency, SSO session reuse, CliCure/BillEase consumer flows, and release validation.

- [x] Add build-backed Worker-runtime integration tests for discovery, generated D1 schema, unknown-token revocation, and logout confirmation.
- [x] Add Worker contract coverage for PKCE rejection/success, JWKS and ID-token claims, UserInfo, code replay, refresh rotation/reuse, authenticated access-token revocation, and exact post-logout URI validation.
- [x] Implement `/oauth2/token` authorization-code exchange: confidential-client authentication, exact redirect matching, PKCE S256 verification, atomic single-use code consumption, and OAuth-standard error responses.
- [x] Issue and verify access/ID tokens with the correct issuer, audience, subject, expiry, nonce, auth time, scopes, and `token_use`; return no-store headers and never accept a v1 token as a v2 bearer token.
- [ ] Add negative Worker tests for UserInfo scope exclusion, invalid client/redirect/nonce/audience, expiry, token confusion, scope escalation, and concurrent code consumption/refresh rotation.
- [ ] Reuse valid AuthForest UI sessions during subsequent authorization requests without bypassing required client consent; verify logout invalidates this SSO session.

**Exit evidence:** Automated OIDC contract suite passes against the Worker runtime; discovery and JWKS match issued tokens; CliCure and BillEase can log in, read the intended profile, refresh, and sign out.

### 2. Restore the required AuthForest product and v1 contracts

- [ ] Inventory every v1 route and behavior from `develop` and `COMPATIBILITY_CONTRACTS.md`; implement health, registration, login/logout/refresh, user/profile/admin-user, roles, OAuth-client, and password-reset APIs with their required status codes, wrappers, and field names.
- [ ] Enforce admin RBAC on every administrative API and preserve the v1 issues #30–#33 acceptance requirements.
- [ ] Implement email-backed password reset with generic enumeration-safe responses, one-time expiring tokens, delivery failure handling, and abuse limits.
- [x] Build the branded homepage and refreshed OIDC authorization/login/consent UI with shared NoStyle theme/dialog/toast services.
- [ ] Build standalone login/register/reset/callback routes and guarded dashboard/profile/applications/users/roles/settings screens, using shared Valibot schemas and Superforms.

**Exit evidence:** Contract tests cover every supported v1 route, authorization boundary, error shape, and reset lifecycle; Svelte checks, accessibility checks, and end-to-end account/admin journeys pass.

### 3. Complete migration and cutover tooling

- [ ] Document and test a source-to-target mapping for all production PostgreSQL tables, including users, password hashes, roles, client credentials, and relevant metadata.
- [ ] Build an idempotent, resumable import with dry-run mode, stable ID preservation, counts/checksums, conflict reporting, and secrets-safe logs.
- [ ] Rehearse export, import, backup, restore, rollback, and a production-like cutover; verify the imported signing key and legacy `kid`.
- [ ] At cutover, invalidate all v1 access/refresh tokens and require reauthentication while preserving accounts/passwords/clients; document the user communication and rollback decision.

**Exit evidence:** A repeatable rehearsal meets agreed data-count/checksum tolerances, has a tested restore/rollback, and has an approved cutover runbook. No production data is moved as part of local development.

### 4. Close security and abuse-control gaps

- [ ] Review authentication, authorization, CSRF/origin checks, cookie flags, CORS, security headers, callback validation, client authentication, session expiry/revocation, and secret handling against a documented threat model.
- [ ] Extend measured abuse controls to registration, token, reset, and client-management flows; validate fixed-window semantics, distributed behavior, expiry cleanup, and operational thresholds.
- [ ] Benchmark legacy bcrypt verification and PBKDF2 rehash on the deployed Worker plan; set and test CPU/memory budgets and safe failure behavior.
- [ ] Add redacted security/audit events and prove that passwords, tokens, client secrets, reset tokens, and PKCE values do not appear in logs, traces, or user-facing errors.
- [ ] Run dependency/source analysis and an independent penetration test before launch; remediate and retest all critical/high findings.

**Exit evidence:** Threat-model risks have owners and dispositions; abuse and security tests pass under realistic conditions; independent findings are closed or formally accepted by the service owner.

### 5. Establish production Cloudflare environments and delivery

- [ ] Configure isolated development, staging, and production bindings, domains/issuer, D1/KV resources, secrets, and least-privilege deploy identities; verify deployed Worker bindings rather than relying on local simulation.
- [ ] Add a protected release workflow that runs `vp` checks, Worker integration/contract tests, migration checks, and deployment verification before promotion.
- [ ] Define backward-compatible schema rollout/rollback rules, key and client-secret rotation, emergency disable/revocation procedures, and a tested application rollback that accounts for non-rollbackable D1 changes.
- [ ] Configure D1 backup/retention, scheduled expiry cleanup, resource quotas, and documented restore drills.

**Exit evidence:** A staging deployment from the release workflow passes smoke/contract checks; secrets are absent from source and logs; restore and rollback exercises succeed without touching production during tests.

### 6. Prove reliability, performance, and operability

- [ ] Add Worker-runtime D1 tests for code single-use, refresh rotation/reuse, revocation, and reset-token consumption under concurrency and failure injection.
- [ ] Load-test login, token, refresh, and admin workloads at agreed launch volumes; verify CPU limits, rate-limit behavior, D1 contention, tail latency, and capacity headroom.
- [ ] Define SLOs and alerts for availability, latency, auth failures, abuse, D1 errors/quotas, and deployment health; add correlation IDs and dashboards with redaction.
- [ ] Write and rehearse runbooks for incident response, compromised credentials/signing keys, data restoration, failed releases, and customer support escalation.

**Exit evidence:** Load/concurrency reports meet signed-off thresholds; alerts are tested; the on-call owner completes restore and incident-response drills.

### 7. Launch acceptance

- [ ] Verify keyboard/screen-reader accessibility, responsive behavior, supported browsers, and performance budgets on all user-critical flows.
- [ ] Complete privacy/data-retention documentation, user-facing migration communication, support ownership, and applicable legal/compliance review without claiming certifications that have not been independently obtained.
- [ ] Obtain explicit sign-off from engineering, security, operations, and product owners against every P0 gate above.

**Exit evidence:** The release checklist links to test reports, deployment configuration, migration rehearsal, security findings, operational drills, and named approvals. Only then should the service be designated production-ready for the declared scope and launch volume.
