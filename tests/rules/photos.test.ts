// Photos: kept offline, sent once, readable by any active person, never changed or removed.
// Needs the emulators: `npm run test:rules`.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, disableNetwork, doc, enableNetwork, getDocs, serverTimestamp, setDoc, updateDoc, waitForPendingWrites } from 'firebase/firestore';
import { MAX_BYTES, PHOTO_PREFIX } from '../../src/domain/photo';
import { createStore } from '../../src/data/store';
import { clientAs, closeClients } from './client';
import { dbAs, seedUsers, testEnv } from './env';

let env: RulesTestEnvironment;
beforeAll(async () => { env = await testEnv(); });
afterAll(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await seedUsers(env, { own: 'owner', op: 'operator', exp: 'expert', off: 'operator' });
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'users', 'off'), { email: 'off@example.com', role: 'operator', createdAt: 1, disabled: true });
  });
});
afterEach(closeClients);

const jpeg = (bytes: number) => `${PHOTO_PREFIX}${Buffer.alloc(bytes, 1).toString('base64')}`;
const photo = (uid: string, role: string, data = jpeg(300)) =>
  ({ id: 'p1', at: 1, by: uid, role, data, serverAt: serverTimestamp() });

describe('photos rules', () => {
  it.each([['own', 'owner'], ['op', 'operator'], ['exp', 'expert']])('lets %s add a photo as themselves', async (uid, role) => {
    await assertSucceeds(setDoc(doc(dbAs(env, uid), 'photos/p1'), photo(uid, role)));
  });
  it('refuses a photo in someone else\'s name or with another role', async () => {
    await assertFails(setDoc(doc(dbAs(env, 'op'), 'photos/p1'), photo('own', 'operator')));
    await assertFails(setDoc(doc(dbAs(env, 'op'), 'photos/p1'), photo('op', 'owner')));
  });
  it('refuses a photo from a switched-off person or someone signed out', async () => {
    await assertFails(setDoc(doc(dbAs(env, 'off'), 'photos/p1'), photo('off', 'operator')));
    await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), 'photos/p1'), photo('op', 'operator')));
  });
  it('refuses anything that is not a JPEG data URL, or has extra fields, or a bad id', async () => {
    const db = dbAs(env, 'op');
    await assertFails(setDoc(doc(db, 'photos/p1'), photo('op', 'operator', 'data:text/html;base64,AAAA')));
    await assertFails(setDoc(doc(db, 'photos/p1'), photo('op', 'operator', `${PHOTO_PREFIX}AAAA"onerror="x`)));
    await assertFails(setDoc(doc(db, 'photos/p1'), { ...photo('op', 'operator'), extra: 1 }));
    await assertFails(setDoc(doc(db, 'photos/p2'), photo('op', 'operator')));
  });
  it('takes a photo at the size limit and refuses one over the rules\' cap', async () => {
    await assertSucceeds(setDoc(doc(dbAs(env, 'op'), 'photos/p1'), photo('op', 'operator', jpeg(MAX_BYTES))));
    await assertFails(setDoc(doc(dbAs(env, 'op'), 'photos/p1'), photo('op', 'operator', jpeg(730_000))));
  });
  it('lets any active person read it, and nobody change or remove it', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'photos/p1'), { id: 'p1', at: 1, by: 'op', role: 'operator', data: jpeg(300), serverAt: new Date() });
    });
    for (const uid of ['own', 'op', 'exp']) await assertSucceeds(getDocs(collection(dbAs(env, uid), 'photos')));
    await assertFails(getDocs(collection(dbAs(env, 'off'), 'photos')));
    for (const uid of ['own', 'op']) {
      await assertFails(updateDoc(doc(dbAs(env, uid), 'photos/p1'), { data: jpeg(100) }));
      await assertFails(deleteDoc(doc(dbAs(env, uid), 'photos/p1')));
    }
  });
});

describe('photos in the store', () => {
  it('saves with the network off and reaches the server once, readable by another phone', async () => {
    const db = clientAs('op');
    const store = createStore(db, { uid: 'op', role: 'operator', season: '2026-27' });
    await disableNetwork(db);
    const id = await store.savePhoto(jpeg(300));
    expect(await store.loadPhoto(id)).toBe(jpeg(300)); // from this phone's own copy
    await enableNetwork(db);
    await waitForPendingWrites(db);
    const other = createStore(clientAs('exp'), { uid: 'exp', role: 'expert', season: '2026-27' });
    expect(await other.loadPhoto(id)).toBe(jpeg(300));
  });
  it('refuses to save what is not a photo', async () => {
    const store = createStore(clientAs('op'), { uid: 'op', role: 'operator', season: '2026-27' });
    await expect(store.savePhoto('data:text/html;base64,AAAA')).rejects.toThrow();
  });
});
