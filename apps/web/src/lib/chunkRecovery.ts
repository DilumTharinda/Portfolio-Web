import { lazy, type ComponentType, type LazyExoticComponent } from "react";

const CHUNK_RELOAD_STORAGE_KEY = "portfolio_chunk_reload_at";
const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /importing a module script failed/i,
  /loading chunk [\w-]+ failed/i,
  /loading css chunk [\w-]+ failed/i,
  /unable to preload css/i,
];

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;

  if (typeof error === "string") {
    return CHUNK_ERROR_PATTERNS.some(pattern => pattern.test(error));
  }

  if (typeof error === "object") {
    const err = error as { name?: unknown; message?: unknown };
    if (err.name === "ChunkLoadError") return true;
    if (typeof err.message === "string") {
      return CHUNK_ERROR_PATTERNS.some(pattern => pattern.test(err.message as string));
    }
  }

  return false;
}

export interface ChunkReloadEnv {
  now?: () => number;
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
  reload?: () => void;
}

/**
 * Triggers a one-time page reload to fetch the latest deployment manifest when a
 * stale hashed JS/CSS chunk fails to load. Guarded by a short cooldown in
 * sessionStorage so offline states can never cause an infinite reload loop.
 */
export function attemptChunkErrorReload(env?: ChunkReloadEnv): boolean {
  const now = env?.now ?? (() => Date.now());
  const storage =
    env && "storage" in env
      ? env.storage
      : typeof window !== "undefined"
        ? window.sessionStorage
        : null;
  const reload =
    env?.reload ??
    (() => {
      if (typeof window !== "undefined") {
        window.location.reload();
      }
    });

  if (!storage) return false;

  try {
    const lastAttemptRaw = storage.getItem(CHUNK_RELOAD_STORAGE_KEY);
    const lastAttempt = lastAttemptRaw ? Number(lastAttemptRaw) : 0;
    const currentTime = now();

    if (Number.isFinite(lastAttempt) && lastAttempt > 0 && currentTime - lastAttempt < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }

    storage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(currentTime));
  } catch {
    // If sessionStorage is unavailable (e.g., strict privacy mode), avoid blind reload loops.
    return false;
  }

  reload();
  return true;
}

export interface LazyRetryOptions {
  retries?: number;
  retryDelayMs?: number;
  env?: ChunkReloadEnv;
}

export async function importWithRetry<T>(
  importer: () => Promise<T>,
  options: LazyRetryOptions = {}
): Promise<T> {
  const retries = options.retries ?? 1;
  const retryDelayMs = options.retryDelayMs ?? 350;

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await importer();
    } catch (error) {
      lastError = error;

      if (!isChunkLoadError(error)) {
        throw error;
      }

      if (attempt < retries) {
        await new Promise(resolve => setTimeout(resolve, retryDelayMs * (attempt + 1)));
      }
    }
  }

  if (attemptChunkErrorReload(options.env)) {
    // Keep Suspense mounted while the browser navigates/reloads to avoid flashing the ErrorBoundary.
    return new Promise<T>(() => {});
  }

  throw lastError;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  options?: LazyRetryOptions
): LazyExoticComponent<T> {
  return lazy(() => importWithRetry(importer, options));
}

export function installVitePreloadErrorHandler(): void {
  if (typeof window === "undefined") return;

  window.addEventListener("vite:preloadError", event => {
    if (attemptChunkErrorReload()) {
      event.preventDefault();
    }
  });
}
