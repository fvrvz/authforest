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
  ssr: {
    optimizeDeps: {
      exclude: ["@sveltejs/kit"],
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
    }),
  ],
});
