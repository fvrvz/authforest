# AuthForest Web

This SvelteKit 3 application is the Cloudflare Workers frontend and backend for AuthForest v2. It is currently an incomplete scaffold; see the [repository migration plan](../../project-notes/AUTHFOREST_V2_PLAN.md).

Use the globally available Vite+ CLI from the repository root:

```sh
vp -C apps/web dev
vp -C apps/web run check
vp -C apps/web build
```

Void generates the Cloudflare config/types used by the app. Follow the [Void SvelteKit integration guide](https://void.cloud/integrations/frameworks/sveltekit) when changing adapter or platform configuration.
