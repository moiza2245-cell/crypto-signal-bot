// Tiny in-memory TTL cache with request de-duplication.
// Used to keep the heavy multi-coin scan cheap while still refreshing
// continuously (the "runs 24/7" behaviour) on a short cadence.

type Entry<T> = { data: T; expires: number };
const store = new Map<string, Entry<unknown>>();
const pending = new Map<string, Promise<unknown>>();

export async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.expires > now) return hit.data as T;

  const existing = pending.get(key);
  if (existing) return existing as Promise<T>;

  const run = (async () => {
    try {
      const data = await fn();
      store.set(key, { data, expires: Date.now() + ttlMs });
      return data;
    } finally {
      pending.delete(key);
    }
  })();

  pending.set(key, run);
  return run as Promise<T>;
}

export function getCacheMeta(key: string): { fresh: boolean; expires: number } | null {
  const hit = store.get(key);
  if (!hit) return null;
  return { fresh: hit.expires > Date.now(), expires: hit.expires };
}

// Direct write — used by the background warmer to keep caches fresh so every
// request is an instant cache hit (no fetch latency on the critical path).
export function setCache<T>(key: string, data: T, ttlMs: number): void {
  store.set(key, { data, expires: Date.now() + ttlMs });
}
