import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import { collection, disableNetwork, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore';
import { createSession, type Session } from '../../src/auth/session';
import { closeClients, signedOutClient, until } from './client';
import { PROJECT, seedUsers, testEnv } from './env';

let env: RulesTestEnvironment;
beforeAll(async () => { env = await testEnv(); });
afterAll(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
  await seedUsers(env, { own: 'owner' });
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'invites/sam@example.com'), { email: 'sam@example.com', role: 'expert', invitedBy: 'own', createdAt: 1 });
  });
});
afterEach(closeClients);

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

function setup() {
  const { auth, db } = signedOutClient();
  const session = createSession({ auth, db, storage: memoryStorage(), continueUrl: 'http://localhost/' });
  return { auth, db, session };
}

async function linkFor(email: string): Promise<string> {
  const r = await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/oobCodes`);
  const { oobCodes } = (await r.json()) as { oobCodes: { email: string; oobLink: string }[] };
  return oobCodes.filter((c) => c.email === email).at(-1)!.oobLink;
}

async function serverDocs(name: string): Promise<Record<string, any>[]> {
  let out: Record<string, any>[] = [];
  await env.withSecurityRulesDisabled(async (ctx) => {
    out = (await getDocs(collection(ctx.firestore(), name))).docs.map((d) => d.data());
  });
  return out;
}

describe('sign-in', () => {
  it('an invited email signs in by link and gets the invited role', async () => {
    const { session } = setup();
    await session.sendSignInLink(' Sam@Example.com ');
    const link = await linkFor('sam@example.com');
    expect(session.isSignInLink(link)).toBe(true);
    const s = await session.completeSignIn(link);
    expect(s.role).toBe('expert');
    expect((await serverDocs('users')).find((u) => u.email === 'sam@example.com')?.role).toBe('expert');
    await until(() => true);
    const seen: (Session | null)[] = [];
    session.onSession((v) => seen.push(v));
    await until(() => seen.at(-1)?.uid === s.uid);
  });

  it('an invite that was already used says so, in plain words, instead of blaming the signal', async () => {
    const first = setup();
    await first.session.sendSignInLink('sam@example.com');
    const s = await first.session.completeSignIn(await linkFor('sam@example.com'));
    await env.withSecurityRulesDisabled(async (ctx) => { await deleteDoc(doc(ctx.firestore(), 'users', s.uid)); });
    const again = setup();
    await again.session.sendSignInLink('sam@example.com');
    await expect(again.session.completeSignIn(await linkFor('sam@example.com'))).rejects.toThrow(/already been used/i);
    expect(again.auth.currentUser).toBeNull();
  });

  it('a link opened on another phone asks for the email', async () => {
    const first = setup();
    await first.session.sendSignInLink('sam@example.com');
    const link = await linkFor('sam@example.com');
    const other = setup();
    await expect(other.session.completeSignIn(link)).rejects.toThrow(/type your email/i);
    expect((await other.session.completeSignIn(link, 'sam@example.com')).role).toBe('expert');
  });

  it('an uninvited email is refused in plain words and left signed out', async () => {
    const { auth, session } = setup();
    await session.sendSignInLink('nobody@example.com');
    await expect(session.completeSignIn(await linkFor('nobody@example.com'))).rejects.toThrow(/isn't on the list/i);
    expect(auth.currentUser).toBeNull();
    expect((await serverDocs('users')).map((u) => u.role)).toEqual(['owner']);
  });

  it('Google sign-in follows the same invite rule', async () => {
    const google = (auth: ReturnType<typeof setup>['auth'], email: string) => () =>
      signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })));
    const ok = setup();
    expect((await ok.session.signInWithGoogle(google(ok.auth, 'sam@example.com'))).role).toBe('expert');
    const no = setup();
    await expect(no.session.signInWithGoogle(google(no.auth, 'nobody@example.com'))).rejects.toThrow(/isn't on the list/i);
    expect(no.auth.currentUser).toBeNull();
  });

  it('a first Google sign-in starts the session once the profile is on the server (listener already open)', async () => {
    const { auth, session } = setup();
    const seen: (Session | null)[] = [];
    session.onSession((v) => seen.push(v)); // registered at boot, before anyone signs in, as main.ts does
    await session.signInWithGoogle(() =>
      signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: 'sam@example.com', email: 'sam@example.com', email_verified: true }))));
    await until(() => seen.some((v) => v?.role === 'expert'));
    expect((await serverDocs('users')).some((u) => u.email === 'sam@example.com'), 'profile is on the server').toBe(true);
  });

  it('a user who was turned off is signed out with the reason', async () => {
    const { auth, session } = setup();
    await session.sendSignInLink('sam@example.com');
    const { uid } = await session.completeSignIn(await linkFor('sam@example.com'));
    const seen: { s: Session | null; why?: string }[] = [];
    session.onSession((s, why) => seen.push({ s, why }));
    await until(() => seen.at(-1)?.s?.uid === uid);
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users', uid), { disabled: true }, { merge: true });
    });
    await until(() => seen.at(-1)?.s === null && /turned off/i.test(seen.at(-1)?.why ?? ''));
    expect(auth.currentUser).toBeNull();
  });

  it('a signed-in user stays signed in offline', async () => {
    const { db, session } = setup();
    await session.sendSignInLink('sam@example.com');
    const { uid } = await session.completeSignIn(await linkFor('sam@example.com'));
    let current: Session | null | undefined;
    const stop = session.onSession((s) => { current = s; });
    await until(() => current?.uid === uid);
    await disableNetwork(db);
    let offline: Session | null | undefined;
    const stopOffline = session.onSession((s) => { offline = s; });
    await until(() => offline?.uid === uid);
    expect(offline?.role).toBe('expert');
    stopOffline();
    stop();
  });

  it('records each sign-in in the audit log', async () => {
    const { session } = setup();
    await session.sendSignInLink('sam@example.com');
    const s = await session.completeSignIn(await linkFor('sam@example.com'));
    await new Promise((r) => setTimeout(r, 500));
    expect(await serverDocs('auditLog')).toMatchObject([{ by: s.uid, action: 'sign-in', role: 'expert' }]);
  });
});
