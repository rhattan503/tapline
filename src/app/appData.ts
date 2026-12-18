// App data builder. Guarantee: pure; turns stored events into the AppData the shell renders. Only the chosen
// season counts, duplicate event ids count once, and it never throws on empty input.
// Copyright (c) Brass & Ember.
import type { Role, Tank, Tree, TreeEvent, TankEvent } from '../domain/types';
import type { OutlookForecast } from '../ui/field/outlook';
import type { AppData } from './shell';
import { deriveTreeStatus, isVisit, seasonTotals } from '../domain/status';

export interface AppDataInput {
  role: Role; now: number; season: string; trees: Tree[]; tank?: Tank;
  treeEvents: TreeEvent[]; tankEvents: TankEvent[];
  forecast: OutlookForecast | null; outlookScore: number;
}

export function buildAppData(i: AppDataInput): AppData {
  const mine = i.treeEvents.filter((e) => e.season === i.season);
  const byTree = new Map<string, TreeEvent[]>();
  for (const e of mine) byTree.set(e.treeId, [...(byTree.get(e.treeId) ?? []), e]);
  const status: AppData['status'] = {};
  const lastVisit: AppData['lastVisit'] = {};
  for (const t of i.trees) {
    const ev = byTree.get(t.id) ?? [];
    status[t.id] = deriveTreeStatus(ev, i.season);
    const visits = ev.filter(isVisit);
    if (visits.length) lastVisit[t.id] = Math.max(...visits.map((e) => e.at));
  }
  const totals = seasonTotals(i.trees, i.treeEvents, i.tankEvents, i.season);
  const seen = new Set<string>();
  let lastCollectAt: number | undefined;
  for (const e of i.tankEvents) {
    if (e.season !== i.season || e.kind !== 'collect' || seen.has(e.id)) continue;
    seen.add(e.id);
    if (lastCollectAt === undefined || e.at > lastCollectAt) lastCollectAt = e.at;
  }
  return {
    role: i.role, now: i.now, trees: i.trees, tank: i.tank, status, totalGallons: totals.gallonsTotal,
    lastCollectAt, lastVisit, forecast: i.forecast, outlookScore: i.outlookScore,
  };
}
