// Map helpers. Guarantee: pure maths, metres on a flat-earth approximation that is
// accurate to well under a metre across a 9-acre property.
// Copyright (c) Brass & Ember.
import type { Tree, Line, Tank } from './types';
import { lengthWords } from './units';

type LL = { lat: number; lon: number };
const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

export function distanceM(a: LL, b: LL): number {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** At most `max` points of a ring, evenly spread so the shape stays; a ring already small enough is returned as it is. */
export function thinRing<T>(ring: T[], max: number): T[] {
  if (max < 3 || ring.length <= max) return ring;
  return Array.from({ length: max }, (_, i) => ring[Math.floor((i * ring.length) / max)]!);
}

/** Ground area inside a ring of points, in square metres (flat-earth, as everything here). Zero for fewer than three points. */
export function ringAreaM2(ring: LL[]): number {
  const pts = ring.length > 1 && ring[0]!.lat === ring[ring.length - 1]!.lat && ring[0]!.lon === ring[ring.length - 1]!.lon ? ring.slice(0, -1) : ring;
  if (pts.length < 3) return 0;
  const lat0 = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
  const kx = (Math.PI / 180) * R * Math.cos(rad(lat0)), ky = (Math.PI / 180) * R;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
    sum += a.lon * kx * (b.lat * ky) - b.lon * kx * (a.lat * ky);
  }
  return Math.abs(sum) / 2;
}

/** North-up fit of points into size, aspect ratio kept, centred. */
export function project(points: LL[], size: { w: number; h: number }): { x: number; y: number }[] {
  if (!points.length) return [];
  const lat0 = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const k = Math.cos(rad(lat0));
  const xs = points.map((p) => p.lon * k), ys = points.map((p) => p.lat);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const dx = maxX - minX, dy = maxY - minY;
  const scale = Math.min(dx > 0 ? size.w / dx : Infinity, dy > 0 ? size.h / dy : Infinity);
  const s = Number.isFinite(scale) ? scale : 0;
  const offX = (size.w - dx * s) / 2, offY = (size.h - dy * s) / 2;
  return points.map((_, i) => ({ x: offX + (xs[i]! - minX) * s, y: offY + (maxY - ys[i]!) * s }));
}

export function nearestTree(pos: LL & { accuracyM: number }, trees: Tree[]): Tree | null {
  if (pos.accuracyM > 50) return null;
  let best: Tree | null = null, bestD = 100;
  for (const t of trees) {
    if (t.kind !== 'tree') continue;
    const d = distanceM(pos, t);
    if (d <= bestD) { best = t; bestD = d; }
  }
  return best;
}

function pointToSegmentM(p: LL, a: LL, b: LL): number {
  const k = Math.cos(rad(p.lat));
  const ax = (a.lon - p.lon) * k, ay = a.lat - p.lat, bx = (b.lon - p.lon) * k, by = b.lat - p.lat;
  const vx = bx - ax, vy = by - ay, len2 = vx * vx + vy * vy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * vx + ay * vy) / len2));
  const cx = ax + t * vx, cy = ay + t * vy;
  return Math.hypot(cx, cy) * rad(1) * R;
}

/** treeId -> lineId for each tree within maxM of a line's route (closest line wins). */
export function assignToLines(trees: Tree[], lines: Line[], maxM: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const t of trees) {
    if (t.kind !== 'tree') continue;
    let best = Infinity, bestId = '';
    for (const l of lines) {
      const r = l.route;
      let d = Infinity;
      for (let i = 0; i < r.length; i++) {
        const a = r[i]!, b = r[i + 1];
        d = Math.min(d, b ? pointToSegmentM(t, a, b) : distanceM(t, a));
      }
      if (d < best) { best = d; bestId = l.id; }
    }
    if (bestId && best <= maxM) out[t.id] = bestId;
  }
  return out;
}

/** True when the tree sits at least marginM below the tank, so sap runs downhill to it. Unknown elevation: false. */
export function belowTank(tree: Tree, tank: Tank, marginM: number): boolean {
  if (tree.eleM === undefined || tank.eleM === undefined) return false;
  return tree.eleM <= tank.eleM - marginM;
}

// ---- Finding where you stand among the trees ----

/** "40 ft", or "0.3 mi" once it is a quarter mile or more; metres and kilometres when the setting is metric. */
export const distanceWords = lengthWords;

const POINTS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
/** Compass direction from one place to another, in words. */
export function bearingWords(from: LL, to: LL): string {
  const y = Math.sin(rad(to.lon - from.lon)) * Math.cos(rad(to.lat));
  const x = Math.cos(rad(from.lat)) * Math.sin(rad(to.lat)) - Math.sin(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.cos(rad(to.lon - from.lon));
  const deg = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  return POINTS[Math.round(deg / 45) % 8]!;
}

export interface Here extends LL { accuracyM: number; /** Height above sea level in metres, when the phone reports it. */ altM?: number; /** How far off that height may be, in metres. */ altAccM?: number; /** Direction of travel from the GPS, degrees from true north, when the phone gives one. */ headingDeg?: number; /** Speed in metres per second, when the phone gives one. */ speedMps?: number }

/** Closest real tree to where you stand, however far, with how far and which way. */
export function nearestTo(pos: LL, trees: Tree[]): { tree: Tree; m: number; way: string } | null {
  let best: Tree | null = null, bestD = Infinity;
  for (const t of trees) {
    if (t.kind !== 'tree') continue;
    const d = distanceM(pos, t);
    if (d < bestD) { best = t; bestD = d; }
  }
  return best ? { tree: best, m: bestD, way: bearingWords(pos, best) } : null;
}

/**
 * Splits trees into separate patches of woods: two trees closer than gapM share a patch (chained).
 * Returns patch letters, biggest patch first ("A", "B", ...), keyed by tree id. One patch gives no split.
 */
export function patchesOf(trees: Tree[], gapM = 150): Record<string, string> {
  const left = [...trees];
  const groups: Tree[][] = [];
  while (left.length) {
    const group = [left.pop()!];
    for (let i = 0; i < group.length; i++) {
      for (let j = left.length - 1; j >= 0; j--) {
        if (distanceM(group[i]!, left[j]!) <= gapM) group.push(...left.splice(j, 1));
      }
    }
    groups.push(group);
  }
  groups.sort((a, b) => b.length - a.length);
  const out: Record<string, string> = {};
  groups.forEach((g, i) => g.forEach((t) => { out[t.id] = String.fromCharCode(65 + Math.min(i, 25)); }));
  return out;
}

export interface PropertyRow { id: string; name: string }
export interface PatchInfo { letter: string; anchor: string; count: number; sample: string; name: string; ids: string[] }

/** Each patch of woods with the property name the owner gave it (stored under any one of its trees' ids). */
export function patchInfo(trees: Tree[], stored: PropertyRow[] = []): PatchInfo[] {
  const patch = patchesOf(trees);
  const names = new Map(stored.map((p) => [p.id, p.name]));
  const letters = [...new Set(Object.values(patch))].sort();
  return letters.map((letter) => {
    const mine = trees.filter((t) => patch[t.id] === letter).sort((a, b) => (a.id < b.id ? -1 : 1));
    const name = mine.map((t) => names.get(t.id)).find((n) => !!n) ?? '';
    const sample = [...mine].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })).slice(0, 3).map((t) => t.name.trim() || 'Unnamed tree').join(', ');
    return { letter, anchor: mine[0]!.id, count: mine.length, sample, name, ids: mine.map((t) => t.id) };
  });
}

export interface RollupRow { name: string; trees: number; tapped: number; untapped: number; paused: number }
/** Trees and tap status for each property (or patch, until it is named), in the order of the tree list. */
export function propertyRollup(trees: Tree[], status: Record<string, string>, stored: PropertyRow[] = []): RollupRow[] {
  // Patches come from every tree, removed ones included, so names and letters match the tree list; removed trees are only left out of the counts.
  const sites = trees.filter((t) => t.kind === 'tree');
  return patchInfo(sites, stored).map((p) => {
    const live = p.ids.filter((i) => status[i] !== 'removed');
    const st = (id: string): string => status[id] ?? 'untapped';
    return { name: p.name || `Patch ${p.letter}`, trees: live.length, tapped: live.filter((i) => st(i) === 'tapped').length,
      untapped: live.filter((i) => st(i) === 'untapped').length, paused: live.filter((i) => st(i) === 'paused').length };
  });
}
