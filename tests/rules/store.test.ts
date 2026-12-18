import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, disableNetwork, doc, enableNetwork, getDoc, getDocs, setDoc, waitForPendingWrites } from 'firebase/firestore';
import { createStore } from '../../src/data/store';
import { clientAs, closeClients, until } from './client';
import { seedUsers, testEnv } from './env';

let env: RulesTestEnvironment;
beforeAll(async () => { env = await testEnv(); });
afterAll(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await seedUsers(env, { own: 'owner', op: 'operator', exp: 'expert' });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'trees/t1'), { id: 't1', kind: 'tree', name: 'Big Maple', species: '', lat: 44.1, lon: -121.6, tapPlan: 'maybe', notes: '' });
    await setDoc(doc(db, 'tanks/k1'), { id: 'k1', name: 'Tank', lat: 44.1, lon: -121.6 });
  });
});
afterEach(closeClients);

async function serverDocs(name: string): Promise<Record<string, any>[]> {
  let out: Record<string, any>[] = [];
  await env.withSecurityRulesDisabled(async (ctx) => {
    out = (await getDocs(collection(ctx.firestore(), name))).docs.map((d) => d.data());
  });
  return out;
}

const who = { uid: 'op', role: 'operator', season: '2026-27' } as const;

describe('store', () => {
  it('logs resolve with the network off and reach the server once each', async () => {
    const db = clientAs('op');
    const store = createStore(db, who);
    await disableNetwork(db);
    const tree = await store.logTreeEvent({ treeId: 't1', season: '2026-27', kind: 'tap' });
    const tank = await store.logTankEvent({ tankId: 'k1', season: '2026-27', kind: 'collect', gallons: 2.5 });
    expect(tree).toMatchObject({ by: 'op', role: 'operator', kind: 'tap' });
    expect(tree.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(tank.gallons).toBe(2.5);
    expect(await serverDocs('treeEvents')).toHaveLength(0);
    await enableNetwork(db);
    await waitForPendingWrites(db);
    expect((await serverDocs('treeEvents')).map((e) => e.id)).toEqual([tree.id]);
    expect((await serverDocs('tankEvents')).map((e) => e.gallons)).toEqual([2.5]);
  });

  it('the same id twice is one event, offline, at once or after it was sent', async () => {
    const db = clientAs('op');
    const errors: string[] = [];
    const store = createStore(db, who, (m) => errors.push(m));
    const entry = { id: 'same', treeId: 't1', season: '2026-27', kind: 'note' as const, note: 'first' };
    await disableNetwork(db);
    await Promise.all([store.logTreeEvent(entry), store.logTreeEvent({ ...entry, note: 'second' })]);
    await enableNetwork(db);
    await waitForPendingWrites(db);
    await createStore(clientAs('op'), who, (m) => errors.push(m)).logTreeEvent({ ...entry, note: 'third' });
    await new Promise((r) => setTimeout(r, 500));
    expect((await serverDocs('treeEvents')).map((e) => e.note)).toEqual(['first']);
    expect(errors).toEqual([]);
  });

  it('pendingWriteCount goes 1 then 0', async () => {
    const db = clientAs('op');
    const store = createStore(db, who);
    const counts: number[] = [];
    const stop = store.pendingWriteCount((n) => counts.push(n));
    await until(() => counts.length > 0);
    await disableNetwork(db);
    await store.logTankEvent({ tankId: 'k1', season: '2026-27', kind: 'check' });
    await until(() => counts.at(-1) === 1);
    await enableNetwork(db);
    await until(() => counts.at(-1) === 0);
    expect(counts.slice(-2)).toEqual([1, 0]);
    stop();
  });

  it('a hose line walked offline counts as unsent until it syncs', async () => {
    const db = clientAs('op');
    const store = createStore(db, who);
    const counts: number[] = [];
    const stop = store.pendingWriteCount((n) => counts.push(n));
    await until(() => counts.length > 0);
    await disableNetwork(db);
    await store.addLine!({ id: 'line-walk', name: 'Walked', tankId: 'k1', route: [{ lat: 44.1, lon: -121.5 }, { lat: 44.1001, lon: -121.5 }] });
    await until(() => counts.at(-1) === 1);
    expect(counts.at(-1)).toBe(1);
    await enableNetwork(db);
    await until(() => counts.at(-1) === 0);
    expect((await serverDocs('lines')).map((l) => l.id)).toContain('line-walk');
    stop();
  });

  it('a tap plan set offline syncs later', async () => {
    const db = clientAs('op');
    const store = createStore(db, who);
    let plan = '';
    const stop = store.watchSites((s) => { plan = s.trees[0]?.tapPlan ?? ''; });
    await until(() => plan === 'maybe');
    await disableNetwork(db);
    await store.setTapPlan('t1', 'yes');
    await until(() => plan === 'yes');
    expect((await serverDocs('trees'))[0]!.tapPlan).toBe('maybe');
    await enableNetwork(db);
    await waitForPendingWrites(db);
    expect((await serverDocs('trees'))[0]!.tapPlan).toBe('yes');
    stop();
  });

  it('watchEvents gives this season only, with the server time as a number once sent', async () => {
    const db = clientAs('op');
    const store = createStore(db, who);
    let seen: { kind: string; serverAt?: number }[] = [];
    const stop = store.watchEvents('2026-27', (e) => { seen = e.treeEvents; });
    await store.logTreeEvent({ treeId: 't1', season: '2025-26', kind: 'check' });
    await store.logTreeEvent({ treeId: 't1', season: '2026-27', kind: 'tap' });
    await until(() => seen.length === 1 && typeof seen[0]!.serverAt === 'number');
    expect(seen.map((e) => e.kind)).toEqual(['tap']);
    stop();
  });

  it('says so when the server refuses an entry', async () => {
    const db = clientAs('exp');
    const errors: string[] = [];
    const store = createStore(db, { uid: 'exp', role: 'expert', season: '2026-27' }, (m) => errors.push(m));
    await store.logTankEvent({ tankId: 'k1', season: '2026-27', kind: 'check' });
    await until(() => errors.length === 1);
    expect(errors[0]).toMatch(/not saved/i);
    expect(await serverDocs('tankEvents')).toHaveLength(0);
  });

  it('shares forecast days so season totals can use them', async () => {
    const db = clientAs('op');
    const store = createStore(db, who);
    await store.saveWeather([{ date: '2027-01-02', lowF: 27, highF: 45 }]);
    await waitForPendingWrites(db);
    expect((await getDoc(doc(clientAs('exp'), 'weather/2027-01-02'))).data()).toEqual({ date: '2027-01-02', lowF: 27, highF: 45 });
  });
});
