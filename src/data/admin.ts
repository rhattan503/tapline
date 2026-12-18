// Owner admin: Gaia round trip, invites, turning users off, and gathering everything for export. Guarantee:
// every change writes its audit entry in the same batch; the security rules deny all of it to non-owners.
// These need signal: they wait for the server, so a refusal is seen. Copyright (c) Brass & Ember.
import {
  collection, deleteDoc, doc, documentId, getDocs, limit, orderBy, query, serverTimestamp, setDoc, startAfter, writeBatch, type Firestore, type WriteBatch,
} from 'firebase/firestore';
import { exportGpx } from '../domain/gaia';
import type { AuditEntry, ExportInput, PhotoRecord, PhotoSummary } from '../domain/export';
import { dataUrlBytes } from '../domain/photo';
import type { DayForecast } from '../domain/outlook';
import { planImport } from '../domain/importPlan';
import { seasonOf } from '../domain/season';
import { deriveTreeStatus } from '../domain/status';
import type { Area, Line, Role, Tank, TankEvent, Tree, TreeEvent, TreeStatus } from '../domain/types';
import { fromStored } from './store';

export interface Actor { uid: string; role: Role }
export interface UserRow { uid: string; email: string; role: Role; disabled?: boolean }
export interface SoonRow { id: string; title: string; about: string; at: number }
export interface InviteRow { email: string; role: Role; name?: string }

const ROLES: Role[] = ['owner', 'operator', 'expert'];
/** Photos read per round trip when exporting: a page of shrunk pictures is a few MB, never the whole library. */
export const PHOTO_PAGE = 25;
const BATCH = 400; // Firestore takes at most 500 writes in one batch

export function createAdmin(db: Firestore, actor: Actor) {
  async function all<T>(name: string): Promise<T[]> {
    return (await getDocs(collection(db, name))).docs.map((d) => fromStored<T>(d.data()));
  }

  /** Lines still in use: a deleted line's record stays, marked removed, and is never exported. */
  async function liveLines(): Promise<Line[]> { return (await all<Line>('lines')).filter((l) => !l.removed); }

  function auditEntry(action: string, target?: string) {
    const ref = doc(collection(db, 'auditLog'));
    const data = { id: ref.id, at: Date.now(), serverAt: serverTimestamp(), by: actor.uid, role: actor.role, action, ...(target ? { target } : {}) };
    return { ref, data };
  }
  function audit(batch: WriteBatch, action: string, target?: string): void {
    const { ref, data } = auditEntry(action, target);
    batch.set(ref, data);
  }

  async function statuses(trees: Tree[]): Promise<Record<string, TreeStatus>> {
    const season = seasonOf(Date.now());
    const events = await all<TreeEvent>('treeEvents');
    return Object.fromEntries(trees.filter((t) => t.kind === 'tree')
      .map((t) => [t.id, deriveTreeStatus(events.filter((e) => e.treeId === t.id), season)]));
  }

  return {
    async importGaia(files: { points?: string; photos?: File[] }): Promise<{ created: number; updated: number; photosLinked: number }> {
      if (!files.points) return { created: 0, updated: 0, photosLinked: 0 };
      const [trees, tanks, lines] = await Promise.all([all<Tree>('trees'), all<Tank>('tanks'), all<Line>('lines')]);
      const plan = planImport(files.points, { trees, tanks, lines }); // throws before anything is written
      const writes: [string, { id: string }][] = [
        ...plan.tanks.map((t) => ['tanks', t] as [string, Tank]),
        ...plan.lines.map((l) => ['lines', l] as [string, Line]),
        ...plan.areas.map((a) => ['areas', a] as [string, Area]),
        ...plan.trees.map((t) => ['trees', t] as [string, Tree]),
      ];
      for (let i = 0; i < writes.length; i += BATCH) {
        const batch = writeBatch(db);
        for (const [name, row] of writes.slice(i, i + BATCH)) batch.set(doc(db, name, row.id), row);
        if (i === 0) audit(batch, 'import', `${plan.created} new, ${plan.updated} updated`);
        await batch.commit();
      }
      return { created: plan.created, updated: plan.updated, photosLinked: 0 }; // photos come with Task 8
    },

    async exportGaia(): Promise<string> {
      const [trees, lines, tanks] = await Promise.all([all<Tree>('trees'), liveLines(), all<Tank>('tanks')]);
      return exportGpx(trees, lines, tanks, await statuses(trees));
    },

    async inviteUser(email: string, role: Role, name = ''): Promise<void> {
      const to = email.trim().toLowerCase();
      if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(to)) throw new Error('Type a full email address, like name@example.com.');
      if (!ROLES.includes(role)) throw new Error('Pick a role: owner, operator or expert.');
      // Someone whose account is gone gets a fresh invite: a spent one keeps its stamp unless it is deleted first (firestore.rules).
      const users = await getDocs(collection(db, 'users'));
      const registered = users.docs.some((u) => String(u.data().email).toLowerCase() === to);
      if (!registered) await deleteDoc(doc(db, 'invites', to));
      const batch = writeBatch(db);
      batch.set(doc(db, 'invites', to), { email: to, role, ...(name.trim() ? { name: name.trim().slice(0, 60) } : {}), invitedBy: actor.uid, createdAt: Date.now() }, { merge: true });
      audit(batch, 'invite', `${to} (${role})`);
      await batch.commit();
    },

    /** Turning a user off also removes their invite; turning them on puts it back. */
    async setDisabled(uid: string, disabled: boolean): Promise<void> {
      const user = (await getDocs(collection(db, 'users'))).docs.find((d) => d.id === uid)?.data();
      if (!user) throw new Error("That person isn't on the list any more.");
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), { disabled });
      const invite = doc(db, 'invites', user.email);
      if (disabled) batch.delete(invite);
      else batch.set(invite, { email: user.email, role: user.role, invitedBy: actor.uid, createdAt: Date.now() }, { merge: true });
      audit(batch, disabled ? 'disable-user' : 'enable-user', user.email);
      await batch.commit();
    },

    /** Change a person's name and role. A signed-in person's role changes on their own record; the invite keeps the name. */
    async updatePerson(email: string, patch: { name: string; role: Role }): Promise<void> {
      const to = email.trim().toLowerCase();
      if (!ROLES.includes(patch.role)) throw new Error('Pick a role: owner, operator or expert.');
      const user = (await getDocs(collection(db, 'users'))).docs.find((d) => String(d.data().email).toLowerCase() === to);
      if (user && user.id === actor.uid && user.data().role !== patch.role) throw new Error("You can't change your own role here. Ask another owner.");
      const batch = writeBatch(db);
      if (user && user.data().role !== patch.role) batch.update(doc(db, 'users', user.id), { role: patch.role });
      if (!user || user.data().disabled !== true) {
        batch.set(doc(db, 'invites', to), { email: to, role: patch.role, ...(patch.name.trim() ? { name: patch.name.trim().slice(0, 60) } : {}), invitedBy: actor.uid, createdAt: Date.now() }, { merge: true });
      }
      audit(batch, 'edit-person', `${to} (${patch.role})`);
      await batch.commit();
    },

    /** Remove one repeated site after the owner confirmed. The audit line holds only ids, never a name or a place. */
    async removeTree(id: string, keptId: string): Promise<void> {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'trees', id));
      audit(batch, 'tidy-remove-tree', `${id} (same spot as ${keptId})`);
      await batch.commit();
    },

    /** Take back an invite nobody has used yet. */
    async removeInvite(email: string): Promise<void> {
      const to = email.trim().toLowerCase();
      const batch = writeBatch(db);
      batch.delete(doc(db, 'invites', to));
      audit(batch, 'remove-invite', to);
      await batch.commit();
    },

    /** Add or change a Coming soon entry. An empty stored list is first filled with the built-in one, so editing never loses it. */
    async saveSoon(entry: { id?: string; at?: number; title: string; about: string }, seed: SoonRow[]): Promise<void> {
      const title = entry.title.trim().slice(0, 80), about = entry.about.trim().slice(0, 400);
      if (!title) throw new Error('Give it a title first.');
      const batch = writeBatch(db);
      const stored = (await getDocs(collection(db, 'comingSoon'))).size; // the marker counts, so the list is seeded only once
      if (stored === 0) seed.forEach((s) => { if (s.id !== entry.id) batch.set(doc(db, 'comingSoon', s.id), { id: s.id, title: s.title, about: s.about, at: s.at }); });
      const ref = entry.id ? doc(db, 'comingSoon', entry.id) : doc(collection(db, 'comingSoon'));
      batch.set(ref, { id: ref.id, title, about, at: entry.at ?? Date.now() });
      batch.set(doc(db, 'comingSoon', '_custom'), { id: '_custom', title: 'custom', about: '', at: 0 });
      audit(batch, entry.id ? 'edit-coming-soon' : 'add-coming-soon', title);
      await batch.commit();
    },

    /** Name the patches. A name is kept under one tree's id; any older name for the same patch is removed. */
    async saveProperties(entries: { anchor: string; name: string; ids: string[] }[], stored: { id: string }[], project?: string): Promise<void> {
      const batch = writeBatch(db);
      const proj = (project ?? '').trim().slice(0, 40);
      if (proj) batch.set(doc(db, 'properties', '_project'), { id: '_project', name: proj, at: Date.now() });
      else if (stored.some((s) => s.id === '_project')) batch.delete(doc(db, 'properties', '_project'));
      const have = new Set(stored.map((s) => s.id));
      for (const e of entries) {
        const name = e.name.trim().slice(0, 40);
        for (const id of e.ids) if (have.has(id) && !(name && id === e.anchor)) batch.delete(doc(db, 'properties', id));
        if (name) batch.set(doc(db, 'properties', e.anchor), { id: e.anchor, name, at: Date.now() });
      }
      audit(batch, 'name-properties', String(entries.length));
      await batch.commit();
    },

    async removeSoon(id: string, seed: SoonRow[]): Promise<void> {
      const batch = writeBatch(db);
      const stored = (await getDocs(collection(db, 'comingSoon'))).size; // the marker counts, so the list is seeded only once
      if (stored === 0) seed.forEach((s) => { if (s.id !== id) batch.set(doc(db, 'comingSoon', s.id), { id: s.id, title: s.title, about: s.about, at: s.at }); });
      else batch.delete(doc(db, 'comingSoon', id));
      batch.set(doc(db, 'comingSoon', '_custom'), { id: '_custom', title: 'custom', about: '', at: 0 });
      audit(batch, 'delete-coming-soon', id);
      await batch.commit();
    },

    async people(): Promise<{ users: UserRow[]; invites: InviteRow[] }> {
      const [users, invites] = await Promise.all([getDocs(collection(db, 'users')), all<InviteRow>('invites')]);
      return { users: users.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<UserRow, 'uid'>) })), invites };
    },

    /** Stamp the invite of everyone who has already signed in, so an old invite can't make their account again. Owner only; safe to repeat. */
    async spendOldInvites(): Promise<number> {
      const [users, invites] = await Promise.all([getDocs(collection(db, 'users')), getDocs(collection(db, 'invites'))]);
      const uidOf = new Map(users.docs.map((u) => [String(u.data().email).toLowerCase(), u.id]));
      const open = invites.docs.filter((i) => i.data().uid === undefined && uidOf.has(i.id));
      for (let at = 0; at < open.length; at += BATCH / 2) {
        const batch = writeBatch(db);
        for (const i of open.slice(at, at + BATCH / 2)) batch.set(i.ref, { uid: uidOf.get(i.id) }, { merge: true });
        audit(batch, 'spend-invites', `${Math.min(BATCH / 2, open.length - at)} invites`);
        await batch.commit();
      }
      return open.length;
    },

    /** What the research files are built from: trees, tanks, events and weather only. Operators may read all of it; names, notes and photos are never touched. */
    async researchData(now: number): Promise<ExportInput> {
      const [trees, lines, tanks, treeEvents, tankEvents, weatherDays] = await Promise.all([
        all<Tree>('trees'), liveLines(), all<Tank>('tanks'), all<TreeEvent>('treeEvents'),
        all<TankEvent>('tankEvents'), all<DayForecast>('weather'),
      ]);
      const { ref, data } = auditEntry('export-research');
      await setDoc(ref, data);
      return { exportedAt: now, trees, lines, tanks, treeEvents, tankEvents, weatherDays, auditLog: [], photos: [] };
    },

    /**
     * Everything for the owner's copy. Photos are the heavy part: with `onPhotoPage` they are read PHOTO_PAGE at a time, handed to
     * the callback and dropped, and only their summaries come back, so memory holds one page. Without it they come back whole.
     */
    async exportData(now: number, onPhotoPage?: (page: PhotoRecord[], n: number) => void | Promise<void>): Promise<ExportInput & { photoSummaries?: PhotoSummary[] }> {
      const [trees, lines, tanks, treeEvents, tankEvents, weatherDays, auditLog] = await Promise.all([
        all<Tree>('trees'), liveLines(), all<Tank>('tanks'), all<TreeEvent>('treeEvents'),
        all<TankEvent>('tankEvents'), all<DayForecast>('weather'), all<AuditEntry>('auditLog'),
      ]);
      let photos: PhotoRecord[] = [];
      let photoSummaries: PhotoSummary[] | undefined;
      if (!onPhotoPage) photos = await all<PhotoRecord>('photos');
      else {
        photoSummaries = [];
        let after: string | undefined;
        for (let n = 1; ; n++) {
          const q = query(collection(db, 'photos'), orderBy(documentId()), ...(after ? [startAfter(after)] : []), limit(PHOTO_PAGE));
          const snap = await getDocs(q);
          if (snap.empty) break;
          const page = snap.docs.map((d) => fromStored<PhotoRecord>(d.data()));
          for (const { data, ...rest } of page) photoSummaries.push({ ...rest, bytes: dataUrlBytes(data) });
          await onPhotoPage(page, n);
          after = snap.docs[snap.docs.length - 1]!.id;
          if (snap.size < PHOTO_PAGE) break;
        }
      }
      const { ref, data } = auditEntry('export');
      await setDoc(ref, data);
      return { exportedAt: now, trees, lines, tanks, treeEvents, tankEvents, weatherDays, auditLog, photos, ...(photoSummaries ? { photoSummaries } : {}) };
    },
  };
}

export type Admin = ReturnType<typeof createAdmin>;
