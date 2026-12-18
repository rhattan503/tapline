import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { createAdmin } from '../../src/data/admin';
import { clientAs, closeClients } from './client';
import { emailOf, seedUsers, testEnv } from './env';

const points = readFileSync('tests/fixtures/points.gpx', 'utf8'); // keel:allow-mem small checked-in fixture

let env: RulesTestEnvironment;
beforeAll(async () => { env = await testEnv(); });
afterAll(async () => { await env.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await seedUsers(env, { own: 'owner', op: 'operator', exp: 'expert' });
});
afterEach(closeClients);

async function serverDocs(name: string): Promise<Record<string, any>[]> {
  let out: Record<string, any>[] = [];
  await env.withSecurityRulesDisabled(async (ctx) => {
    out = (await getDocs(collection(ctx.firestore(), name))).docs.map((d) => d.data());
  });
  return out;
}

const owner = () => createAdmin(clientAs('own'), { uid: 'own', role: 'owner' });
const operator = () => createAdmin(clientAs('op'), { uid: 'op', role: 'operator' });

describe('Gaia import and export', () => {
  it('first import creates 46 points; the second updates them and keeps the owner tap plan', async () => {
    const admin = owner();
    expect(await admin.importGaia({ points })).toEqual({ created: 46, updated: 0, photosLinked: 0 });
    const trees = await serverDocs('trees');
    expect(trees).toHaveLength(45);
    expect(await serverDocs('tanks')).toHaveLength(1);
    expect(trees.filter((t) => t.kind === 'tree' && t.tapPlan === 'yes')).toHaveLength(26);
    expect(trees.find((t) => /#5 Bigleaf/i.test(t.name))?.belowTank).toBe(true);
    const changed = trees.find((t) => t.tapPlan === 'yes')!;
    await env.withSecurityRulesDisabled(async (ctx) => { await updateDoc(doc(ctx.firestore(), 'trees', changed.id), { tapPlan: 'no' }); });

    expect(await admin.importGaia({ points })).toEqual({ created: 0, updated: 46, photosLinked: 0 });
    expect((await serverDocs('trees')).find((t) => t.id === changed.id)?.tapPlan).toBe('no');
    expect((await serverDocs('auditLog')).map((a) => a.action)).toEqual(['import', 'import']);
  });

  it('an export imports back onto the same trees, statuses and all', async () => {
    const admin = owner();
    await admin.importGaia({ points });
    const tree = (await serverDocs('trees'))[0]!;
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'treeEvents/e1'), { id: 'e1', treeId: tree.id, season: '2026-27', kind: 'tap', at: 1, by: 'own', role: 'owner' });
    });
    const gpx = await admin.exportGaia();
    expect(gpx).toContain('[tapped]');
    expect(await admin.importGaia({ points: gpx })).toMatchObject({ created: 0, updated: 46 });
    expect(await serverDocs('trees')).toHaveLength(45);
  });

  it('a Gaia track named Line A becomes a line with trees on it', async () => {
    const admin = owner();
    await admin.importGaia({ points });
    const tree = (await serverDocs('trees')).find((t) => t.kind === 'tree')!;
    const tank = (await serverDocs('tanks'))[0]!;
    await admin.importGaia({
      points: `<?xml version="1.0"?><gpx version="1.1"><trk><name>Line A</name><trkseg>` +
        `<trkpt lat="${tree.lat}" lon="${tree.lon}"></trkpt><trkpt lat="${tank.lat}" lon="${tank.lon}"></trkpt>` +
        `</trkseg></trk></gpx>`,
    });
    const [line] = await serverDocs('lines');
    expect(line).toMatchObject({ name: 'Line A', tankId: tank.id });
    expect((await serverDocs('trees')).find((t) => t.id === tree.id)?.lineId).toBe(line!.id);
  });

  it('a bad file changes nothing', async () => {
    await expect(owner().importGaia({ points: 'not a gpx' })).rejects.toThrow(/not a GPX file/);
    expect(await serverDocs('trees')).toHaveLength(0);
  });
});

describe('people', () => {
  it('inviteUser writes the invite and an audit entry', async () => {
    await owner().inviteUser('  Sam@Example.com ', 'expert');
    expect(await serverDocs('invites')).toMatchObject([{ email: 'sam@example.com', role: 'expert', invitedBy: 'own' }]);
    expect(await serverDocs('auditLog')).toMatchObject([{ action: 'invite', by: 'own', target: 'sam@example.com (expert)' }]);
  });
  it('refuses something that is not an email', async () => {
    await expect(owner().inviteUser('sam', 'expert')).rejects.toThrow(/email/i);
  });
  it('disable turns a user off and removes the invite; enable turns them back on', async () => {
    const admin = owner();
    await admin.inviteUser('op@example.com', 'operator');
    await admin.setDisabled('op', true);
    expect((await serverDocs('users')).find((u) => u.email === 'op@example.com')?.disabled).toBe(true);
    expect(await serverDocs('invites')).toHaveLength(0);
    await admin.setDisabled('op', false);
    expect((await serverDocs('users')).find((u) => u.email === 'op@example.com')?.disabled).toBe(false);
    expect(await serverDocs('invites')).toHaveLength(1);
    expect((await serverDocs('auditLog')).map((a) => a.action).sort()).toEqual(['disable-user', 'enable-user', 'invite']);
  });
  it('a non-owner is denied', async () => {
    await expect(operator().inviteUser('x@example.com', 'owner')).rejects.toMatchObject({ code: 'permission-denied' });
    await expect(operator().setDisabled('exp', true)).rejects.toMatchObject({ code: 'permission-denied' });
    expect(await serverDocs('invites')).toHaveLength(0);
  });
});

describe('export all', () => {
  it('reads photos a page at a time without holding them all, and lists each once', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      for (let i = 0; i < 60; i++) {
        const id = `ph${String(i).padStart(2, '0')}`;
        await setDoc(doc(ctx.firestore(), 'photos', id), { id, at: i, by: 'own', role: 'owner', data: 'data:image/jpeg;base64,QUJD' });
      }
    });
    const pages: number[] = [];
    const data = await owner().exportData(1_800_000_000_000, (page) => { pages.push(page.length); });
    expect(pages).toEqual([25, 25, 10]);
    expect(data.photos).toHaveLength(0);
    expect(new Set(data.photoSummaries!.map((p) => p.id)).size).toBe(60);
    expect(data.photoSummaries![0]).toMatchObject({ bytes: 3 });
  });
  it('inviting again someone whose account is gone gives a fresh, usable invite', async () => {
    const admin = owner();
    await admin.inviteUser('back@example.com', 'expert');
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'invites', 'back@example.com'), { uid: 'old' }, { merge: true });
    });
    await admin.inviteUser('back@example.com', 'operator');
    const invite = (await serverDocs('invites')).find((i) => i.email === 'back@example.com')!;
    expect(invite.role).toBe('operator');
    expect(invite.uid).toBeUndefined();
  });
  it('stamps the invites of people already signed in, once, and leaves open invites alone', async () => {
    const admin = owner();
    await admin.inviteUser(emailOf('exp'), 'expert');
    await admin.inviteUser('waiting@example.com', 'expert');
    expect(await admin.spendOldInvites()).toBe(1);
    const invites = await serverDocs('invites');
    expect(invites.find((i) => i.email === emailOf('exp'))).toMatchObject({ uid: 'exp' });
    expect(invites.find((i) => i.email === 'waiting@example.com')!.uid).toBeUndefined();
    expect(await admin.spendOldInvites()).toBe(0);
  });
  it('gathers every kind of record and records that it was taken', async () => {
    const admin = owner();
    await admin.importGaia({ points });
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'weather/2027-01-02'), { date: '2027-01-02', lowF: 27, highF: 45 });
      await setDoc(doc(ctx.firestore(), 'tankEvents/k'), { id: 'k', tankId: 't', season: '2026-27', kind: 'check', at: 1, by: 'own', role: 'owner' });
    });
    const data = await admin.exportData(1_800_000_000_000);
    expect(data.exportedAt).toBe(1_800_000_000_000);
    expect(data.trees).toHaveLength(45);
    expect(data.tanks).toHaveLength(1);
    expect(data.tankEvents).toHaveLength(1);
    expect(data.weatherDays).toHaveLength(1);
    expect(data.auditLog.map((a) => a.action)).toContain('import');
    expect((await serverDocs('auditLog')).map((a) => a.action)).toContain('export');
  });
});

describe('editing people', () => {
  it('the owner changes a name and role; the role lands on the person and the name on the invite', async () => {
    await owner().updatePerson(emailOf('exp'), { name: 'Sam Example', role: 'operator' });
    expect((await serverDocs('users')).find((u) => u.email === emailOf('exp'))?.role).toBe('operator');
    expect((await serverDocs('invites')).find((i) => i.email === emailOf('exp'))).toMatchObject({ name: 'Sam Example', role: 'operator' });
    expect((await serverDocs('auditLog')).map((a) => a.action)).toContain('edit-person');
  });
  it('nobody changes their own role here, and an operator cannot edit anyone', async () => {
    await expect(owner().updatePerson(emailOf('own'), { name: 'Me', role: 'expert' })).rejects.toThrow(/own role/);
    await expect(operator().updatePerson(emailOf('exp'), { name: 'X', role: 'owner' })).rejects.toThrow();
    expect((await serverDocs('users')).find((u) => u.email === emailOf('exp'))?.role).toBe('expert');
  });
  it('the owner can change their own name, with the role unchanged', async () => {
    const own = (await serverDocs('users')).find((u) => u.email === emailOf('own'))!.role as 'owner';
    await owner().updatePerson(emailOf('own'), { name: 'Owner Example', role: own });
    expect((await serverDocs('invites')).find((i) => i.email === emailOf('own'))).toMatchObject({ name: 'Owner Example', role: own });
    await expect(owner().updatePerson(emailOf('own'), { name: 'Owner Example', role: 'operator' })).rejects.toThrow(/own role/);
  });
  it('an unused invite can be taken back', async () => {
    await owner().inviteUser('new@example.com', 'expert', 'New Person');
    await owner().removeInvite('new@example.com');
    expect((await serverDocs('invites')).some((i) => i.email === 'new@example.com')).toBe(false);
  });
});
