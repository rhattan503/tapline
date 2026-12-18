// Numbers screen model. Guarantee: pure function of its inputs; no I/O, no DOM. Dates are Pacific days.
// Copyright (c) Brass & Ember.
import { flowScore, type DayForecast } from '../../domain/outlook';
import { deriveTreeStatus } from '../../domain/status';
import { seasonTotals, type SeasonTotal } from '../../domain/seasonLog';
import type { TankEvent, Tree, TreeEvent } from '../../domain/types';
import { pacificDate } from '../owner/dashboardModel';
import { volWords, isMetric } from '../../domain/units';

export interface MetricsDay { date: string; gallons: number; lowF?: number; highF?: number; score?: number; tapped: number }
export interface MetricsModel {
  cards: { label: string; value: string; sub: string }[];
  days: MetricsDay[];
  totalGallons: number;
  planned: number;
  /** Latest Brix reading per tree, sweetest first, at most five. */
  sweetest: { name: string; brix: number; date: string }[];
  /** Totals for each season on record, newest first. */
  seasons: SeasonTotal[];
}
/** Most days drawn: a season is a few months, and a phone fits about this many bars. */
export const MAX_DAYS = 60;
const shortDate = (date: string): string => {
  const t = Date.parse(`${date}T12:00:00Z`);
  return Number.isFinite(t) ? new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(t)) : date;
};
const round1 = (n: number): number => Math.round(n * 10) / 10;

export function metricsModel(
  trees: Tree[], events: { treeEvents: TreeEvent[]; tankEvents: TankEvent[] }, season: string, allWeather: DayForecast[], now = Date.now(),
): MetricsModel {
  // Days up to today only: a forecast day has no gallons or taps yet.
  const todayStr = pacificDate(now);
  const weather = allWeather.filter((w) => w.date <= todayStr);
  const planned = trees.filter((t) => t.kind === 'tree' && t.tapPlan !== 'no');
  const treeEv = [...new Map(events.treeEvents.filter((e) => e.season === season).map((e) => [e.id, e])).values()];
  const collects = [...new Map(events.tankEvents.filter((e) => e.season === season && e.kind === 'collect' && e.gallons).map((e) => [e.id, e])).values()];

  const boils = [...new Map(events.tankEvents.filter((e) => e.season === season && e.kind === 'boil' && e.gallons && e.syrup).map((e) => [e.id, e])).values()];
  const gallons = new Map<string, number>();
  for (const e of collects) gallons.set(pacificDate(e.at), round1((gallons.get(pacificDate(e.at)) ?? 0) + (e.gallons ?? 0)));
  const wx = new Map(weather.map((w) => [w.date, w]));
  const dates = [...new Set([...gallons.keys(), ...wx.keys(), ...treeEv.map((e) => pacificDate(e.at))])].sort().slice(-MAX_DAYS);

  // Each event's day is worked out once and kept with its tree, so a redraw does not rescan every event for every day.
  const byTree = new Map<string, { day: string; e: TreeEvent }[]>();
  for (const e of treeEv) { const l = byTree.get(e.treeId) ?? []; l.push({ day: pacificDate(e.at), e }); byTree.set(e.treeId, l); }
  const days: MetricsDay[] = dates.map((date) => {
    const tapped = planned.filter((t) => deriveTreeStatus((byTree.get(t.id) ?? []).filter((x) => x.day <= date).map((x) => x.e), season) === 'tapped').length;
    const w = wx.get(date);
    const day: MetricsDay = { date, gallons: gallons.get(date) ?? 0, tapped };
    if (w) { day.lowF = w.lowF; day.highF = w.highF; day.score = flowScore(w).score; }
    return day;
  });

  const totalGallons = round1([...gallons.values()].reduce((a, b) => a + b, 0));
  const best = [...gallons.entries()].sort((a, b) => b[1] - a[1])[0];
  const nowTapped = days.length ? days[days.length - 1]!.tapped : 0;
  // Sugar: gallons-weighted Brix of the collections that have a reading, and the Rule of 86 syrup it points to.
  const reads = collects.filter((e) => e.brix !== undefined);
  const readGal = reads.reduce((a, e) => a + (e.gallons ?? 0), 0);
  const avgBrix = readGal > 0 ? reads.reduce((a, e) => a + (e.gallons ?? 0) * (e.brix ?? 0), 0) / readGal : undefined;
  const syrup = reads.reduce((a, e) => a + ((e.gallons ?? 0) * (e.brix ?? 0)) / 86, 0);
  const latest = new Map<string, TreeEvent>();
  for (const e of [...treeEv].filter((x) => x.kind === 'measure' && x.brix !== undefined).sort((a, b) => a.at - b.at)) latest.set(e.treeId, e);
  const names = new Map(trees.map((t) => [t.id, t.name.trim() || 'Unnamed tree']));
  const sweetest = [...latest.values()].filter((e) => names.has(e.treeId))
    .map((e) => ({ name: names.get(e.treeId)!, brix: e.brix!, date: pacificDate(e.at) }))
    .sort((a, b) => b.brix - a.brix || a.name.localeCompare(b.name)).slice(0, 5);
  const sapBoiled = boils.reduce((a, e) => a + (e.gallons ?? 0), 0);
  const syrupMade = boils.reduce((a, e) => a + (e.syrup ?? 0), 0);
  const bottles = events.tankEvents.filter((e) => e.season === season && e.kind === 'bottle' && e.gallons);
  const bottled = [...new Map(bottles.map((e) => [e.id, e])).values()].reduce((a, e) => a + (e.gallons ?? 0), 0);
  const cards = [
    { label: 'Gallons collected', value: String(totalGallons), sub: `season ${season}` },
    { label: 'Collections', value: String(collects.length), sub: collects.length ? `on ${gallons.size} day${gallons.size === 1 ? '' : 's'}` : 'None logged yet' },
    { label: 'Best day', value: best ? volWords(best[1]) : 'None yet', sub: best ? shortDate(best[0]) : 'Log a collection' },
    { label: 'Trees tapped', value: `${nowTapped} of ${planned.length}`, sub: 'in the plan' },
    ...(avgBrix === undefined ? [] : [
      { label: 'Sap sweetness', value: `${round1(avgBrix)} Brix`, sub: `${reads.length} reading${reads.length === 1 ? '' : 's'}` },
      { label: 'Syrup estimate', value: volWords(syrup), sub: 'Rule of 86, readings only' },
    ]),
    ...(boils.length ? [{ label: 'Syrup made', value: volWords(syrupMade, 2), sub: `${boils.length} boil${boils.length === 1 ? '' : 's'}, ${volWords(sapBoiled)} of sap` },
      { label: 'Sap to syrup', value: `${round1(sapBoiled / syrupMade)} to 1`, sub: `sap boiled per ${isMetric() ? 'litre' : 'gallon'} of syrup` }] : []),
    ...(bottled > 0 ? [{ label: 'Syrup bottled', value: volWords(bottled, 2), sub: `${bottles.length} bottling${bottles.length === 1 ? '' : 's'}` }] : []),
  ];
  return { cards, days, totalGallons, planned: planned.length, sweetest, seasons: seasonTotals(events.tankEvents) };
}
