# AuthForest Web

This SvelteKit 3 application is the Cloudflare Workers frontend and backend for AuthForest v2. The migration is still in progress; see the [repository migration plan](../../project-notes/AUTHFOREST_V2_PLAN.md).

Use the globally available Vite+ CLI from the repository root:

```sh
vp -C apps/web dev
vp -C apps/web run check
vp -C apps/web run test:worker
vp -C apps/web build
```

The Worker test command builds the app and runs its local Cloudflare runtime integration suite with local D1 migrations. These tests are separate from the normal unit suite and do not validate production bindings or the full OIDC contract.

Void generates the Cloudflare config/types used by the app. Follow the [Void SvelteKit integration guide](https://void.cloud/integrations/frameworks/sveltekit) when changing adapter or platform configuration.

Keep `@sveltejs/kit` declared in this workspace's `package.json`: Void detects the framework from the app-root manifest, even when dependencies are hoisted or centrally managed at the monorepo root.

## Administration and passkeys

The administrator console is at `/admin`. It redirects to the active
organization's overview, which summarizes active memberships, applications, and
roles. Administrators switch organizations using the NoStyle dropdown in the
sidebar (or the compact header on small screens). Platform administrators can
create an organization from that dropdown; the creator becomes its initial
administrator. Users, roles, and groups have separate screens at `/admin/users`,
`/admin/roles`, and `/admin/groups`; user and role records use searchable
NoStyle-styled tables, and create/edit/profile forms open in dialogs. Group
management is explicitly marked as in development until group assignment and
role/claim behavior are implemented. New users receive a single-use passkey
enrollment link that expires after ten minutes; share it privately. Existing password hashes
and secret-based clients are unchanged. Removing a user from an organization
revokes refresh tokens for that organization's applications but preserves the
global account and other memberships. Deleting an OAuth client revokes its
refresh tokens; already-issued access tokens remain valid until they expire.
The responsive admin shell shares the landing page's AuthForest branding,
IDP-organization context, theme control, and icon-based navigation. If only one
organization is accessible, the dropdown explains that no other organizations
are available. Organizations are AuthForest identity-provider tenants;
applications such as Clicure are registered inside an organization. Applications
are registered at `/admin/clients/new` and configured on their own detail page
at `/admin/clients/{clientId}`. Deletion requires typing `DELETE {clientId}` in
a confirmation dialog.
Only platform administrators can edit global profile data or manage existing
passkeys. Organization authentication policies can restrict password/passkey
sign-in and require verified email. They do not alter per-client access- or
refresh-token lifetimes. Tenant-wide session lifetime and MFA are not configurable
until their enforcement flows exist.

## Multi-tenant rollout

The tenant data foundation, organization selection, tenant-scoped admin pages,
and OIDC membership checks are implemented. The migration creates the initial
`AuthForest` organization and backfills existing users, roles, and OAuth clients
into it. User identities remain global; organization memberships and
tenant-scoped roles are stored separately, and existing administrators are also
recorded as platform administrators. Existing OAuth client IDs, user IDs,
credentials, sessions, and tokens are left unchanged.

Each admin request validates the selected organization against platform-admin
access or an active organization-admin membership; the selection cookie is not
an authorization grant. OAuth clients belong to one organization, and
authorization-code and refresh-token grants require active membership in that
organization. OIDC tokens carry organization-scoped role claims, while
OIDC-authenticated API requests and UserInfo validate current membership.

Do not onboard additional organizations until their provisioning flow, the
remaining tenant-aware workflows, and the production migration/deployment have
been reviewed and approved. This code change does not apply migrations or deploy
Cloudflare resources. Upstream OIDC, SAML, SCIM, and tenant-aware audit workflows
remain later rollout phases.

## Forms and UI

Put reusable Valibot schemas in `src/schemas`. Server actions should validate
submitted data with Superforms and the matching adapter rather than duplicating
field checks while reading `FormData`. Build interactive forms with
`superForm` and the shared Formsnap field wrappers in
`src/lib/components/form`; wrap repeated row forms with unique Superforms IDs.

Keep app-owned primitives in `src/lib/components/ui` and admin workflows in
`src/lib/components/admin`. Use the shared UI button and form-control wrappers
instead of importing NoStyle controls directly or scattering native controls
through pages. These wrappers use NoStyle's theme classes while preserving
native attributes and form submission semantics; this is important because
NoStyle's Svelte Checkbox is button-based. Use `AccordionGroup` and
`AccordionItem` for expandable content: they provide snippet support and style
native `<details>` disclosures with NoStyle classes, without adding custom
keyboard or disclosure JavaScript.

Keep shared component contracts in `src/lib/types`, and keep one-off component
implementation details local. For same-origin SvelteKit action requests, use
`postSvelteKitAction` in `src/lib/utils/sveltekit-action.ts`, which wraps native
`fetch` and SvelteKit's `deserialize`; Axios is unnecessary for these calls.
Keep colors and typography tied to the existing theme tokens. Native POSTs
without user-entered data or validation (such as logout actions and protocol
confirmation pages) do not need Superforms.

Use `FormUriListField` for repeatable redirect and post-logout URLs; it submits
the newline-delimited string expected by the existing client schema and server
service. Use the NoStyle dialog service for context-specific overlays, the
confirmation service for destructive admin actions, the drawer service for the
mobile admin navigation, and toasts for admin action results. Keep field
validation and authentication-flow errors inline.

For a confidential client that uses `private_key_jwt`, register its ES256 public
JWK in the console and keep its corresponding private key in the client application's
secret store. The registration form suggests a client ID, but it can be replaced
with an existing application's ID; configure the same ID in the application.
The form cannot create new client-secret-based confidential clients. Passkeys and private-key client authentication avoid the existing
high-iteration PBKDF2 verification that exceeds Cloudflare Workers' Web Crypto
limit; they do not make password or client-secret authentication work around that
limit. Bootstrap password seeding also verifies that hash, so it must not remain
enabled on Workers Free after the administrator has been provisioned.

An existing administrator can receive a passkey enrollment link with
`node scripts/passkey-bootstrap.mjs <D1 database ID> <admin username> <issuer URL>`
from this directory. This writes to the remote database and prints a bearer link;
run it only when explicitly authorized, and protect the output. It does not create
the first administrator.

**Local setup limitation:** Void's generated Cloudflare configuration currently
declares `JWT_SECRET` as a required secret. Local `.env` values not declared as
bindings or required secrets, including the optional bootstrap and CliCure seed
values, may consequently be unavailable to the Worker. Until local configuration
is resolved, the console does not automatically initialize a missing administrator
or CliCure client. Do not remove the production secret requirement to work around it.
