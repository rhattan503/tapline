import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/data/firebase';

const config = { apiKey: 'k', projectId: 'p', appId: 'a', authDomain: 'p.firebaseapp.com' };
function memory(seed: Record<string, string> = {}) {
  const m = new Map(Object.entries(seed));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}
const answers = (body: unknown, ok = true) => (async () => ({ ok, json: async () => body })) as unknown as typeof fetch;
const offline = (async () => { throw new TypeError('offline'); }) as unknown as typeof fetch;

describe('loadConfig', () => {
  it('takes a config given at build time without asking the network', async () => {
    expect(await loadConfig({ env: JSON.stringify(config), fetch: offline, storage: memory() })).toEqual(config);
  });
  it('asks Hosting, then remembers it for a start with no signal', async () => {
    const storage = memory();
    expect(await loadConfig({ fetch: answers(config), storage })).toEqual(config);
    expect(await loadConfig({ fetch: offline, storage })).toEqual(config);
  });
  it('says in plain words when there is no config at all', async () => {
    await expect(loadConfig({ fetch: offline, storage: memory() })).rejects.toThrow(/signal/i);
    await expect(loadConfig({ fetch: answers({}, false), storage: memory() })).rejects.toThrow(/signal/i);
    await expect(loadConfig({ fetch: answers({ hello: 1 }), storage: memory() })).rejects.toThrow(/signal/i);
  });
});
