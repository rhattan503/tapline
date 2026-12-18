// The walk recorder's point filter. Guarantee: pure; keeps a fix only when it moves the line on, drops one that jumps further than a
// person could walk (bounced GPS), and trusts a jump that two fixes in a row agree on, so a bad first point cannot freeze the walk.
// Copyright (c) Brass & Ember.
import { distanceM } from './geo';

export interface WalkPt { lat: number; lon: number }
export interface Fix extends WalkPt { accuracyM: number }
export interface WalkState {
  pts: WalkPt[]; lastAt: number;
  /** A fix that looked like a jump, waiting for the next one to agree with it. */
  pending?: { lat: number; lon: number; at: number };
}
export const WALK_MAX = 5000;
const round6 = (n: number): number => Math.round(n * 1e6) / 1e6;
export const emptyWalk = (): WalkState => ({ pts: [], lastAt: 0 });

/** The walk after one more GPS fix at time `at` (ms). Fixes worse than 10 m are ignored. */
export function stepWalk(s: WalkState, f: Fix, at: number): { state: WalkState; full: boolean } {
  if (f.accuracyM > 10) return { state: s, full: false };
  if (s.pts.length >= WALK_MAX) return { state: s, full: true };
  const last = s.pts[s.pts.length - 1];
  const keep = (replace = false): WalkState => ({ pts: [...(replace ? s.pts.slice(0, -1) : s.pts), { lat: round6(f.lat), lon: round6(f.lon) }], lastAt: at });
  if (!last) return { state: keep(), full: false };
  const step = distanceM(last, f);
  const jump = s.lastAt > 0 && step > 25 + 4 * ((at - s.lastAt) / 1000);
  if (jump) {
    const p = s.pending;
    // The next fix agrees with the one that was refused: the person really is there (or the point we trusted was the bad one).
    if (p && distanceM(p, f) <= 10 + f.accuracyM && at - p.at <= 30_000) return { state: { ...keep(s.pts.length === 1), pending: undefined }, full: false };
    return { state: { ...s, pending: { lat: f.lat, lon: f.lon, at } }, full: false };
  }
  if (step < Math.max(3, f.accuracyM)) return { state: s.pending ? { ...s, pending: undefined } : s, full: false };
  return { state: keep(), full: false };
}

const KEY = 'tapline.walk';
const MAX_AGE_MS = 12 * 3_600_000;
export const WALK_KEY = KEY;
export const saveWalk = (storage: Pick<Storage, 'setItem'>, pts: WalkPt[], now: number, uid: string): void => {
  try { storage.setItem(KEY, JSON.stringify({ at: now, uid, pts })); } catch { /* private mode or full: the walk only lasts until the page closes */ }
};
/** A walk this person saved on this phone in the last 12 hours, or none (another person's, or anything malformed, is ignored). */
export function readWalk(storage: Pick<Storage, 'getItem'>, now: number, uid: string): WalkPt[] {
  try {
    const v = JSON.parse(storage.getItem(KEY) ?? 'null') as { at?: unknown; uid?: unknown; pts?: unknown } | null;
    if (!v || v.uid !== uid || typeof v.at !== 'number' || now - v.at > MAX_AGE_MS || !Array.isArray(v.pts)) return [];
    const ok = v.pts.filter((p): p is WalkPt => !!p && typeof (p as WalkPt).lat === 'number' && typeof (p as WalkPt).lon === 'number' && Math.abs((p as WalkPt).lat) <= 90 && Math.abs((p as WalkPt).lon) <= 180);
    return ok.slice(0, WALK_MAX);
  } catch { return []; }
}
