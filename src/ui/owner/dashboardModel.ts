// Owner dashboard model. Guarantee: pure function of its inputs; no I/O, no DOM.
// Dates are Pacific (the sugarbush's local day). Copyright (c) Brass & Ember.
import { flowScore, type DayForecast } from '../../domain/outlook';
import { deriveTreeStatus, seasonTotals } from '../../domain/status';
import type { Line, Tank, TankEvent, Tree, TreeEvent, TreeStatus } from '../../domain/types';
import { volNum, volUnitCap, volWords } from '../../domain/units';

export interface CalibrationRow {
  date: string; gallons: number; lowF?: number; highF?: number; score?: number; flow?: number; match?: 'spot' | 'off';
}
export interface DashboardModel {
  statCards: { label: string; value: string; sub: string }[];
  bars: { label: string; gallons: number }[];
  rows: { tree: Tree; status: TreeStatus; lastAt?: number }[];
  flags: (TreeEvent | TankEvent)[];
  calibration: CalibrationRow[];
}

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' });
export const pacificDate = (ms: number): string => dayFmt.format(new Date(ms));
const round1 = (n: number): number => Math.round(n * 10) / 10;

export function dashboardModel(
  sites: { trees: Tree[]; lines: Line[]; tanks: Tank[] },
  events: { treeEvents: TreeEvent[]; tankEvents: TankEvent[] },
  season: string,
  weather: DayForecast[] = [],
): DashboardModel {
  const { trees, lines, tanks } = sites;
  const t = seasonTotals(trees, events.treeEvents, events.tankEvents, season);
  const tankEv = [...new Map(events.tankEvents.filter((e) => e.season === season).map((e) => [e.id, e])).values()];
  const treeEv = [...new Map(events.treeEvents.filter((e) => e.season === season).map((e) => [e.id, e])).values()];

  const collects = tankEv.filter((e) => e.kind === 'collect' && e.gallons).sort((a, b) => a.at - b.at);
  const last = collects[collects.length - 1];
  const pct = t.plannedTotal ? Math.round((100 * t.plannedTapped) / t.plannedTotal) : 0;
  const statCards = [
    { label: 'Trees tapped', value: `${t.plannedTapped} of ${t.plannedTotal}`, sub: `${pct}% of the plan` },
    { label: `${volUnitCap()} collected`, value: String(volNum(t.gallonsTotal)), sub: `season ${season}` },
    { label: 'Last tank reading', value: last ? volWords(last.gallons ?? 0) : 'None yet', sub: last ? pacificDate(last.at) : 'No collections logged' },
    { label: 'Open problems', value: String(t.openProblems.length), sub: t.openProblems.length ? 'Need a look' : 'All clear' },
  ];

  const bars = [
    ...tanks.map((k) => ({ label: k.name, gallons: round1(t.gallonsByTank[k.id] ?? 0) })),
    ...lines.map((l) => ({ label: l.name, gallons: round1(t.gallonsByLine[l.id] ?? 0) })),
  ].filter((b) => b.gallons > 0).sort((a, b) => b.gallons - a.gallons);

  const lastByTree = new Map<string, number>();
  for (const e of treeEv) lastByTree.set(e.treeId, Math.max(lastByTree.get(e.treeId) ?? 0, e.at));
  const rows = trees.filter((x) => x.kind === 'tree').map((tree) => {
    const status = deriveTreeStatus(treeEv.filter((e) => e.treeId === tree.id), season);
    const lastAt = lastByTree.get(tree.id);
    return lastAt === undefined ? { tree, status } : { tree, status, lastAt };
  });

  const flags = [...t.openProblems].sort((a, b) => b.at - a.at);

  const byDate = new Map<string, CalibrationRow>();
  const wx = new Map(weather.map((w) => [w.date, w]));
  const flowLatest = new Map<string, number>();
  for (const e of [...tankEv].sort((a, b) => a.at - b.at)) {
    if (e.kind !== 'collect' && e.kind !== 'flow') continue;
    const date = pacificDate(e.at);
    const row = byDate.get(date) ?? { date, gallons: 0 };
    if (e.kind === 'collect' && e.gallons) row.gallons = round1(row.gallons + e.gallons);
    if (e.kind === 'flow' && e.flow !== undefined && e.at >= (flowLatest.get(date) ?? 0)) {
      flowLatest.set(date, e.at);
      row.flow = e.flow;
      if (e.forecastMatch) row.match = e.forecastMatch;
    }
    byDate.set(date, row);
  }
  const calibration = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).map((row) => {
    const w = wx.get(row.date);
    return w ? { ...row, lowF: w.lowF, highF: w.highF, score: flowScore(w).score } : row;
  });

  return { statCards, bars, rows, flags, calibration };
}
