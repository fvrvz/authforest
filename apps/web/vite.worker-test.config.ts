import { resolve } from "node:path";
import { exportJWK, generateKeyPair } from "jose";
import {
  buildPagesASSETSBinding,
  cloudflareTest,
  readD1Migrations,
} from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [
    cloudflareTest(async () => {
      const keyPair = await generateKeyPair("RS256", { modulusLength: 2048, extractable: true });
      const privateJwk = {
        ...(await exportJWK(keyPair.privateKey)),
        kid: "authforest-worker-test",
        alg: "RS256",
        use: "sig",
      };

      return {
        main: "./.svelte-kit/cloudflare/_worker.js",
        remoteBindings: false,
        wrangler: { configPath: "./.void-wrangler.jsonc" },
        miniflare: {
          bindings: {
            JWT_SECRET: "worker-integration-test-only-secret",
            OIDC_ISSUER: "https://identity.example.test",
            OIDC_JWK_PRIVATE: JSON.stringify(privateJwk),
            SEED_DEFAULT_ADMIN: "true",
            BOOTSTRAP_ADMIN_USERNAME: "worker-bootstrap-admin",
            BOOTSTRAP_ADMIN_EMAIL: "worker-bootstrap-admin@example.test",
            BOOTSTRAP_ADMIN_PASSWORD: "worker-only-test-password",
            SEED_CLICURE_LOCAL_CLIENT: "",
            CLICURE_LOCAL_CLIENT_SECRET: "",
            ADMIN_PANEL_REDIRECT_URIS: "",
            TEST_MIGRATIONS: await readD1Migrations(resolve("db/migrations")),
          },
          serviceBindings: {
            ASSETS: await buildPagesASSETSBinding(resolve(".svelte-kit/cloudflare")),
          },
        },
      };
    }),
  ],
  test: {
    include: ["src/**/*.worker.test.ts"],
    setupFiles: ["./worker-test/setup.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
