# AuthForest

AuthForest is an OpenID Connect identity platform focused on portable identity, explainable authentication decisions, and integrations developers can verify. The v1 Go/Gin + PostgreSQL implementation is on the [`develop` branch](https://github.com/fvrvz/authforest/tree/develop). The current `feat/v2-void-svelte` work is an **in-progress migration**, not a production-ready replacement.

The product direction is to help SaaS teams understand why an authentication flow succeeds or fails, prove their OIDC integrations work, and migrate identity data without being trapped by a provider. These differentiators follow—not replace—the security, compatibility, and operations gates in the [migration plan](./project-notes/AUTHFOREST_V2_PLAN.md).

## v2 target

- Vite+ monorepo, with the SvelteKit application in `apps/web`
- SvelteKit 3 + Svelte 5 on Cloudflare Workers, integrated with Void
- D1/Drizzle for durable data
- Valibot schemas and SvelteKit Superforms
- Backward-compatible OIDC and `/api/v1/*` contracts

## Current status

The migration now includes OIDC discovery/JWKS, authorization and token flows, refresh rotation, UserInfo, revocation, and RP-initiated logout. The web UI has a responsive, user-facing landing page, a separate local-preview documentation page, and an OIDC authorization/login/consent screen. Shared NoStyle theme, dialog, and toast services are mounted per app layout; SvelteKit error hooks sanitize unexpected failures and surface a safe toast with a reference ID. Four local Worker-runtime integration tests cover discovery, D1 migrations, unknown-token revocation, and logout confirmation. Full OIDC contract and consumer validation, v1 API coverage, standalone login/register/reset/callback flows, guarded admin screens, data import/cutover, and production operations remain incomplete. See [the migration plan](./project-notes/AUTHFOREST_V2_PLAN.md), [compatibility contracts](./project-notes/COMPATIBILITY_CONTRACTS.md), and [project memory](./project-notes/MEMORY.md).

Use the globally available `vp` CLI for project tasks:

```sh
vp run -r check
vp run -r test
vp run -r test:worker
vp run -r build
vp run -r lint
```

Do not deploy or point existing consumers at this migration branch until the compatibility and cutover checks in the plan pass.

## Local environment

When running the web app, Void reads local values from `apps/web/.env` (ignored by Git). Generate a unique local `JWT_SECRET` with `openssl rand -hex 32`; set `OIDC_ISSUER=http://localhost:5173` for the default Vite+ dev port. Never put a production secret in source control. The default-admin seed is disabled. To explicitly create a local bootstrap admin, set `SEED_DEFAULT_ADMIN=true` and provide `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_EMAIL`, and `BOOTSTRAP_ADMIN_PASSWORD`. No default credentials are provisioned.

For a local CliCure integration, set `SEED_CLICURE_LOCAL_CLIENT=true` and `CLICURE_LOCAL_CLIENT_SECRET` in AuthForest's ignored `.env`. On the first authorization request in development, AuthForest seeds the confidential `clicure-local-dev` client with `http://localhost:5174/api/auth/callback/authforest` and `http://localhost:5174/login` allowlisted. Set the same client ID and secret plus `AUTHFOREST_ISSUER=http://localhost:5173` in CliCure's ignored `apps/web/.env`. Use a secret generated for local development only; no shared default client credentials are provided.

The web Vite config pre-optimizes dependencies used by lazy server routes to avoid a first-request reload during OIDC sign-in. If the browser still reports `504 Outdated Optimize Dep`, stop the dev server and restart with `vp -C apps/web dev --force`, then reload after dependency optimization completes. This is a local development cache issue, not an OIDC credential or callback failure.
