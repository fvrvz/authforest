import { defineConfig } from "vite-plus";

export default defineConfig({
  lint: {
    ignorePatterns: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.void/**",
      "**/.svelte-kit/**",
      "**/.cloudflare/**",
      "**/.wrangler/**",
    ],
  },
  fmt: {
    ignorePatterns: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.void/**",
      "**/.svelte-kit/**",
      "**/.cloudflare/**",
      "**/.wrangler/**",
      "apps/web/db/migrations/meta/**",
    ],
  },
});
