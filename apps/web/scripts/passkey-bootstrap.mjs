import { createHash, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";

const [databaseId, username, issuer] = process.argv.slice(2);
if (!databaseId || !username || !issuer) {
  throw new Error("Usage: node scripts/passkey-bootstrap.mjs <D1 database ID> <admin username> <issuer URL>");
}
const url = new URL(issuer);
if (
  url.pathname !== "/" || url.search || url.hash || url.username || url.password ||
  (url.protocol !== "https:" && !(url.protocol === "http:" && url.hostname === "localhost"))
) {
  throw new Error("Issuer must be an HTTPS origin or localhost");
}
const token = randomBytes(32).toString("base64url");
const tokenHash = createHash("sha256").update(token).digest("base64url");
const expiresAt = String(Date.now() + 10 * 60_000);
const sql = `INSERT INTO passkey_enrollments (token_hash, user_id, expires_at)
  SELECT ?, users.id, ? FROM users
  WHERE users.username = ? AND EXISTS (
    SELECT 1 FROM user_roles JOIN roles ON roles.id = user_roles.role_id
    WHERE user_roles.user_id = users.id AND roles.name = 'admin'
  ) RETURNING user_id`;
const result = spawnSync("cf", [
  "d1", "query", databaseId, "--sql", sql, "--params", tokenHash, expiresAt, username,
], { encoding: "utf8" });
if (result.error) throw result.error;
if (result.status !== 0) {
  process.stderr.write(result.stderr);
  throw new Error("Unable to create the enrollment link");
}
const response = JSON.parse(result.stdout);
if (!Array.isArray(response) || response.length !== 1 || response[0]?.results?.length !== 1) {
  throw new Error("Admin not found or enrollment could not be created");
}
console.log(`${url.origin}/passkeys/enroll#token=${token}`);
