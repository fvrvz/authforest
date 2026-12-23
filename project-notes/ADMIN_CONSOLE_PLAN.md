# AuthForest Admin Console and IDP Plan

## Status and working agreements

- Status: in progress; not production-ready.
- Branch: `feat/v2-void-svelte`.
- Foundation commits: `3ae3531` (tenant data foundation), `730ce0a` (tenant-scoped authorization), `9a90f62` (organization overview), `e3dfd03` (authentication policies).
- Deliver one coherent slice at a time; validate, commit, and push it before starting the next.
- Do not deploy, migrate, or change Cloudflare production resources without explicit approval.
- Omit the Copilot co-author trailer from commits.
- Preserve the untracked `apps/.web-stage/` snapshot; it is unrelated to the active application.

## Implemented

- Multi-tenant schema: organizations, memberships, tenant roles, client mappings, organization policies, audit-event storage, and platform admins.
- Organization selection and request-time authorization. The `af_organization` cookie is only a selector; every admin request revalidates tenant access.
- Tenant-scoped client and people/role administration. Global profile and existing passkey management remain platform-admin-only.
- People administration is separated into `/admin/users`, `/admin/roles`, and `/admin/groups`; searchable NoStyle-styled tables expose icon actions with tooltips, and create/edit/profile/membership forms use the shared dialog service. Groups support tenant-scoped CRUD, duplicate-name conflict handling, active member assignment/removal, and emit tenant-scoped `org_groups` claims in OIDC access and ID tokens.
- Administrators switch organizations from the compact NoStyle dropdown in the sidebar (header on narrow screens). Platform administrators can create an organization at `/admin/organizations/new`; provisioning creates built-in roles and default authentication policy and adds the creator as its initial administrator.
- The admin header identifies the current context as an IDP organization. OAuth clients such as Clicure are applications registered under an AuthForest organization, not organizations themselves.
- OIDC authorization, code exchange, refresh, UserInfo, claims, and logout enforce the client-to-organization mapping and active membership.
- `/oauth2/authorize` reuses valid `af_session` cookies for SSO when the user holds active organization membership and satisfies email-verification policy. `prompt=login` forces fresh authentication, and `prompt=none` returns `error=login_required` when no valid SSO session exists.
- Refresh-token rotation preserves the original `family_expires_at` boundary and caps rotated `expires_at` to it, preventing unbounded sliding extension.
- `/admin/overview` summarizes active memberships, applications, roles, groups, and active sessions, displays the 5 most recent audit events, and lists read-only OIDC issuer/endpoints for relying-party setup.
- `/admin/authentication-policy` controls password/passkey allowance, verified-email requirements, and browser SSO session lifetime (`session_lifetime_hours`, 1–720 hours). A method must be enabled by both the client and organization. Verified email is enforced before authorization-code issuance. MFA is not yet available; authorization fails closed if the stored MFA requirement is enabled.
- Login and `/admin` land on the active organization overview; `/admin` selects the first accessible organization if the active-organization cookie is missing or stale.
- Authenticated organization pages share a responsive branded shell with organization context, active icon navigation, a mobile drawer, theme control, and icon-based sign-out with NoStyle tooltips.
- `/admin/audit-logs` displays tenant-scoped administrative audit events (bounded to 100 most recent) with search, resource-type filtering, and minimal metadata only (never secrets or tokens). Group, role, session, user, application, authentication-policy, and organization-creation mutations write audit events via `recordAuditEvent`.
- `/admin/sessions` provides tenant-scoped active refresh-token/session inspection (bounded to 100 most recent) with single-session, per-user, and per-application revocation using confirm dialogs and cross-tenant isolation. Revocation also records the paired access token JTI in `revoked_access_tokens`.
- Application management is split into `/admin/clients` (lightweight list), `/admin/clients/new` (registration), and `/admin/clients/[clientId]` (settings). Deletion uses a modal requiring the exact phrase `DELETE <clientId>` and remains organization-scoped server-side.

## Important not-yet-supported behavior

- Group-to-role mapping is not implemented yet (`org_groups` claims are emitted in OIDC access and ID tokens, without automatic role grants).
- No production Cloudflare migration, resource change, or deployment has been run.

## Remaining sequence

1. **Copy buttons on OIDC endpoints & callback URLs** (`CopyButton.svelte` on `/admin/overview`, `/admin/federation`, `/admin/scim`).
2. **Edit & toggle dialogs on `/admin/federation`** (rotate client secret without re-entering, toggle enabled/disabled).
3. **Server-side pagination, filtering & sorting** across `/admin/audit-logs` (done), `/admin/sessions`, `/admin/users`, and `/admin/clients` (using `AdminDataTable`'s search icon, sort controls, and `FilterPopover`).
4. **CSV export & sorting** on `/admin/audit-logs` for compliance reviews.
5. **Organization settings** (rename org, copy `id`/`slug`).
6. **Group-to-role mapping** (optional role grants derived from group memberships).
7. **Forgot-password link** on `/admin/login` and `/oauth2/authorize` (once transactional email is wired up).
8. **MFA (TOTP / Authenticator app)** (completing `requireMfa` on `/admin/authentication-policy`).
9. **Production readiness & Cloudflare cutover** (tracked in `PRODUCTION_READINESS.md` and `MEMORY.md` — requires explicit approval before touching Cloudflare).
10. **Full SAML 2.0 runtime** (deferred until a concrete SAML-only consumer needs it).
11. **Scope autocomplete and chips** on application registration and settings (done).
12. **Outbound HMAC-signed Webhooks** (`/admin/webhooks` — security & audit event delivery).
13. **Explainable Auth Decision Log** (record why login/token exchanges succeed or fail, zero secrets).
14. **OIDC Device Authorization Grant (RFC 8628)** for CLIs and kiosk/tablet clients.
15. **User self-service `/account` portal** (profile, passkeys, TOTP MFA, recovery codes, active sessions) (done).
16. **CliCure clinic & doctor onboarding — Option B (future):** One AuthForest Organization per clinic (stronger B2B tenant isolation for per-clinic SSO/IdP/policies) via `POST /api/v1/organizations` + `POST /api/v1/organizations/:slug/invites`. Option A (single org with clinics as Groups via SCIM 2.0) is the active implementation.

## Validation and conventions

- Use the globally installed `vp` CLI; for the web app run `vp -C apps/web run check`, `vp -C apps/web run test:worker`, and `vp -C apps/web run lint`.
- Latest admin-slice validation: Svelte/TypeScript check has 0 diagnostics; Worker integration suite passes 19 tests across eight files. Lint has one pre-existing unused-catch warning in untouched `src/lib/server/passkeys.ts:132`. The last unit suite result was 40 tests across nine files and was not rerun for these admin slices.
- Worker tests use local D1 and `remoteBindings: false`; they do not prove production bindings/deployments or full relying-party flows.
- Follow `MEMORY.md` for verified architecture invariants and `AUTHFOREST_V2_PLAN.md` for the broader migration and release plan.
