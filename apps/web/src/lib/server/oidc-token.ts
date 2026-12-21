const MAX_TOKEN_REQUEST_BYTES = 8_192;
const TOKEN_REQUEST_FIELDS = [
  "grant_type",
  "code",
  "refresh_token",
  "redirect_uri",
  "code_verifier",
  "client_id",
  "client_secret",
  "client_assertion",
  "client_assertion_type",
  "scope",
  "token",
  "token_type_hint",
] as const;

export interface TokenRequestFields {
  readonly grantType?: string;
  readonly code?: string;
  readonly refreshToken?: string;
  readonly redirectUri?: string;
  readonly codeVerifier?: string;
  readonly clientId?: string;
  readonly clientSecret?: string;
  readonly clientAssertion?: string;
  readonly clientAssertionType?: string;
  readonly scope?: string;
  readonly token?: string;
  readonly tokenTypeHint?: string;
}

export type ParseResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false };

interface BasicCredentials {
  readonly clientId: string;
  readonly clientSecret: string;
}

export type ClientAuthentication =
  | {
      readonly method: "client_secret_basic" | "client_secret_post";
      readonly clientId: string;
      readonly clientSecret: string;
    }
  | { readonly method: "private_key_jwt"; readonly clientId: string; readonly assertion: string }
  | { readonly method: "none"; readonly clientId: string };

export async function readTokenRequestForm(
  request: Request,
): Promise<ParseResult<TokenRequestFields>> {
  const contentType = request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
  if (contentType !== "application/x-www-form-urlencoded") {
    return { ok: false };
  }

  const contentLength = request.headers.get("content-length");
  if (
    contentLength !== null &&
    (!/^\d+$/.test(contentLength) || Number(contentLength) > MAX_TOKEN_REQUEST_BYTES)
  ) {
    return { ok: false };
  }

  if (!request.body) {
    return { ok: false };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      totalBytes += value.byteLength;
      if (totalBytes > MAX_TOKEN_REQUEST_BYTES) {
        await reader.cancel();
        return { ok: false };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bodyBytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bodyBytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let body: string;
  try {
    body = new TextDecoder("utf-8", { fatal: true }).decode(bodyBytes);
  } catch {
    return { ok: false };
  }

  const parameters = new URLSearchParams(body);
  const fields: Record<string, string | undefined> = {};
  for (const field of TOKEN_REQUEST_FIELDS) {
    const values = parameters.getAll(field);
    if (values.length > 1 || (values[0]?.length ?? 0) > maxFieldLength(field)) {
      return { ok: false };
    }
    fields[field] = values[0];
  }

  return {
    ok: true,
    value: {
      grantType: fields.grant_type,
      code: fields.code,
      refreshToken: fields.refresh_token,
      redirectUri: fields.redirect_uri,
      codeVerifier: fields.code_verifier,
      clientId: fields.client_id,
      clientSecret: fields.client_secret,
      clientAssertion: fields.client_assertion,
      clientAssertionType: fields.client_assertion_type,
      scope: fields.scope,
      token: fields.token,
      tokenTypeHint: fields.token_type_hint,
    },
  };
}

export function parseClientAuthentication(
  authorizationHeader: string | null,
  requestFields: Pick<
    TokenRequestFields,
    "clientId" | "clientSecret" | "clientAssertion" | "clientAssertionType"
  >,
): ParseResult<ClientAuthentication> {
  if (requestFields.clientAssertion !== undefined || requestFields.clientAssertionType !== undefined) {
    if (
      authorizationHeader !== null ||
      requestFields.clientSecret !== undefined ||
      !requestFields.clientId ||
      !requestFields.clientAssertion ||
      requestFields.clientAssertionType !== "urn:ietf:params:oauth:client-assertion-type:jwt-bearer"
    ) {
      return { ok: false };
    }
    return {
      ok: true,
      value: {
        method: "private_key_jwt",
        clientId: requestFields.clientId,
        assertion: requestFields.clientAssertion,
      },
    };
  }
  if (authorizationHeader !== null) {
    if (requestFields.clientId !== undefined || requestFields.clientSecret !== undefined) {
      return { ok: false };
    }
    const credentials = decodeBasicCredentials(authorizationHeader);
    return credentials
      ? { ok: true, value: { method: "client_secret_basic", ...credentials } }
      : { ok: false };
  }

  if (requestFields.clientSecret !== undefined && requestFields.clientId === undefined) {
    return { ok: false };
  }
  if (!requestFields.clientId) {
    return { ok: false };
  }

  if (requestFields.clientSecret !== undefined) {
    return {
      ok: true,
      value: {
        method: "client_secret_post",
        clientId: requestFields.clientId,
        clientSecret: requestFields.clientSecret,
      },
    };
  }

  return { ok: true, value: { method: "none", clientId: requestFields.clientId } };
}

function decodeBasicCredentials(header: string): BasicCredentials | undefined {
  if (header.length > MAX_TOKEN_REQUEST_BYTES) {
    return undefined;
  }
  const match = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(header);
  if (!match?.[1]) {
    return undefined;
  }

  let decoded: string;
  try {
    const binary = atob(match[1]);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }

  const separator = decoded.indexOf(":");
  if (separator <= 0) {
    return undefined;
  }

  try {
    const clientId = decodeFormComponent(decoded.slice(0, separator));
    const clientSecret = decodeFormComponent(decoded.slice(separator + 1));
    if (!clientId || !clientSecret || clientId.length > 256 || clientSecret.length > 4096) {
      return undefined;
    }
    return { clientId, clientSecret };
  } catch {
    return undefined;
  }
}

function decodeFormComponent(value: string): string {
  return decodeURIComponent(value.replaceAll("+", " "));
}

function maxFieldLength(field: (typeof TOKEN_REQUEST_FIELDS)[number]): number {
  switch (field) {
    case "grant_type":
      return 64;
    case "code":
      return 256;
    case "refresh_token":
      return 256;
    case "redirect_uri":
      return 2048;
    case "code_verifier":
      return 128;
    case "client_id":
      return 256;
    case "client_secret":
      return 4096;
    case "client_assertion":
      return 4096;
    case "client_assertion_type":
      return 128;
    case "scope":
      return 1024;
    case "token":
      return 8192;
    case "token_type_hint":
      return 32;
  }
}
