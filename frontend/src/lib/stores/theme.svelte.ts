export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

const STORAGE_KEY = "authforest-theme";
const DARK_MEDIA_QUERY = "(prefers-color-scheme: dark)";

function isValidThemeMode(value: string | null): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}

function readStoredTheme(): ThemeMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isValidThemeMode(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

function persistTheme(mode: ThemeMode): void {
  try {
    if (mode === "system") {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage errors (e.g. private browsing / blocked site data)
  }
}

function createThemeService() {
  let mode = $state<ThemeMode>("system");
  let systemDark = $state<boolean>(false);
  let initialized = false;

  const resolved = $derived<ResolvedTheme>(
    mode === "system" ? (systemDark ? "dark" : "light") : mode,
  );
  const isDark = $derived<boolean>(resolved === "dark");

  function applyToDocument(
    currentMode: ThemeMode,
    currentlyDark: boolean,
  ): void {
    if (typeof document === "undefined") return;

    document.documentElement.classList.toggle("dark", currentlyDark);

    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute(
        "content",
        currentMode === "system" ? "light dark" : currentMode,
      );
    }
  }

  function syncFromState(): void {
    const currentlyDark = mode === "system" ? systemDark : mode === "dark";
    applyToDocument(mode, currentlyDark);
  }

  function init(): () => void {
    if (typeof window === "undefined") return () => {};

    const mediaQuery = window.matchMedia(DARK_MEDIA_QUERY);
    mode = readStoredTheme();
    systemDark = mediaQuery.matches;
    syncFromState();

    if (initialized) return () => {};
    initialized = true;

    const handleMediaChange = (event: MediaQueryListEvent) => {
      systemDark = event.matches;
      // Only update DOM if following system; never delete user's explicit override
      if (mode === "system") {
        syncFromState();
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      mode = readStoredTheme();
      syncFromState();
    };

    mediaQuery.addEventListener("change", handleMediaChange);
    window.addEventListener("storage", handleStorage);

    return () => {
      mediaQuery.removeEventListener("change", handleMediaChange);
      window.removeEventListener("storage", handleStorage);
      initialized = false;
    };
  }

  function setTheme(next: ThemeMode): void {
    mode = next;
    persistTheme(next);
    syncFromState();
  }

  function toggle(): void {
    const target: ResolvedTheme = isDark ? "light" : "dark";
    const matchesSystem = (target === "dark") === systemDark;
    // Revert to 'system' (remove stored override) when toggling back to OS preference
    setTheme(matchesSystem ? "system" : target);
  }

  function cycle(): void {
    const order: ThemeMode[] = ["system", "light", "dark"];
    const next = order[(order.indexOf(mode) + 1) % order.length];
    setTheme(next);
  }

  return {
    get mode() {
      return mode;
    },
    get resolved() {
      return resolved;
    },
    get isDark() {
      return isDark;
    },
    get systemDark() {
      return systemDark;
    },
    init,
    setTheme,
    toggle,
    cycle,
  };
}

export const themeService = createThemeService();
export const theme = themeService;
