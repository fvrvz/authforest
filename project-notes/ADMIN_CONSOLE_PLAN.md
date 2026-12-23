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
- People administration is separated into `/admin/users`, `/admin/roles`, and `/admin/groups`; searchable NoStyle-styled tables expose icon actions with tooltips, and create/edit/profile/membership forms use the shared dialog service. Groups support tenant-scoped CRUD, duplicate-name conflict handling, and active member assignment/removal (without emitting OIDC group claims or role mappings yet).
- Administrators switch organizations from the compact NoStyle dropdown in the sidebar (header on narrow screens). Platform administrators can create an organization at `/admin/organizations/new`; provisioning creates built-in roles and default authentication policy and adds the creator as its initial administrator.
- The admin header identifies the current context as an IDP organization. OAuth clients such as Clicure are applications registered under an AuthForest organization, not organizations themselves.
- OIDC authorization, code exchange, refresh, UserInfo, claims, and logout enforce the client-to-organization mapping and active membership.
- `/admin/overview` summarizes active memberships, applications, roles, groups, and active sessions, displays the 5 most recent audit events, and lists read-only OIDC issuer/endpoints for relying-party setup.
- `/admin/authentication-policy` controls password/passkey allowance and verified-email requirements. A method must be enabled by both the client and organization. Verified email is enforced before authorization-code issuance. MFA is not yet available; authorization fails closed if the stored MFA requirement is enabled.
- Login and `/admin` land on the active organization overview; `/admin` selects the first accessible organization if the active-organization cookie is missing or stale.
- Authenticated organization pages share a responsive branded shell with organization context, active icon navigation, a mobile drawer, theme control, and icon-based sign-out with NoStyle tooltips.
- `/admin/audit-logs` displays tenant-scoped administrative audit events (bounded to 100 most recent) with search and minimal metadata only (never secrets or tokens). Group, role, and session mutations write audit events via `recordAuditEvent`.
- `/admin/sessions` provides tenant-scoped active refresh-token/session inspection (bounded to 100 most recent) with single-session, per-user, and per-application revocation using confirm dialogs and cross-tenant isolation. Revocation also records the paired access token JTI in `revoked_access_tokens`.
- Application management is split into `/admin/clients` (lightweight list), `/admin/clients/new` (registration), and `/admin/clients/[clientId]` (settings). Deletion uses a modal requiring the exact phrase `DELETE <clientId>` and remains organization-scoped server-side.

## Important not-yet-supported behavior

- Group provisioning and management are not implemented. Tables exist for organization groups and memberships, but there is no group admin workflow or group-to-role mapping. Define the group claim/API contract before emitting group claims in OIDC tokens.
- The authorize flow creates an `af_session` cookie but does not reuse it for later OAuth requests. SSO session reuse is not implemented.
- Refresh-token families currently have sliding expiry on rotation. Do not expose `session_lifetime_hours` as an organization setting until SSO reuse and an absolute session/token-family boundary are designed and tested. Keep per-client access- and refresh-token expiry behavior unchanged in the meantime.
- Tenant-aware audit/session governance is not implemented despite the schema foundation.
- No production Cloudflare migration, resource change, or deployment has been run.

## Remaining sequence

1. **Groups and organization provisioning**
   - Add tenant-scoped group create/update/delete and membership management.
   - Define how group memberships map to roles and/or claims before promising authorization behavior to clients.
   - Add platform-admin organization provisioning; initialize default roles and auth-policy rows and safely assign the initial organization admin.
   - Test cross-tenant read/write denial and initialization defaults.
2. **Session and audit governance**
   - Add tenant-scoped session/token revocation and an audit log.
   - Use bounded pagination, minimal metadata, explicit retention, and D1-aware cleanup.
3. **Upstream OIDC federation**
   - Tenant-configured external providers; state, nonce, PKCE, safe callbacks, and protected client credentials.
4. **SAML identity provider**
   - Tenant-scoped AuthForest-issued SAML SSO, metadata/signing, assertion boundaries, and conformance tests.
5. **Inbound SCIM 2.0**
   - Per-tenant credentials, authorization, idempotency, rate/size limits, and protocol tests.
6. **Production readiness**
   - Finish v1 API compatibility, SSO/session boundaries, abuse controls, negative/concurrency OIDC tests, CliCure/BillEase end-to-end verification, data migration/rollback rehearsal, and release gates.

## Validation and conventions

- Use the globally installed `vp` CLI; for the web app run `vp -C apps/web run check`, `vp -C apps/web run test:worker`, and `vp -C apps/web run lint`.
- Latest admin-slice validation: Svelte/TypeScript check has 0 diagnostics; Worker integration suite passes 15 tests across four files. Lint has one pre-existing unused-catch warning in untouched `src/lib/server/passkeys.ts:132`. The last unit suite result was 40 tests across nine files and was not rerun for these admin slices.
- Worker tests use local D1 and `remoteBindings: false`; they do not prove production bindings/deployments or full relying-party flows.
- Follow `MEMORY.md` for verified architecture invariants and `AUTHFOREST_V2_PLAN.md` for the broader migration and release plan.
