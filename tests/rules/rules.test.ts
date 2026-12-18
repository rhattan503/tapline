import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch,
} from 'firebase/firestore';
import type { Role } from '../../src/domain/types';
import { dbAs, emailOf, seedUsers, testEnv } from './env';

let env: RulesTestEnvironment;
beforeAll(async () => { env = await testEnv(); });
afterAll(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await seedUsers(env, { own: 'owner', op: 'operator', exp: 'expert' });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'trees/t1'), { id: 't1', kind: 'tree', name: 'Big Maple', species: 'bigleaf maple', lat: 44.1, lon: -121.6, tapPlan: 'maybe', notes: '' });
    await setDoc(doc(db, 'lines/l1'), { id: 'l1', name: 'A', tankId: 'k1', route: [] });
    await setDoc(doc(db, 'tanks/k1'), { id: 'k1', name: 'Tank', lat: 44.1, lon: -121.6 });
    await setDoc(doc(db, 'reports/2026-27'), { html: 'x' });
    await setDoc(doc(db, 'treeEvents/e1'), { id: 'e1', treeId: 't1', season: '2026-27', kind: 'tap', at: 1, by: 'op', role: 'operator' });
    await setDoc(doc(db, 'tankEvents/k-e1'), { id: 'k-e1', tankId: 'k1', season: '2026-27', kind: 'check', at: 1, by: 'op', role: 'operator' });
    await setDoc(doc(db, 'auditLog/a1'), { id: 'a1', at: 1, by: 'own', role: 'owner', action: 'invite' });
  });
});

let n = 0;
const ev = (by: string, role: Role, extra: Record<string, unknown>) => {
  const id = `id-${++n}`;
  return { id, season: '2026-27', at: 1_800_000_000_000, serverAt: serverTimestamp(), by, role, ...extra };
};
type Db = ReturnType<typeof dbAs>;
const treeEv = (db: Db, by: string, role: Role, extra: Record<string, unknown> = {}) => {
  const e = ev(by, role, { treeId: 't1', kind: 'note', ...extra });
  return setDoc(doc(db, 'treeEvents', e.id), e);
};
const tankEv = (db: Db, by: string, role: Role, extra: Record<string, unknown> = {}) => {
  const e = ev(by, role, { tankId: 'k1', kind: 'check', ...extra });
  return setDoc(doc(db, 'tankEvents', e.id), e);
};

describe('signed out and uninvited', () => {
  it('signed-out reads and writes are denied', async () => {
    const db = env.unauthenticatedContext().firestore();
    for (const path of ['trees/t1', 'tanks/k1', 'users/own', 'treeEvents/e1', 'weather/2027-01-01', 'reports/2026-27']) {
      await assertFails(getDoc(doc(db, path)));
    }
    await assertFails(setDoc(doc(db, 'trees/t2'), { id: 't2' }));
  });
  it('a signed-in account with no user doc reads nothing', async () => {
    const db = dbAs(env, 'stranger');
    await assertFails(getDoc(doc(db, 'trees/t1')));
    await assertFails(getDocs(collection(db, 'treeEvents')));
  });
  it('a disabled user loses access at once', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => { await updateDoc(doc(ctx.firestore(), 'users/op'), { disabled: true }); });
    const db = dbAs(env, 'op');
    await assertFails(getDoc(doc(db, 'trees/t1')));
    await assertFails(treeEv(db, 'op', 'operator'));
    await assertSucceeds(getDoc(doc(db, 'users/op'))); // so the app can say why
  });
});

describe('accounts and invites', () => {
  const invite = () => env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'invites', emailOf('new')), { email: emailOf('new'), role: 'expert', invitedBy: 'own', createdAt: 1 });
  });
  const profile = (role: Role, email = emailOf('new')) => ({ email, role, createdAt: 2 });

  // First sign-in as the app does it: the profile and the invite's uid stamp in one batch.
  const spend = (db: ReturnType<typeof dbAs>, uid: string, data: object) => {
    const b = writeBatch(db);
    b.set(doc(db, 'users', uid), data);
    b.update(doc(db, 'invites', emailOf('new')), { uid });
    return b.commit();
  };
  it('an invited person creates their own user doc with the invited role', async () => {
    await invite();
    const db = dbAs(env, 'new');
    await assertSucceeds(getDoc(doc(db, 'invites', emailOf('new'))));
    await assertSucceeds(spend(db, 'new', profile('expert')));
  });
  it('an invite is spent once: a stale one cannot bring back a removed or demoted profile', async () => {
    await invite();
    await assertSucceeds(spend(dbAs(env, 'new'), 'new', profile('expert')));
    // The profile goes away (console clean-up) and the owner never touched the invite: it must not mint another.
    await env.withSecurityRulesDisabled(async (ctx) => { await deleteDoc(doc(ctx.firestore(), 'users/new')); });
    await assertFails(spend(dbAs(env, 'new'), 'new', profile('expert')));
    await assertFails(setDoc(doc(dbAs(env, 'new'), 'users/new'), profile('expert')));
  });
  it('a profile cannot be made without stamping the invite, nor with someone else\'s uid', async () => {
    await invite();
    await assertFails(setDoc(doc(dbAs(env, 'new'), 'users/new'), profile('expert')));
    const db = dbAs(env, 'new');
    const b = writeBatch(db);
    b.set(doc(db, 'users/new'), profile('expert'));
    b.update(doc(db, 'invites', emailOf('new')), { uid: 'someone-else' });
    await assertFails(b.commit());
  });
  it('the owner rewriting a spent invite cannot clear its stamp, but can delete it', async () => {
    await invite();
    await assertSucceeds(spend(dbAs(env, 'new'), 'new', profile('expert')));
    const own = dbAs(env, 'own');
    const fresh = { email: emailOf('new'), role: 'owner', invitedBy: 'own', createdAt: 3 };
    await assertFails(setDoc(doc(own, 'invites', emailOf('new')), fresh));
    await assertSucceeds(setDoc(doc(own, 'invites', emailOf('new')), { ...fresh, role: 'operator' }, { merge: true }));
    await assertSucceeds(deleteDoc(doc(own, 'invites', emailOf('new'))));
  });
  it('the invited role cannot be raised, borrowed, or claimed unverified', async () => {
    await invite();
    // Each attempt stamps the invite as a real sign-in does, so only the thing under test can refuse it.
    await assertFails(spend(dbAs(env, 'new'), 'new', profile('owner')));
    await assertFails(spend(dbAs(env, 'new', emailOf('new'), false), 'new', profile('expert')));
    await assertFails(spend(dbAs(env, 'new'), 'someone-else', profile('expert')));
    await assertFails(spend(dbAs(env, 'new'), 'new', { ...profile('expert'), extra: 1 }));
    await assertSucceeds(spend(dbAs(env, 'new'), 'new', profile('expert'))); // and the invite was still unspent after the refusals
    await assertFails(getDoc(doc(dbAs(env, 'other'), 'invites', emailOf('new'))));
  });
  it('without an invite nobody can create a user doc', async () => {
    await assertFails(setDoc(doc(dbAs(env, 'new'), 'users/new'), profile('expert')));
  });
  it('only the owner manages invites and users', async () => {
    const own = dbAs(env, 'own');
    await assertSucceeds(setDoc(doc(own, 'invites', 'x@example.com'), { email: 'x@example.com', role: 'operator', invitedBy: 'own', createdAt: 1 }));
    await assertSucceeds(getDocs(collection(own, 'users')));
    for (const uid of ['op', 'exp']) {
      const db = dbAs(env, uid);
      await assertFails(setDoc(doc(db, 'invites', 'y@example.com'), { email: 'y@example.com', role: 'owner', invitedBy: uid, createdAt: 1 }));
      await assertFails(updateDoc(doc(db, 'users', uid), { role: 'owner' }));
      await assertFails(getDoc(doc(db, 'users/own')));
      await assertFails(getDocs(collection(db, 'users')));
    }
    await assertSucceeds(updateDoc(doc(own, 'users/op'), { disabled: true }));
    await assertSucceeds(updateDoc(doc(own, 'users/exp'), { role: 'operator' }));
  });
  it('the owner cannot lock themselves out, and nobody deletes a user', async () => {
    const own = dbAs(env, 'own');
    await assertFails(updateDoc(doc(own, 'users/own'), { disabled: true }));
    await assertFails(updateDoc(doc(own, 'users/own'), { role: 'expert' }));
    await assertFails(deleteDoc(doc(own, 'users/op')));
  });
});

describe('sites', () => {
  it('everyone with a role reads trees, lines and tanks', async () => {
    for (const uid of ['own', 'op', 'exp']) {
      const db = dbAs(env, uid);
      for (const path of ['trees/t1', 'lines/l1', 'tanks/k1']) await assertSucceeds(getDoc(doc(db, path)));
    }
  });
  it('the owner writes trees, lines and tanks', async () => {
    const own = dbAs(env, 'own');
    await assertSucceeds(updateDoc(doc(own, 'trees/t1'), { name: 'Renamed' }));
    await assertSucceeds(setDoc(doc(own, 'lines/l2'), { id: 'l2', name: 'B', tankId: 'k1', route: [] }));
    await assertSucceeds(setDoc(doc(own, 'tanks/k2'), { id: 'k2', name: 'T2', lat: 1, lon: 1 }));
  });
  it('an operator brings in and edits sites under their own id, and removes none', async () => {
    const op = dbAs(env, 'op');
    await assertSucceeds(updateDoc(doc(op, 'trees/t1'), { tapPlan: 'yes' }));
    await assertSucceeds(updateDoc(doc(op, 'trees/t1'), { name: 'Renamed' }));
    await assertSucceeds(setDoc(doc(op, 'trees/t9'), { id: 't9', kind: 'tree', name: 'New', species: '', lat: 44.1, lon: -121.6, tapPlan: 'maybe', notes: '' }));
    await assertSucceeds(setDoc(doc(op, 'lines/l9'), { id: 'l9', name: 'C', tankId: 'k1', route: [] }));
    await assertSucceeds(setDoc(doc(op, 'tanks/k9'), { id: 'k9', name: 'T9', lat: 1, lon: 1 }));
    await assertSucceeds(updateDoc(doc(op, 'trees/t1'), { dbhIn: 14.5 }));
    for (const bad of [{ dbhIn: 0 }, { dbhIn: 121 }, { dbhIn: '14' }, { tapPlan: 'sure' }, { kind: 'bomb' }, { lat: 95 }, { lon: 'x' }, { name: 'x'.repeat(201) }]) {
      await assertFails(updateDoc(doc(op, 'trees/t1'), bad));
    }
    await assertFails(setDoc(doc(op, 'tanks/k8'), { id: 'k8', name: 'T', lat: 'far', lon: 1 }));
    await assertSucceeds(setDoc(doc(op, 'lines/l10'), { id: 'l10', name: 'Long', tankId: 'k1', route: Array.from({ length: 5000 }, (_, i) => ({ lat: 44.1, lon: -121.5 + i / 1e6 })) }));
    await assertFails(setDoc(doc(op, 'lines/l8'), { id: 'l8', name: 'L', tankId: 'k1', route: 'nope' }));
    await assertFails(setDoc(doc(op, 'trees/t8'), { id: 'someone-else', name: 'Mismatch' }));
    await assertFails(setDoc(doc(op, 'trees/t7'), { name: 'No id' }));
    await assertFails(deleteDoc(doc(op, 'trees/t1')));
    await assertFails(deleteDoc(doc(op, 'tanks/k1')));
    await assertSucceeds(updateDoc(doc(op, 'lines/l1'), { name: 'Renamed line' }));
    await assertFails(updateDoc(doc(op, 'lines/l1'), { name: 'x'.repeat(201) }));
    await assertSucceeds(deleteDoc(doc(op, 'lines/l1')));
  });
  it('an operator records only a Gaia import or a research export in the audit log', async () => {
    const op = dbAs(env, 'op');
    const entry = (action: string, id: string) => ({ id, at: 1, serverAt: serverTimestamp(), by: 'op', role: 'operator', action });
    await assertSucceeds(setDoc(doc(op, 'auditLog/op1'), entry('import', 'op1')));
    await assertSucceeds(setDoc(doc(op, 'auditLog/op2'), entry('export-research', 'op2')));
    await assertFails(setDoc(doc(op, 'auditLog/op3'), entry('invite', 'op3')));
    await assertFails(setDoc(doc(op, 'auditLog/op4'), entry('export', 'op4')));
    await assertFails(getDoc(doc(op, 'auditLog/op1')));
  });
  it('an expert changes no site', async () => {
    await assertFails(updateDoc(doc(dbAs(env, 'exp'), 'trees/t1'), { tapPlan: 'yes' }));
    await assertFails(updateDoc(doc(dbAs(env, 'exp'), 'lines/l1'), { name: 'x' }));
    await assertFails(deleteDoc(doc(dbAs(env, 'exp'), 'lines/l1')));
  });
});

describe('the sugarbush outline', () => {
  const ring = [{ lat: 44.1, lon: -121.5 }, { lat: 44.1, lon: -121.499 }, { lat: 44.101, lon: -121.499 }];
  it('everyone with a role reads it', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), 'areas/sugarbush'), { id: 'sugarbush', name: 'Outline', ring }); });
    for (const uid of ['own', 'op', 'exp']) await assertSucceeds(getDoc(doc(dbAs(env, uid), 'areas/sugarbush')));
  });
  it('the owner and an operator write a good ring under its own id; an expert does not', async () => {
    await assertSucceeds(setDoc(doc(dbAs(env, 'own'), 'areas/sugarbush'), { id: 'sugarbush', name: 'Outline', ring }));
    await assertSucceeds(setDoc(doc(dbAs(env, 'op'), 'areas/sugarbush'), { id: 'sugarbush', name: 'Outline', ring }));
    await assertFails(setDoc(doc(dbAs(env, 'exp'), 'areas/sugarbush'), { id: 'sugarbush', name: 'Outline', ring }));
  });
  it('refuses a ring that is not a list, too short, too long, or an operator write under another id', async () => {
    const op = dbAs(env, 'op');
    await assertFails(setDoc(doc(op, 'areas/sugarbush'), { id: 'sugarbush', name: 'O', ring: 'nope' }));
    await assertFails(setDoc(doc(op, 'areas/sugarbush'), { id: 'sugarbush', name: 'O', ring: ring.slice(0, 2) }));
    await assertFails(setDoc(doc(op, 'areas/sugarbush'), { id: 'sugarbush', name: 'O', ring: Array.from({ length: 5001 }, () => ring[0]) }));
    await assertFails(setDoc(doc(op, 'areas/sugarbush'), { id: 'other', name: 'O', ring }));
  });
  it('only the owner removes it', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), 'areas/sugarbush'), { id: 'sugarbush', name: 'Outline', ring }); });
    await assertFails(deleteDoc(doc(dbAs(env, 'op'), 'areas/sugarbush')));
    await assertSucceeds(deleteDoc(doc(dbAs(env, 'own'), 'areas/sugarbush')));
  });
});

describe('tree events', () => {
  it('owner and operator create every kind', async () => {
    for (const [uid, role] of [['own', 'owner'], ['op', 'operator']] as const) {
      for (const kind of ['tap', 'check', 'pause', 'resume', 'remove', 'note', 'problem', 'measure']) {
        await assertSucceeds(treeEv(dbAs(env, uid), uid, role, { kind }));
      }
    }
  });
  it('Brix goes only on a measurement, within 0.1 to 15 with one decimal', async () => {
    const db = dbAs(env, 'exp');
    for (const brix of [0.1, 1.2, 15]) await assertSucceeds(treeEv(db, 'exp', 'expert', { kind: 'measure', brix }));
    for (const brix of [0, 16, 1.25, '1.2']) await assertFails(treeEv(db, 'exp', 'expert', { kind: 'measure', brix }));
    await assertFails(treeEv(db, 'exp', 'expert', { kind: 'note', note: 'x', brix: 1.2 }));
    await assertSucceeds(treeEv(dbAs(env, 'op'), 'op', 'operator', { kind: 'measure', brix: 1.2 }));
  });
  it('tap details go only on a measurement, and only when they make sense', async () => {
    const db = dbAs(env, 'op');
    await assertSucceeds(treeEv(db, 'op', 'operator', { kind: 'measure', sapGal: 1.25, holes: 2, heightIn: 36, system: 'vacuum' }));
    for (const bad of [{ sapGal: 0 }, { sapGal: 101 }, { holes: 0 }, { holes: 7 }, { holes: 1.5 }, { heightIn: 0 }, { heightIn: 121 }, { system: 'pump' }, { sapGal: '2' }]) {
      await assertFails(treeEv(db, 'op', 'operator', { kind: 'measure', ...bad }));
    }
    await assertFails(treeEv(db, 'op', 'operator', { kind: 'note', note: 'x', holes: 2 }));
    await assertFails(treeEv(db, 'op', 'operator', { kind: 'measure', secret: 1 }));
  });
  it('an expert creates note, problem, measure and check, and nothing else', async () => {
    const db = dbAs(env, 'exp');
    for (const kind of ['note', 'problem', 'measure', 'check']) await assertSucceeds(treeEv(db, 'exp', 'expert', { kind, note: 'looks fine' }));
    for (const kind of ['tap', 'pause', 'resume', 'remove', 'bogus']) await assertFails(treeEv(db, 'exp', 'expert', { kind }));
  });
  it('events carry the writer, their real role and the server time', async () => {
    const db = dbAs(env, 'op');
    await assertFails(treeEv(db, 'own', 'operator'));
    await assertFails(treeEv(db, 'op', 'owner'));
    await assertFails(treeEv(db, 'op', 'operator', { serverAt: 5 }));
    await assertFails(treeEv(db, 'op', 'operator', { season: 'next year' }));
    await assertFails(treeEv(db, 'op', 'operator', { at: 'yesterday' }));
    await assertFails(treeEv(db, 'op', 'operator', { surprise: true }));
    await assertFails(treeEv(db, 'op', 'operator', { note: 'x'.repeat(2001) }));
    await assertFails(setDoc(doc(db, 'treeEvents/other-id'), ev('op', 'operator', { treeId: 't1', kind: 'note' })));
  });
  it('nobody edits or deletes an event, the owner included', async () => {
    for (const uid of ['own', 'op', 'exp']) {
      const db = dbAs(env, uid);
      for (const path of ['treeEvents/e1', 'tankEvents/k-e1']) {
        await assertSucceeds(getDoc(doc(db, path)));
        await assertFails(updateDoc(doc(db, path), { note: 'edited' }));
        await assertFails(deleteDoc(doc(db, path)));
      }
    }
  });
});

describe('tank events', () => {
  it('owner and operator log at the tank; an expert cannot', async () => {
    await assertSucceeds(tankEv(dbAs(env, 'own'), 'own', 'owner'));
    await assertSucceeds(tankEv(dbAs(env, 'op'), 'op', 'operator', { kind: 'problem', note: 'leak' }));
    await assertFails(tankEv(dbAs(env, 'exp'), 'exp', 'expert'));
  });
  it('collect needs a sane number of gallons', async () => {
    const db = dbAs(env, 'op');
    for (const gallons of [0.01, 2.5, 4.35, 12.07, 1999.99, 2000]) await assertSucceeds(tankEv(db, 'op', 'operator', { kind: 'collect', gallons }));
    for (const gallons of [0, -1, 2000.01, 1.234, '5']) await assertFails(tankEv(db, 'op', 'operator', { kind: 'collect', gallons }));
    await assertFails(tankEv(db, 'op', 'operator', { kind: 'collect' }));
    await assertFails(tankEv(db, 'op', 'operator', { kind: 'check', gallons: 3 }));
  });
  it('a collection may carry a Brix reading from 0.1 to 15, one decimal, and nothing else may', async () => {
    const db = dbAs(env, 'op');
    for (const brix of [0.1, 1.4, 2, 15]) await assertSucceeds(tankEv(db, 'op', 'operator', { kind: 'collect', gallons: 2, brix }));
    for (const brix of [0, -1, 15.1, 1.45, '1.4']) await assertFails(tankEv(db, 'op', 'operator', { kind: 'collect', gallons: 2, brix }));
    await assertFails(tankEv(db, 'op', 'operator', { kind: 'check', brix: 1.4 }));
    await assertFails(tankEv(db, 'op', 'operator', { kind: 'problem', note: 'leak', brix: 1.4 }));
  });
  it('bottling needs gallons and carries no syrup field', async () => {
    const db = dbAs(env, 'op');
    await assertSucceeds(tankEv(db, 'op', 'operator', { kind: 'bottle', gallons: 2.5, note: '10 pints' }));
    await assertFails(tankEv(db, 'op', 'operator', { kind: 'bottle' }));
    await assertFails(tankEv(db, 'op', 'operator', { kind: 'bottle', gallons: 0 }));
    await assertFails(tankEv(db, 'op', 'operator', { kind: 'bottle', gallons: 2, syrup: 1 }));
    await assertFails(tankEv(dbAs(env, 'exp'), 'exp', 'expert', { kind: 'bottle', gallons: 2 }));
  });

  it('a boil needs sap gallons and syrup gallons, syrup less than sap, and syrup is for boils only', async () => {
    const db = dbAs(env, 'op');
    await assertSucceeds(tankEv(db, 'op', 'operator', { kind: 'boil', gallons: 40, syrup: 1.05 }));
    await assertSucceeds(tankEv(db, 'op', 'operator', { kind: 'boil', gallons: 40, syrup: 1, note: 'good run' }));
    for (const syrup of [0, -1, 40, 41, 1.005, '1']) await assertFails(tankEv(db, 'op', 'operator', { kind: 'boil', gallons: 40, syrup }));
    await assertFails(tankEv(db, 'op', 'operator', { kind: 'boil', gallons: 40 }));
    await assertFails(tankEv(db, 'op', 'operator', { kind: 'boil', syrup: 1 }));
    await assertFails(tankEv(db, 'op', 'operator', { kind: 'boil', gallons: 40, syrup: 1, brix: 1.4 }));
    await assertFails(tankEv(db, 'op', 'operator', { kind: 'collect', gallons: 2, syrup: 1 }));
    await assertFails(tankEv(dbAs(env, 'exp'), 'exp', 'expert', { kind: 'boil', gallons: 40, syrup: 1 }));
  });
  it('a flow report needs a whole number from 0 to 10', async () => {
    const db = dbAs(env, 'op');
    for (const flow of [0, 7, 10]) await assertSucceeds(tankEv(db, 'op', 'operator', { kind: 'flow', flow, forecastMatch: 'spot' }));
    for (const flow of [-1, 11, 2.5, '3']) await assertFails(tankEv(db, 'op', 'operator', { kind: 'flow', flow }));
    await assertFails(tankEv(db, 'op', 'operator', { kind: 'flow' }));
    await assertFails(tankEv(db, 'op', 'operator', { kind: 'flow', flow: 3, forecastMatch: 'maybe' }));
  });
});

describe('Coming soon', () => {
  const item = { id: 's1', title: 'Tidy', about: 'Clean up.', at: 1 };
  it('everyone active reads it; only the owner adds, edits and deletes', async () => {
    await assertSucceeds(setDoc(doc(dbAs(env, 'own'), 'comingSoon/s1'), item));
    for (const uid of ['own', 'op', 'exp']) await assertSucceeds(getDoc(doc(dbAs(env, uid), 'comingSoon/s1')));
    await assertSucceeds(updateDoc(doc(dbAs(env, 'own'), 'comingSoon/s1'), { title: 'Tidy up' }));
    for (const uid of ['op', 'exp']) {
      await assertFails(setDoc(doc(dbAs(env, uid), 'comingSoon/s2'), { ...item, id: 's2' }));
      await assertFails(updateDoc(doc(dbAs(env, uid), 'comingSoon/s1'), { title: 'x' }));
      await assertFails(deleteDoc(doc(dbAs(env, uid), 'comingSoon/s1')));
    }
    await assertSucceeds(deleteDoc(doc(dbAs(env, 'own'), 'comingSoon/s1')));
  });
  it('refuses a wrong id, extra fields, an empty or very long title', async () => {
    const own = dbAs(env, 'own');
    await assertFails(setDoc(doc(own, 'comingSoon/s3'), { ...item, id: 'other' }));
    await assertFails(setDoc(doc(own, 'comingSoon/s3'), { ...item, id: 's3', extra: 1 }));
    await assertFails(setDoc(doc(own, 'comingSoon/s3'), { ...item, id: 's3', title: '' }));
    await assertFails(setDoc(doc(own, 'comingSoon/s3'), { ...item, id: 's3', title: 'x'.repeat(81) }));
    await assertFails(setDoc(doc(own, 'comingSoon/s3'), { ...item, id: 's3', about: 'x'.repeat(401) }));
  });
});

describe('reports, weather and the audit log', () => {
  it('only the owner reads or writes reports', async () => {
    await assertSucceeds(getDoc(doc(dbAs(env, 'own'), 'reports/2026-27')));
    await assertSucceeds(setDoc(doc(dbAs(env, 'own'), 'reports/2027-28'), { html: 'y' }));
    for (const uid of ['op', 'exp']) await assertFails(getDoc(doc(dbAs(env, uid), 'reports/2026-27')));
  });
  it('any role reads weather; owner and operator write it', async () => {
    const day = { date: '2027-01-02', lowF: 27, highF: 45 };
    await assertSucceeds(setDoc(doc(dbAs(env, 'op'), 'weather/2027-01-02'), day));
    await assertSucceeds(getDoc(doc(dbAs(env, 'exp'), 'weather/2027-01-02')));
    await assertFails(setDoc(doc(dbAs(env, 'exp'), 'weather/2027-01-02'), day));
  });
  const entry = (by: string, role: Role, action: string) => ({ id: 'n1', at: 2, serverAt: serverTimestamp(), by, role, action });
  it('the owner adds audit entries that only owners read and nobody changes', async () => {
    const own = dbAs(env, 'own');
    await assertSucceeds(setDoc(doc(own, 'auditLog/n1'), entry('own', 'owner', 'invite')));
    await assertSucceeds(getDocs(collection(own, 'auditLog')));
    await assertFails(updateDoc(doc(own, 'auditLog/a1'), { action: 'x' }));
    await assertFails(deleteDoc(doc(own, 'auditLog/a1')));
    for (const uid of ['op', 'exp']) await assertFails(getDoc(doc(dbAs(env, uid), 'auditLog/a1')));
  });
  it('others may record only their own sign-in', async () => {
    const op = dbAs(env, 'op');
    await assertSucceeds(setDoc(doc(op, 'auditLog/n1'), entry('op', 'operator', 'sign-in')));
    await assertFails(addDoc(collection(op, 'auditLog'), entry('op', 'operator', 'invite')));
    await assertFails(addDoc(collection(op, 'auditLog'), entry('own', 'owner', 'sign-in')));
    await assertFails(addDoc(collection(op, 'auditLog'), { ...entry('op', 'operator', 'sign-in'), serverAt: 1 }));
  });
  it('photos and unknown collections stay closed', async () => {
    const own = dbAs(env, 'own');
    await assertFails(setDoc(doc(own, 'photos/p1'), { x: 1 }));
    await assertFails(setDoc(doc(own, 'anything/p1'), { x: 1 }));
  });
});

describe('Properties', () => {
  const p = { id: 't1', name: 'House', at: 1 };
  it('everyone active reads names; only the owner sets or removes them', async () => {
    await assertSucceeds(setDoc(doc(dbAs(env, 'own'), 'properties/t1'), p));
    for (const uid of ['own', 'op', 'exp']) await assertSucceeds(getDoc(doc(dbAs(env, uid), 'properties/t1')));
    await assertFails(setDoc(doc(dbAs(env, 'own'), 'properties/t2'), { ...p, id: 'other' }));
    await assertFails(setDoc(doc(dbAs(env, 'own'), 'properties/t2'), { id: 't2', name: '', at: 1 }));
    for (const uid of ['op', 'exp']) {
      await assertFails(setDoc(doc(dbAs(env, uid), 'properties/t3'), { ...p, id: 't3' }));
      await assertFails(deleteDoc(doc(dbAs(env, uid), 'properties/t1')));
    }
    await assertSucceeds(setDoc(doc(dbAs(env, 'own'), 'properties/_project'), { id: '_project', name: 'Sample Ridge', at: 1 }));
    await assertFails(setDoc(doc(dbAs(env, 'op'), 'properties/_project'), { id: '_project', name: 'x', at: 1 }));
    await assertSucceeds(deleteDoc(doc(dbAs(env, 'own'), 'properties/t1')));
  });
});
