import { fileURLToPath } from "node:url";
import adapter from "@sveltejs/adapter-cloudflare";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vite-plus";
import { configDefaults } from "vite-plus/test/config";
import { voidPlugin } from "void";

export default defineConfig({
  lint: {
    ignorePatterns: ["**/dist/**", "**/.void/**", "**/.svelte-kit/**", "**/.cloudflare/**"],
  },
  fmt: {
    ignorePatterns: ["db/migrations/meta/**", ".svelte-kit/**"],
  },
  optimizeDeps: {
    exclude: ["@sveltejs/kit"],
  },
  resolve: {
    alias: [
      {
        // The v0.1.1 barrel imports DataTable, whose published timing.js file is missing.
        find: /^@nostyle\/svelte\/components\/(.+)$/,
        replacement: `${fileURLToPath(new URL("../../node_modules/@nostyle/svelte/dist/components", import.meta.url))}/$1`,
      },
    ],
  },
  ssr: {
    optimizeDeps: {
      exclude: ["@sveltejs/kit"],
      include: [
        "@nostyle/svelte/services",
        "bcryptjs",
        "drizzle-orm",
        "gsap",
        "gsap/MotionPathPlugin",
        "jose",
        "lucide-svelte",
        "sveltekit-superforms",
        "sveltekit-superforms/adapters",
        "valibot",
      ],
    },
  },
  test: {
    exclude: [...configDefaults.exclude, "**/*.worker.test.ts"],
  },
  plugins: [
    voidPlugin(),
    sveltekit({
      compilerOptions: {
        runes: ({ filename }) =>
          filename.split(/[/\\]/).includes("node_modules") ? undefined : true,
      },
      adapter: adapter({
        config: "./.void-wrangler.jsonc",
        platformProxy: { configPath: "./.void-wrangler.jsonc" },
      }),
      csrf: {
        // OAuth2 backchannel endpoints (/oauth2/token, /oauth2/revoke) are called
        // server-to-server without a matching Origin header. Same-origin CSRF
        // protection for browser/cookie routes is enforced in src/hooks.server.ts.
        trustedOrigins: ["*"],
      },
    }),
  ],
});
