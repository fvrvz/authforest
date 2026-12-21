import { defineConfig } from "void/config";

export default defineConfig({
  cloudflare: {
    name: "authforest",
    compatibility_date: "2026-03-24",
    compatibility_flags: ["nodejs_compat"],
    secrets: { required: ["JWT_SECRET"] },
    observability: {
      enabled: true,
      logs: { enabled: true, head_sampling_rate: 1 },
      traces: { enabled: true, head_sampling_rate: 0.01 },
    },
  },
});
