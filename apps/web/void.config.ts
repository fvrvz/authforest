import { defineConfig } from "void/config";

export default defineConfig({
  cloudflare: {
    name: "authforest",
    compatibility_date: "2026-03-24",
    compatibility_flags: ["nodejs_compat"],
  },
});
