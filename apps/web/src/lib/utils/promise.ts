export type AsyncResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: string };

export async function safeAsync<T>(promise: Promise<T>): Promise<AsyncResult<T>> {
  try {
    const data = await promise;
    return { ok: true, data };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unexpected error occurred.";
    return { ok: false, error: message };
  }
}
