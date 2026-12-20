import { boolean, defineEnv, email, string, url } from "void/env";

export default defineEnv({
  OIDC_ISSUER: url().default("http://localhost:5173"),
  JWT_SECRET: string(),
  OIDC_JWK_PRIVATE: string().optional(),
  OIDC_JWK_KID: string().optional(),
  ADMIN_PANEL_REDIRECT_URIS: string().default(
    "http://localhost:8080/callback,http://localhost:5173/callback,http://localhost:5174/callback",
  ),
  CORS_ALLOWED_ORIGINS: string().default(
    "http://localhost:5173,http://localhost:5174,http://localhost:8080",
  ),
  SEED_DEFAULT_ADMIN: boolean().default(false),
  BOOTSTRAP_ADMIN_USERNAME: string().optional(),
  BOOTSTRAP_ADMIN_EMAIL: email().optional(),
  BOOTSTRAP_ADMIN_PASSWORD: string().optional(),
  SEED_CLICURE_LOCAL_CLIENT: boolean().default(false),
  CLICURE_LOCAL_CLIENT_SECRET: string().optional(),
});
