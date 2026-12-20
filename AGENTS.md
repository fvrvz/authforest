# AuthForest Engineering Standards

These rules apply to all contributors and agents working in AuthForest.

## Monorepo and Toolchain

- Keep the Vite+ workspace rooted at this repository, with `apps/*` and `packages/*` workspaces.
- Use the globally available `vp` CLI for development, checks, builds, linting, formatting, and hooks. Do not invoke Bun commands for routine project tasks.
- Keep repo-wide Vite+ configuration in the root `vite.config.ts`; keep framework plugins and adapter configuration in the relevant app config.
- Run `vp config` through the root `prepare` script to configure Vite+ hooks.
- Run `vp run -r check` and `vp run -r build` for workspace validation.

## Framework and Platform

- Use SvelteKit 3 with Svelte 5 and `@sveltejs/adapter-cloudflare`, integrated with Void through `voidPlugin()`.
- Follow the [Void SvelteKit integration guide](https://void.cloud/integrations/frameworks/sveltekit). Point the Cloudflare adapter and `platformProxy` at `.void-wrangler.jsonc`.
- Use SvelteKit route modules, server loads, and actions. Do not introduce a separate Void Pages or `@void/svelte` application layer.
- Use Void's documented resource APIs and `void prepare` / `void db generate` / `void db migrate` workflows. Consult current official SvelteKit, Void, and Cloudflare documentation before changing platform configuration.
- Keep Worker code compatible with Cloudflare runtime constraints; do not rely on Node filesystem access or Go runtime components.

## Imports and Validation

- Use package subpath imports (`#schemas/*`, `#server/*`, `#api/*`, `#components/*`, `#utils/*`, `#lib/*`) and Void's `@schema` database alias. Do not add deep relative imports.
- Define shared validation with Valibot in `src/schemas/*.schema.ts`. Use `sveltekit-superforms` with its Valibot adapter for SvelteKit form validation.
- Keep browser form shapes separate from legacy API wire shapes where necessary; preserve established field names and JSON response contracts at the server boundary.

## Application Architecture

- Keep SvelteKit route handlers and page actions thin. Put database and domain behavior in `src/lib/server/services/*`; centralize authorization in server route/page guards.
- Use typed clients from `src/lib/api/*` rather than ad hoc `fetch` calls in Svelte components.
- Reuse UI components for repeated patterns and use Svelte 5 runes.
- Surface parsing, database, and network failures explicitly. Do not turn malformed persisted data into success-shaped defaults.
- Preserve type safety; avoid unchecked casts and broad silent catches.

## Authentication and Compatibility

- Preserve the v1 OIDC and `/api/v1/*` wire contracts documented in `project-notes/COMPATIBILITY_CONTRACTS.md`.
- Preserve stable user subjects, client identities, supported legacy password hashes, and the active RSA signing key/key ID through migration unless an explicit cutover plan says otherwise.
- Preserve PKCE S256, redirect-URI validation, nonce/state handling, token audience/issuer checks, refresh-token rotation, and scope-gated claims.
- Require admin authorization for administrative user, role, and OAuth client APIs.
- Do not use globally eventually-consistent KV reads as the sole authority for one-time code consumption or immediate revocation.
- Never deploy default credentials, development JWT secrets, or generated signing keys as production configuration.

## Documentation and Verification

- Keep `README.md`, `project-notes/AUTHFOREST_V2_PLAN.md`, `project-notes/COMPATIBILITY_CONTRACTS.md`, and `project-notes/MEMORY.md` aligned with the implementation.
- Before completion, run `vp run -r check` and `vp run -r build`, plus focused tests for changed behavior and the OIDC compatibility contracts.
