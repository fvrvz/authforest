/// <reference types="@cloudflare/vitest-plugin/types" />

import type { readD1Migrations } from "@cloudflare/vitest-plugin";
import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeAll } from "vite-plus/test";

declare global {
  namespace Cloudflare {
    interface Env {
      TEST_MIGRATIONS: Awaited<ReturnType<typeof readD1Migrations>>;
    }
  }
}

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});
