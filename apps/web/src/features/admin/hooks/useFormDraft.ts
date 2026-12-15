import { useCallback, useEffect, useRef } from "react";

const STORAGE_PREFIX = "portfolio_admin_draft:";

export function readFormDraft<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; data?: T };
    return parsed?.data ?? null;
  } catch {
    return null;
  }
}

export function clearFormDraft(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(`${STORAGE_PREFIX}${key}`);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Automatically persists open Admin Add/Edit form fields into sessionStorage (debounced)
 * so even an unexpected browser refresh restores the user's unsaved work.
 */
export function useFormDraftAutosave<T>(params: {
  key: string;
  enabled: boolean;
  data: T;
  hasContent: boolean;
}) {
  const { key, enabled, data, hasContent } = params;
  const latestRef = useRef(data);

  useEffect(() => {
    latestRef.current = data;
  }, [data]);

  useEffect(() => {
    if (!enabled || !hasContent || typeof window === "undefined") return;
    const timer = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(
          `${STORAGE_PREFIX}${key}`,
          JSON.stringify({ savedAt: Date.now(), data: latestRef.current })
        );
      } catch {
        // Ignore quota errors
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [key, enabled, hasContent, data]);

  const clear = useCallback(() => {
    clearFormDraft(key);
  }, [key]);

  return { clear };
}
