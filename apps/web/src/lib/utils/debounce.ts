import { onDestroy } from "svelte";
import { writable, type Readable } from "svelte/store";

export function createDebouncedStore<T>(
  initial: T,
  delayMs = 180,
): {
  value: Readable<T>;
  set: (next: T) => void;
  cancel: () => void;
} {
  const store = writable(initial);
  let timer: ReturnType<typeof setTimeout> | undefined;

  function cancel() {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  }

  function set(next: T) {
    cancel();
    timer = setTimeout(() => {
      timer = undefined;
      store.set(next);
    }, delayMs);
  }

  try {
    onDestroy(cancel);
  } catch {
    // Allow calling outside component initialization in tests.
  }

  return { value: store, set, cancel };
}
