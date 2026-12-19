import { describe, expect, it, vi } from "vitest";
import {
  attemptChunkErrorReload,
  importWithRetry,
  isChunkLoadError,
} from "./chunkRecovery";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe("isChunkLoadError", () => {
  it("detects Vite/browser dynamic import failures", () => {
    expect(
      isChunkLoadError(
        new TypeError(
          "Failed to fetch dynamically imported module: https://dilumtharinda.tech/assets/Admin-Dzg3faIX.js"
        )
      )
    ).toBe(true);
    expect(isChunkLoadError(new Error("Importing a module script failed."))).toBe(true);
    expect(isChunkLoadError(new Error("error loading dynamically imported module"))).toBe(true);
    expect(isChunkLoadError(new Error("Unable to preload CSS for /assets/index.css"))).toBe(true);
  });

  it("ignores unrelated runtime errors", () => {
    expect(isChunkLoadError(new TypeError("Cannot read properties of undefined"))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });
});

describe("attemptChunkErrorReload", () => {
  it("reloads once and prevents infinite reload loops within the cooldown window", () => {
    const storage = createMemoryStorage();
    const reload = vi.fn();
    let currentTime = 100_000;

    expect(
      attemptChunkErrorReload({ now: () => currentTime, storage, reload })
    ).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);

    // Immediate second attempt within cooldown should be blocked
    currentTime += 3_000;
    expect(
      attemptChunkErrorReload({ now: () => currentTime, storage, reload })
    ).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);

    // After cooldown expires, reload is allowed again
    currentTime += 20_000;
    expect(
      attemptChunkErrorReload({ now: () => currentTime, storage, reload })
    ).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
});

describe("importWithRetry", () => {
  it("recovers when a transient chunk fetch succeeds on retry", async () => {
    const storage = createMemoryStorage();
    const reload = vi.fn();
    const importer = vi
      .fn<() => Promise<{ default: string }>>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch dynamically imported module"))
      .mockResolvedValueOnce({ default: "ok" });

    const result = await importWithRetry(importer, {
      retries: 1,
      retryDelayMs: 0,
      env: { storage, reload },
    });

    expect(result).toEqual({ default: "ok" });
    expect(importer).toHaveBeenCalledTimes(2);
    expect(reload).not.toHaveBeenCalled();
  });

  it("rethrows non-chunk errors immediately without retrying or reloading", async () => {
    const storage = createMemoryStorage();
    const reload = vi.fn();
    const importer = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValue(new Error("Syntax error in component"));

    await expect(
      importWithRetry(importer, {
        retries: 2,
        retryDelayMs: 0,
        env: { storage, reload },
      })
    ).rejects.toThrow("Syntax error in component");

    expect(importer).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
  });

  it("rethrows chunk error if reload cooldown is already active", async () => {
    const storage = createMemoryStorage();
    const reload = vi.fn();
    const now = () => 50_000;

    // Simulate a recent reload already having occurred
    attemptChunkErrorReload({ now, storage, reload });
    expect(reload).toHaveBeenCalledTimes(1);

    const importer = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValue(new TypeError("Failed to fetch dynamically imported module"));

    await expect(
      importWithRetry(importer, {
        retries: 1,
        retryDelayMs: 0,
        env: { now, storage, reload },
      })
    ).rejects.toThrow("Failed to fetch dynamically imported module");

    expect(importer).toHaveBeenCalledTimes(2);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
