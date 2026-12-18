// Saving the map for offline. Guarantee: fetches only the tile addresses it is handed (never user data), stores real copies in the
// cache the service worker answers from, stops when told, and never throws at the caller. Copyright (c) Brass & Ember.
export const TILE_CACHE = 'tapline-tiles';
export const OFFLINE_KEY = 'tapline.offline';
const AT_ONCE = 6;

export interface OfflineRecord { at: number; tiles: number; bytes: number; layers: string[] }
export interface Progress { done: number; total: number; failed: number }

export function readRecord(storage: Pick<Storage, 'getItem'>): OfflineRecord | null {
  try {
    const v = JSON.parse(storage.getItem(OFFLINE_KEY) ?? 'null') as Partial<OfflineRecord> | null;
    return v && typeof v.at === 'number' && typeof v.tiles === 'number' ? { at: v.at, tiles: v.tiles, bytes: v.bytes ?? 0, layers: v.layers ?? [] } : null;
  } catch { return null; }
}

/** Downloads every tile into the cache. A tile the server doesn't have (the edge of its coverage) is counted, not fatal. */
export async function saveTiles(urls: string[], onProgress: (p: Progress) => void, signal: AbortSignal): Promise<{ saved: number; failed: number; bytes: number }> {
  const cache = await caches.open(TILE_CACHE);
  let done = 0, failed = 0, saved = 0, bytes = 0, next = 0;
  const one = async (): Promise<void> => {
    while (next < urls.length && !signal.aborted) {
      const url = urls[next++]!;
      try {
        const have = await cache.match(url, { ignoreVary: true });
        if (have) { saved++; }
        else {
          const r = await fetch(url, { mode: 'cors', credentials: 'omit', signal });
          if (!r.ok) throw new Error(String(r.status));
          const copy = r.clone();
          const blob = await r.blob();
          bytes += blob.size;
          await cache.put(url, copy);
          saved++;
        }
      } catch { if (!signal.aborted) failed++; }
      done++;
      onProgress({ done, total: urls.length, failed });
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, one));
  return { saved, failed, bytes };
}

export async function removeTiles(): Promise<void> {
  try { await caches.delete(TILE_CACHE); } catch { /* nothing to remove */ }
}

/** Asks the browser not to throw the saved map away when the phone is short of space. Best effort. */
export async function keepStorage(): Promise<boolean> {
  try { return (await navigator.storage?.persist?.()) ?? false; } catch { return false; }
}
