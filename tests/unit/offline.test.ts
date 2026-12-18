import { afterEach, describe, expect, it, vi } from 'vitest';
import { OFFLINE_KEY, TILE_CACHE, readRecord, removeTiles, saveTiles } from '../../src/map/offline';

function fakeCaches() {
  const store = new Map<string, Response>();
  const cache = {
    match: async (u: string) => store.get(u),
    put: async (u: string, r: Response) => { store.set(u, r); },
  };
  const deleted: string[] = [];
  vi.stubGlobal('caches', { open: async (n: string) => { expect(n).toBe(TILE_CACHE); return cache; }, delete: async (n: string) => { deleted.push(n); return true; } });
  return { store, deleted };
}
afterEach(() => vi.unstubAllGlobals());

describe('saving tiles', () => {
  it('fetches each address once in CORS mode, stores real copies, and reports progress to the end', async () => {
    const { store } = fakeCaches();
    const modes: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => { modes.push(`${init.mode}/${init.credentials}`); return new Response(new Uint8Array(100)); }));
    const seen: number[] = [];
    const r = await saveTiles(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], (p) => seen.push(p.done), new AbortController().signal);
    expect(r).toEqual({ saved: 8, failed: 0, bytes: 800 });
    expect([...store.keys()].sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
    expect(new Set(modes)).toEqual(new Set(['cors/omit']));
    expect(Math.max(...seen)).toBe(8);
  });
  it('counts a missing tile as failed and carries on', async () => {
    fakeCaches();
    vi.stubGlobal('fetch', vi.fn(async (u: string) => (u === 'bad' ? new Response('', { status: 404 }) : new Response(new Uint8Array(10)))));
    const r = await saveTiles(['ok1', 'bad', 'ok2'], () => undefined, new AbortController().signal);
    expect(r.saved).toBe(2);
    expect(r.failed).toBe(1);
  });
  it('does not fetch again what is already saved', async () => {
    const { store } = fakeCaches();
    store.set('have', new Response('x'));
    const f = vi.fn(async () => new Response(new Uint8Array(5)));
    vi.stubGlobal('fetch', f);
    const r = await saveTiles(['have', 'new'], () => undefined, new AbortController().signal);
    expect(f).toHaveBeenCalledTimes(1);
    expect(r.saved).toBe(2);
  });
  it('stops fetching once told to', async () => {
    fakeCaches();
    const ctl = new AbortController();
    const f = vi.fn(async () => { ctl.abort(); return new Response(new Uint8Array(5)); });
    vi.stubGlobal('fetch', f);
    await saveTiles(Array.from({ length: 200 }, (_, i) => `u${i}`), () => undefined, ctl.signal);
    expect(f.mock.calls.length).toBeLessThan(20);
  });
});

describe('removing and remembering', () => {
  it('deletes the tile cache', async () => {
    const { deleted } = fakeCaches();
    await removeTiles();
    expect(deleted).toEqual([TILE_CACHE]);
  });
  it('reads the note of what was saved, and shrugs at junk', () => {
    const at = (v: string | null) => readRecord({ getItem: (k: string) => (k === OFFLINE_KEY ? v : null) });
    expect(at(JSON.stringify({ at: 5, tiles: 9, bytes: 3, layers: ['topo'] }))).toEqual({ at: 5, tiles: 9, bytes: 3, layers: ['topo'] });
    expect(at(null)).toBeNull();
    expect(at('')).toBeNull();
    expect(at('{not json')).toBeNull();
    expect(at('{"at":"x"}')).toBeNull();
  });
});
