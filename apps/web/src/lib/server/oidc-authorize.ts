export type QueryParameter =
  | { readonly ok: true; readonly value: string | undefined }
  | { readonly ok: false };

export function readSingleQueryParameter(url: URL, name: string): QueryParameter {
  const values = url.searchParams.getAll(name);
  if (values.length > 1) {
    return { ok: false };
  }
  return { ok: true, value: values[0] };
}

export function isSafeRedirectUri(value: string): boolean {
  let redirect: URL;
  try {
    redirect = new URL(value);
  } catch {
    return false;
  }

  if (redirect.username || redirect.password || value.includes("#")) {
    return false;
  }
  if (redirect.protocol === "https:") {
    return redirect.hostname.length > 0;
  }
  if (redirect.protocol === "http:") {
    return ["localhost", "127.0.0.1", "[::1]"].includes(redirect.hostname);
  }

  const scheme = redirect.protocol.slice(0, -1).toLowerCase();
  return (
    /^[a-z][a-z0-9+.-]*$/.test(scheme) &&
    !["javascript", "data", "file", "blob", "filesystem", "mailto", "ftp"].includes(scheme)
  );
}

export function buildAuthorizationCodeRedirect(
  redirectUri: string,
  code: string,
  state?: string,
): string {
  const target = new URL(redirectUri);
  target.searchParams.set("code", code);
  if (state !== undefined) {
    target.searchParams.set("state", state);
  }
  return target.toString();
}

export function buildAuthorizationErrorRedirect(
  redirectUri: string,
  error: string,
  description: string,
  state?: string,
): string {
  const target = new URL(redirectUri);
  target.searchParams.set("error", error);
  target.searchParams.set("error_description", description);
  if (state !== undefined) {
    target.searchParams.set("state", state);
  }
  return target.toString();
}
