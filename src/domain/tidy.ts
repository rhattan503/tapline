// Owner Tidy finders. Guarantee: pure and read-only; they only point at things, and nothing is changed until the owner confirms.
// Copyright (c) Brass & Ember.
import type { Tree, TreeEvent } from './types';
import { distanceM } from './geo';

export interface DuplicatePair { keep: Tree; drop: Tree; keepEvents: number; dropEvents: number; metres: number }
export interface TidyReport { pairs: DuplicatePair[]; orphanEvents: number; noPlace: number }

/** Sites closer than this are the same tree imported twice. */
export const SAME_SPOT_M = 3;

/** Repeat imports and orphaned records. The copy with more logged events (then the older id) is the one to keep. */
export function findTidy(trees: Tree[], events: TreeEvent[]): TidyReport {
  const sites = trees.filter((t) => t.kind === 'tree');
  const count: Record<string, number> = {};
  for (const e of events) count[e.treeId] = (count[e.treeId] ?? 0) + 1;
  const used = new Set<string>();
  const pairs: DuplicatePair[] = [];
  const sorted = [...sites].sort((a, b) => a.id.localeCompare(b.id));
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    if (!a) continue;
    if (used.has(a.id) || !Number.isFinite(a.lat) || !Number.isFinite(a.lon)) continue;
    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j];
      if (!b) continue;
      if (used.has(b.id) || !Number.isFinite(b.lat) || !Number.isFinite(b.lon)) continue;
      const m = distanceM(a, b);
      if (m > SAME_SPOT_M) continue;
      const ea = count[a.id] ?? 0, eb = count[b.id] ?? 0;
      const [keep, drop] = eb > ea ? [b, a] : [a, b];
      pairs.push({ keep, drop, keepEvents: count[keep.id] ?? 0, dropEvents: count[drop.id] ?? 0, metres: Math.round(m * 10) / 10 });
      used.add(a.id); used.add(b.id);
      break;
    }
  }
  const known = new Set(trees.map((t) => t.id));
  const orphanEvents = events.filter((e) => !known.has(e.treeId)).length;
  const noPlace = sites.filter((t) => !Number.isFinite(t.lat) || !Number.isFinite(t.lon)).length;
  return { pairs, orphanEvents, noPlace };
}
