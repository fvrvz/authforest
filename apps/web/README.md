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
