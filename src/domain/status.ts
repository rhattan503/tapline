// Derived status and season totals. Guarantee: pure functions over append-only
// event logs; duplicate ids count once; other seasons are ignored.
// Copyright (c) Brass & Ember.
import type { Tree, TreeEvent, TankEvent, TreeStatus } from './types';

/** Keep the first event per id, drop other seasons, order by (at, serverAt). */
function inSeason<E extends { id: string; season: string; at: number; serverAt?: number }>(
  events: E[], season: string,
): E[] {
  const seen = new Set<string>();
  const out: E[] = [];
  for (const e of events) {
    if (e.season !== season || seen.has(e.id)) continue;
    seen.add(e.id);
    out.push(e);
  }
  return out.sort((a, b) => a.at - b.at || (a.serverAt ?? 0) - (b.serverAt ?? 0));
}

/** A note (a photo or a comment added later) is not a visit to the tree; every other event is. */
export const isVisit = (e: { kind: string }): boolean => e.kind !== 'note';

/** Status of one tree from its events. Remove is final; pause/resume only act on a tapped/paused tree. */
export function deriveTreeStatus(events: TreeEvent[], season: string): TreeStatus {
  let s: TreeStatus = 'untapped';
  for (const e of inSeason(events, season)) {
    if (s === 'removed') break;
    if (e.kind === 'remove') s = 'removed';
    else if (e.kind === 'tap') s = 'tapped';
    else if (e.kind === 'pause' && s === 'tapped') s = 'paused';
    else if (e.kind === 'resume' && s === 'paused') s = 'tapped';
  }
  return s;
}

export function seasonTotals(
  trees: Tree[], treeEvents: TreeEvent[], tankEvents: TankEvent[], season: string,
): {
  plannedTapped: number; plannedTotal: number; gallonsTotal: number;
  gallonsByTank: Record<string, number>; gallonsByLine: Record<string, number>;
  openProblems: (TreeEvent | TankEvent)[]; lastVisitAt?: number;
} {
  const tEv = inSeason(treeEvents, season);
  const kEv = inSeason(tankEvents, season);
  const planned = trees.filter((t) => t.kind === 'tree' && t.tapPlan === 'yes');
  const byTree = new Map<string, TreeEvent[]>();
  for (const e of tEv) byTree.set(e.treeId, [...(byTree.get(e.treeId) ?? []), e]);
  const plannedTapped = planned.filter((t) => deriveTreeStatus(byTree.get(t.id) ?? [], season) === 'tapped').length;

  const gallonsByTank: Record<string, number> = {};
  const gallonsByLine: Record<string, number> = {};
  let gallonsTotal = 0;
  for (const e of kEv) {
    if (e.kind !== 'collect' || !e.gallons) continue;
    gallonsTotal += e.gallons;
    gallonsByTank[e.tankId] = (gallonsByTank[e.tankId] ?? 0) + e.gallons;
    if (e.lineId) gallonsByLine[e.lineId] = (gallonsByLine[e.lineId] ?? 0) + e.gallons;
  }
  const all: (TreeEvent | TankEvent)[] = [...tEv, ...kEv];
  const openProblems = all.filter((e) => e.kind === 'problem');
  const visits = all.filter(isVisit);
  const lastVisitAt = visits.length ? Math.max(...visits.map((e) => e.at)) : undefined;
  return { plannedTapped, plannedTotal: planned.length, gallonsTotal, gallonsByTank, gallonsByLine, openProblems, lastVisitAt };
}
