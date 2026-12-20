# AuthForest v2 Compatibility Contracts

This is the migration's source-of-truth contract inventory. The v1 implementation on `develop` is the wire-compatibility reference; v2 may add security fixes and additive OIDC capabilities, but must not silently rename existing fields, routes, or claims.

## Reference and consumers

- v1 reference: `develop` at `7ba5184e50843cbae4507c3d5f612caaf6acdf41`.
- CliCure uses AuthForest as its OIDC issuer and also calls the management APIs from its admin UI.
- BillEase and other relying parties consume the issuer's discovery, authorization, token, JWKS, and user-info endpoints. Exact relying-party usage must be verified with the contract tests before cutover.
- v1 issues being carried into v2:
  - [#30](https://github.com/fvrvz/authforest/issues/30): enforce admin RBAC on user creation, roles, and OAuth client management.
  - [#31](https://github.com/fvrvz/authforest/issues/31): implement the missing password-reset page/route and complete the reset flow.
  - [#32](https://github.com/fvrvz/authforest/issues/32): advertise logout and add `picture` / correct `email_verified` claims.
  - [#33](https://github.com/fvrvz/authforest/issues/33): remove uniqueness from the password-hash column.

## OIDC provider contract

| Endpoint | Method | Authentication | Contract |
| --- | --- | --- | --- |
| `/.well-known/openid-configuration` | GET | None | Discovery document. Preserve issuer and existing endpoint URLs, supported scopes, `code` response type, authorization-code/refresh grants, RS256 signing, `public` subject type, supported token auth methods, and S256 PKCE. Advertise `end_session_endpoint` only while `/oauth2/logout` is implemented. |
| `/oauth2/authorize` | GET, POST | Browser authorization UI | Authorization-code flow. Preserve `client_id`, exact registered `redirect_uri`, `response_type=code`, `scope`, `state`, `nonce`, `code_challenge`, and `code_challenge_method=S256`. V1's POST form submits `username` and `password` along with the authorization fields; do not assume v1 has an SSO browser session. Redirect with `code` and the original `state`. Require PKCE for public clients; codes are short-lived and single-use. |
| `/oauth2/token` | POST | Client auth as registered; public clients use `client_id` | `application/x-www-form-urlencoded`. Support `authorization_code` (`code`, `redirect_uri`, `code_verifier`) and `refresh_token` (`refresh_token`). Return the OAuth token response with `access_token`, `token_type: "Bearer"`, `expires_in`, optional `id_token`, and a rotated `refresh_token` when applicable. Preserve `Cache-Control: no-store` and `Pragma: no-cache`. |
| `/oauth2/userinfo` | GET, POST | Bearer access token | Return `sub`; include profile claims only for `profile` scope and email claims only for `email` scope. `email_verified` must reflect stored verification state; v1's unconditional `true` is a bug, not a compatibility guarantee. |
| `/.well-known/jwks.json` | GET | None | Publish the active public signing key with stable `kid` (`authforest-key-1` for the legacy key), `kty`, `use`, `alg`, and RSA parameters. Preserve the legacy private key through migration or publish a deliberate overlapping key rotation. |
| `/oauth2/logout` | GET, POST | Browser session / optional `id_token_hint` | Additive RP-initiated logout endpoint. Parse query/form serialization, validate ID-token hint signature, issuer, purpose, and audience, clear the UI session, and advertise `end_session_endpoint`. Validate redirects only against the client's separate `post_logout_redirect_uris` allowlist; require confirmation when no hint is supplied and return `state` only to a validated redirect. Never treat arbitrary redirect URIs as trusted. |
| `/health` | GET | None | Keep the unauthenticated health endpoint and its simple JSON status response. |

### OIDC payload details

- Discovery must keep `scopes_supported` including `openid`, `profile`, `email`, and `offline_access`; `response_types_supported: ["code"]`; `grant_types_supported` including `authorization_code` and `refresh_token`; `subject_types_supported: ["public"]`; `id_token_signing_alg_values_supported: ["RS256"]`; `token_endpoint_auth_methods_supported` including `client_secret_basic`, `client_secret_post`, and `none`; and `code_challenge_methods_supported: ["S256"]`.
- ID tokens retain standard `iss`, `sub`, `aud`, `exp`, `iat`, `auth_time`, and requested `nonce`. Profile-scope fields include `name`, `given_name`, `family_name`, and `preferred_username`; email-scope fields include `email` and `email_verified`. `picture` is additive and must be consistently included in discovery and user-info when supported.
- Access and refresh tokens retain their scopes. Refresh exchanges rotate the refresh token and invalidate the prior token atomically; preserve the original authentication time. Authorization-code use, refresh rotation, and revocation must be authoritative/atomic in D1 or a Durable Object, not KV-only.
- Match redirect URIs exactly against the registered list. Never redirect to an unregistered URI, including on error or logout.
- The logout allowlist is separate from authorization `redirect_uris`; an expired ID-token hint is accepted only when its subject matches the current OP UI session. Logout currently clears the local AuthForest session but does not send front-/back-channel logout notifications to other RPs.
- Keep the legacy RSA key material accessible during cutover. The legacy `kid` is `authforest-key-1`; do not silently replace the signing key without publishing an overlapping JWKS set and documenting the rollover.

## Legacy `/api/v1` management and auth contract

All paths below are under `/api/v1`. Except login, registration, and password-reset request/completion, v1 routes require a bearer access token. V1 did not consistently enforce admin roles; v2 must apply the fix from issue #30 to user creation, role management, and OAuth client management while preserving their existing route and payload shapes.

| Route | Methods | Contract |
| --- | --- | --- |
| `/auth/login` | POST | JSON `{ "userId": string, "password": string }`; returns a bare `AuthResponse` with `access_token`, `refresh_token`, `token_type`, `expires_in`, and optional `profile` (not the success wrapper). Preserve `userId` (not `username`) as the accepted login field. |
| `/auth/refresh` | POST | JSON `{ "refresh_token": string }`; returns a bare `AuthResponse`. V1 mounts this under bearer middleware as well as requiring the refresh-token body; preserve the route and snake-case field, but do not require a still-valid access token for a valid refresh token in v2. |
| `/auth/logout` | GET | Authenticated logout/revocation; returns the standard success wrapper. |
| `/users/register` | POST | Public JSON registration using `username`, `email`, `password`, `firstName`, `lastName`, and `DOB`. Returns the standard success wrapper with the created public user data. |
| `/users/request-password-reset` | POST | Public JSON `{ "email": string }`; return the same generic success response whether or not the account exists. |
| `/users/reset-password` | POST | Public JSON `{ "token": string, "password": string }`; consume the one-time token and update the password hash. |
| `/users` | GET | Authenticated user list; returns `{ "message": string, "data": User[] }`. |
| `/users/create` | POST | Authenticated admin creation using the legacy user request fields (`username`, `email`, `password`, `firstName`, `lastName`, `DOB`, optional `roleIds`); returns the success wrapper with a User. |
| `/users/:userId` | GET, PATCH, DELETE | `userId` is the username in v1, not the UUID. PATCH accepts optional `email`, `firstName`, `lastName`, and uppercase `DOB` (`YYYY-MM-DD`). Users may update themselves; v2 must enforce ownership/admin rules. |
| `/users/:userId/admin` | PATCH | Admin user update; preserve the route and admin-update payload. |
| `/roles` | GET, POST | Role list/create. Create JSON `{ "name": string, "description": string }`; v2 must require admin. |
| `/roles/:id` | GET, PATCH, DELETE | Role detail/update/delete. PATCH accepts optional `name` and `description`; v2 must require admin. |
| `/oauth2/register` | POST | Authenticated client registration. Preserve snake-case OAuth client fields and return the new secret only at creation. Admin-only in v2. |
| `/oauth2/clients` | GET | Authenticated OAuth client list; response is the standard `{ "message": string, "data": OAuthClient[] }` wrapper. Admin-only in v2. |
| `/oauth2/clients/:clientId` | GET, PATCH, DELETE | Client management; preserve `client_id`, `client_name`, `redirect_uris`, `grant_types`, and scope fields. Admin-only in v2. |
| `/oauth2/stats` | GET | Authenticated OAuth dashboard stats; admin-only in v2. |

### JSON wrappers and field names

- Success responses use `{ "message": string, "data"?: T }`. Keep `data` omitted where the v1 operation has no payload.
- Error responses use `{ "error": string, "description"?: string }`; do not replace this with a success-shaped empty object.
- User JSON retains `id`, `createdAt`, `createdBy`, `updatedAt`, `updatedBy`, `fullName`, `email`, `firstName`, `lastName`, `DOB`, `username`, and `roles` where those fields are returned. The v1 model uses UUID IDs and username route keys.
- Role JSON is `{ "id": string, "name": string, "description": string }`.
- OAuth client registration/management uses snake_case wire names (including `client_id`, `client_secret`, `client_name`, `client_type`, `redirect_uris`, `grant_types`, `scopes`, and the `*_expiry_*` fields). Normalize to camelCase only inside the UI/client layer.
- Existing password hashes use bcrypt. Reuse/verify them on login and only rehash after a successful password verification; do not make migration dependent on forcing every user through a reset.

## Required verification before cutover

**Approved token cutover policy:** invalidate all active v1 access and refresh tokens. Users must sign in again after cutover; their accounts, stable subjects, passwords/password hashes, OAuth clients, and signing-key continuity remain preserved. V2 bearer tokens require an explicit `token_use: "access"` claim, and v1 tokens lacking it must be rejected.

1. Capture v1 request/response fixtures from handlers and DTOs, then assert exact route methods, status codes, JSON field casing, response wrappers, auth requirements, and redirect behavior in v2 contract tests.
2. Verify discovery, authorization-code + PKCE, client authentication, refresh rotation/reuse rejection, scope-gated ID-token/user-info claims, JWKS key continuity, and logout with CliCure and BillEase.
3. Exercise the management APIs using existing CliCure client calls and verify the new admin RBAC boundaries.
4. Verify reset requests are enumeration-safe, tokens are one-time/expiring, and the reset page and email link use the same route.
5. Test import of v1 users, roles, clients, and RSA key material in a disposable D1 database before cutover.
