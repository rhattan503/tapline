// Offline-first data layer. Guarantee: logging never waits for the network, the same event id is one event,
// events are only ever added, and a write the server refuses is reported, never dropped silently.
// Copyright (c) Brass & Ember.
import {
  collection, doc, getDocFromCache, getDocFromServer, onSnapshot, query, serverTimestamp, setDoc, updateDoc, deleteField,
  where, type DocumentData, type Firestore,
} from 'firebase/firestore';
import type { DayForecast } from '../domain/outlook';
import { isPhotoData } from '../domain/photo';
import type { Area, Line, Role, Tank, TankEvent, TapPlan, Tree, TreeEvent } from '../domain/types';

export interface StoreWho { uid: string; role: Role; season: string }
export interface Sites { trees: Tree[]; lines: Line[]; tanks: Tank[]; /** The sugarbush outline, when one was imported. */ areas?: Area[] }
export interface Events { treeEvents: TreeEvent[]; tankEvents: TankEvent[] }
type Stamped = 'id' | 'at' | 'serverAt' | 'by' | 'role';
export type NewTreeEvent = Omit<TreeEvent, Stamped> & { id?: string };
export type NewTankEvent = Omit<TankEvent, Stamped> & { id?: string };

const REFUSED = 'The server refused an entry, so it was not saved. Check with the owner that your access is still on.';

/** A stored event as the app uses it: the server time in milliseconds, or absent until the server sets it. */
export function fromStored<T>(data: DocumentData): T {
  const { serverAt, ...rest } = data;
  return (typeof serverAt?.toMillis === 'function' ? { ...rest, serverAt: serverAt.toMillis() } : rest) as T;
}

const withoutUndefined = <T extends object>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

export function createStore(db: Firestore, who: StoreWho, onError: (message: string) => void = () => {}) {
  const writing = new Map<string, Promise<unknown>>();

  async function append<T extends { id: string }>(name: string, input: { id?: string }, id: string): Promise<T> {
    const ref = doc(db, name, id);
    const cached = await getDocFromCache(ref).catch(() => undefined); // rejects when not cached
    if (cached?.exists()) return fromStored<T>(cached.data());
    const event = withoutUndefined({ ...input, id, at: Date.now(), by: who.uid, role: who.role }) as unknown as T;
    // Not awaited: offline, this settles only once the server has it.
    setDoc(ref, { ...event, serverAt: serverTimestamp() }).catch(async () => {
      // A retry of an entry the server already has is refused as an edit. That one is safe.
      const there = await getDocFromServer(ref).catch(() => undefined);
      if (there?.data()?.by !== who.uid) { writing.delete(`${name}/${id}`); onError(REFUSED); }
    });
    return event;
  }

  function once<T extends { id: string }>(name: string, input: { id?: string }): Promise<T> {
    const id = input.id ?? crypto.randomUUID();
    const key = `${name}/${id}`;
    let p = writing.get(key) as Promise<T> | undefined;
    if (!p) {
      p = append<T>(name, input, id);
      writing.set(key, p);
    }
    return p;
  }

  const inSeason = (name: string, season: string) => query(collection(db, name), where('season', '==', season));
  const failed = () => onError('Tapline lost access to the shared records. Sign in again.');

  return {
    logTreeEvent: (e: NewTreeEvent): Promise<TreeEvent> => once<TreeEvent>('treeEvents', e),
    logTankEvent: (e: NewTankEvent): Promise<TankEvent> => once<TankEvent>('tankEvents', e),

    watchSites(cb: (s: Sites) => void): () => void {
      const got: Partial<Sites> = {};
      // The map opens on the three site lists; the outline joins when it arrives and never holds the first screen back.
      const send = () => { if (got.trees && got.lines && got.tanks) cb({ trees: got.trees, lines: got.lines.filter((l) => !l.removed), tanks: got.tanks, areas: got.areas ?? [] }); };
      const stops = (['trees', 'lines', 'tanks'] as const).map((name) =>
        onSnapshot(collection(db, name), (snap) => {
          got[name] = snap.docs.map((x) => x.data()) as never;
          send();
        }, failed));
      // The outline is only a picture: if it can't be read, the map still opens without it.
      stops.push(onSnapshot(collection(db, 'areas'), (snap) => {
        got.areas = snap.docs.map((x) => x.data() as Area).filter((a) => Array.isArray(a.ring));
        send();
      }, () => { got.areas = []; send(); }));
      return () => stops.forEach((s) => s());
    },

    watchEvents(season: string, cb: (e: Events) => void): () => void {
      const got: Partial<Events> = {};
      const stops = (['treeEvents', 'tankEvents'] as const).map((name) =>
        // Metadata changes too, so the server time arrives when a queued entry is sent.
        onSnapshot(inSeason(name, season), { includeMetadataChanges: true }, (snap) => {
          got[name] = snap.docs.map((x) => fromStored(x.data())) as never;
          if (got.treeEvents && got.tankEvents) cb({ treeEvents: got.treeEvents, tankEvents: got.tankEvents });
        }, failed));
      return () => stops.forEach((s) => s());
    },

    /** Keeps a shrunk photo (a JPEG data URL) and returns its id. Saved on this phone first, sent when there is signal. */
    savePhoto(data: string): Promise<string> {
      if (!isPhotoData(data)) return Promise.reject(new Error('That photo is too big or is not a photo.'));
      const id = crypto.randomUUID();
      setDoc(doc(db, 'photos', id), { id, at: Date.now(), by: who.uid, role: who.role, data, serverAt: serverTimestamp() })
        .catch(() => onError(REFUSED));
      return Promise.resolve(id);
    },

    /** A photo never changes, so this phone's copy is used when it has one. */
    async loadPhoto(id: string): Promise<string | undefined> {
      const ref = doc(db, 'photos', id);
      const there = (await getDocFromCache(ref).catch(() => undefined)) ?? (await getDocFromServer(ref).catch(() => undefined));
      const data = there?.data()?.data;
      return isPhotoData(data) ? data : undefined;
    },

    /** Trunk width in inches, or none to clear it. */
    setTrunk(treeId: string, dbhIn: number | null): Promise<void> {
      updateDoc(doc(db, 'trees', treeId), { dbhIn: dbhIn === null ? deleteField() : dbhIn }).catch(() => onError(REFUSED));
      return Promise.resolve();
    },

    /** A point added from where someone stands. Saved on this phone at once and sent when there is signal. */
    addTree(tree: Tree): Promise<void> {
      setDoc(doc(db, 'trees', tree.id), withoutUndefined(tree)).catch(() => onError(REFUSED));
      return Promise.resolve();
    },

    /** A hose line walked with the phone. Saved on this phone at once and sent when there is signal. */
    addLine(line: Line): Promise<void> {
      setDoc(doc(db, 'lines', line.id), withoutUndefined(line)).catch(() => onError(REFUSED));
      return Promise.resolve();
    },

    /** Rename a line. Saved on this phone at once and sent when there is signal. */
    renameLine(id: string, name: string): Promise<void> {
      updateDoc(doc(db, 'lines', id), { name }).catch(() => onError(REFUSED));
      return Promise.resolve();
    },

    /** Delete a line. Queued like any save when there is no signal. The record is kept, marked removed with no route, so a Gaia import does not bring it back. */
    removeLine(id: string): Promise<void> {
      updateDoc(doc(db, 'lines', id), { removed: true, route: [] }).catch(() => onError(REFUSED));
      return Promise.resolve();
    },

    setTapPlan(treeId: string, tapPlan: TapPlan): Promise<void> {
      updateDoc(doc(db, 'trees', treeId), { tapPlan }).catch(() => onError(REFUSED));
      return Promise.resolve();
    },

    /** How many of this device's entries and tree changes are still waiting to be sent. */
    pendingWriteCount(cb: (n: number) => void): () => void {
      const counts = new Map<string, number>();
      let last: number | undefined;
      const sources = [
        ['treeEvents', inSeason('treeEvents', who.season)],
        ['tankEvents', inSeason('tankEvents', who.season)],
        ['trees', collection(db, 'trees')],
        ['lines', collection(db, 'lines')],
      ] as const;
      const stops = sources.map(([name, q]) =>
        onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
          counts.set(name, snap.docs.filter((x) => x.metadata.hasPendingWrites).length);
          const total = [...counts.values()].reduce((a, b) => a + b, 0);
          if (total !== last) cb((last = total));
        }, failed));
      return () => stops.forEach((s) => s());
    },

    watchSoon(cb: (rows: { id: string; title: string; about: string; at: number }[]) => void): () => void {
      return onSnapshot(collection(db, 'comingSoon'), (snap) => cb(snap.docs.map((x) => x.data() as { id: string; title: string; about: string; at: number })), failed);
    },

    watchProperties(cb: (rows: { id: string; name: string }[]) => void): () => void {
      return onSnapshot(collection(db, 'properties'), (snap) => cb(snap.docs.map((x) => x.data() as { id: string; name: string })), failed);
    },

    watchWeather(cb: (days: DayForecast[]) => void): () => void {
      return onSnapshot(collection(db, 'weather'), (snap) => cb(snap.docs.map((x) => x.data() as DayForecast)), failed);
    },

    saveWeather(days: DayForecast[]): Promise<void> {
      if (who.role !== 'expert') {
        for (const day of days) {
          setDoc(doc(db, 'weather', day.date), withoutUndefined(day))
            .catch(() => console.warn(`forecast for ${day.date} was not shared`));
        }
      }
      return Promise.resolve();
    },
  };
}

export type Store = ReturnType<typeof createStore>;
