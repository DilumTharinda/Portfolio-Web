// Tiny in-memory TTL cache for public read endpoints.
// Cleared whenever an admin mutation (or a public like) succeeds, so edits show up immediately
// on the same instance; other serverless instances catch up within TTL_MS.
const TTL_MS = 30_000;
const store = new Map<string, { value: unknown; expires: number }>();

export async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;
  const value = await load();
  store.set(key, { value, expires: Date.now() + TTL_MS });
  return value;
}

export function clearPublicCache() {
  store.clear();
}
