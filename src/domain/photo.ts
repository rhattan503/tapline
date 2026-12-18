// Photo rules. Guarantee: pure; one size limit and one format shared by the phone and the security rules,
// and photo-to-waypoint linking that never links across more than 5 minutes unless GPS puts it within 15 m.
// Copyright (c) Brass & Ember.
import { distanceM } from './geo';

export const MAX_EDGE = 1280;
export const MAX_BYTES = 700 * 1024;
export const PHOTO_PREFIX = 'data:image/jpeg;base64,';
export const GPS_MATCH_M = 15;
export const TIME_MATCH_MS = 5 * 60_000;

/** Longest side at most `max`, shape kept, never enlarged, never zero. */
export function fitWithin(w: number, h: number, max = MAX_EDGE): { w: number; h: number } {
  const scale = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

/** The real size of a base64 data URL's picture, in bytes. */
export function dataUrlBytes(dataUrl: string): number {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

const PHOTO_SHAPE = /^data:image\/jpeg;base64,[A-Za-z0-9+/]*={0,2}$/; // only base64 text, so it is safe inside an attribute

export const isPhotoData = (s: unknown): s is string =>
  typeof s === 'string' && PHOTO_SHAPE.test(s) && dataUrlBytes(s) <= MAX_BYTES;

export interface PhotoMeta { id: string; takenAt: Date; lat?: number; lon?: number }
export interface WaypointMeta { id: string; time?: string; lat: number; lon: number }

/** photo id -> waypoint id. A photo with no match is left out. */
export function linkPhotos(photos: PhotoMeta[], waypoints: WaypointMeta[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of photos) {
    if (p.lat !== undefined && p.lon !== undefined) {
      let best: { id: string; m: number } | undefined;
      for (const w of waypoints) {
        const m = distanceM({ lat: p.lat, lon: p.lon }, w);
        if (m <= GPS_MATCH_M && (!best || m < best.m)) best = { id: w.id, m };
      }
      if (best) { out[p.id] = best.id; continue; }
    }
    const taken = p.takenAt.getTime();
    if (Number.isNaN(taken)) continue;
    let best: { id: string; dt: number } | undefined;
    for (const w of waypoints) {
      const dt = w.time ? Math.abs(taken - Date.parse(w.time)) : NaN;
      if (dt < TIME_MATCH_MS && (!best || dt < best.dt)) best = { id: w.id, dt };
    }
    if (best) out[p.id] = best.id;
  }
  return out;
}

export const TREE_MATCH_M = 25;

/** The tree id closest to a photo's GPS fix, within `maxM`; undefined when none is near enough. Ties go to the first. */
export function nearestTree(fix: { lat: number; lon: number }, trees: { id: string; lat: number; lon: number }[], maxM = TREE_MATCH_M): { id: string; m: number } | undefined {
  let best: { id: string; m: number } | undefined;
  for (const t of trees) {
    const m = distanceM(fix, t);
    if (m <= maxM && (!best || m < best.m)) best = { id: t.id, m };
  }
  return best;
}

export const TARGET_BYTES = 150 * 1024;
const EDGES = [1280, 1024, 800, 640];
const Q_BEST = 0.85, Q_LEAST = 0.5, Q_LAST_RESORT = 0.35;

/**
 * The best-looking picture that fits the target size: the largest size first, and on it the highest JPEG quality that
 * still fits (found by halving). Only when even the lowest acceptable quality is too big does the picture get smaller.
 * `encode` draws the picture at that long edge and quality and returns a data URL; nothing here touches a canvas.
 */
export async function compressToTarget(encode: (edge: number, quality: number) => Promise<string> | string): Promise<string> {
  const fits = (url: string): boolean => isPhotoData(url) && dataUrlBytes(url) <= TARGET_BYTES;
  for (const edge of EDGES) {
    const best = await encode(edge, Q_BEST);
    if (fits(best)) return best;
    if (!fits(await encode(edge, Q_LEAST))) continue;
    let lo = Q_LEAST, hi = Q_BEST, keep = await encode(edge, lo);
    for (let i = 0; i < 4; i++) {
      const mid = (lo + hi) / 2, url = await encode(edge, mid);
      if (fits(url)) { lo = mid; keep = url; } else hi = mid;
    }
    return keep;
  }
  const last = await encode(EDGES[EDGES.length - 1]!, Q_LAST_RESORT);
  if (isPhotoData(last)) return last;
  throw new Error('That photo is too big, even shrunk. Try another one.');
}
