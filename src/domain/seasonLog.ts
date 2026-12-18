// Season log and totals. Guarantee: pure; the CSV guards text cells that start with a formula character, numbers stay numbers.
// Copyright (c) Brass & Ember.
import type { TankEvent } from './types';

export interface SeasonTotal { season: string; collected: number; sapBoiled: number; syrupMade: number; bottled: number; boils: number }

const r2 = (n: number): number => Math.round(n * 100) / 100;

/** Gallons collected, sap boiled, syrup made and syrup bottled for each season, newest first. Repeats of one event count once. */
export function seasonTotals(events: TankEvent[]): SeasonTotal[] {
  const by = new Map<string, SeasonTotal>();
  for (const e of new Map(events.map((x) => [x.id, x])).values()) {
    const t = by.get(e.season) ?? { season: e.season, collected: 0, sapBoiled: 0, syrupMade: 0, bottled: 0, boils: 0 };
    if (e.kind === 'collect') t.collected += e.gallons ?? 0;
    if (e.kind === 'boil') { t.sapBoiled += e.gallons ?? 0; t.syrupMade += e.syrup ?? 0; t.boils += 1; }
    if (e.kind === 'bottle') t.bottled += e.gallons ?? 0;
    by.set(e.season, t);
  }
  return [...by.values()].map((t) => ({ ...t, collected: r2(t.collected), sapBoiled: r2(t.sapBoiled), syrupMade: r2(t.syrupMade), bottled: r2(t.bottled) }))
    .sort((a, b) => (a.season < b.season ? 1 : -1));
}

const text = (v: string): string => {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const KIND: Record<string, string> = { collect: 'Collected', boil: 'Boiled', bottle: 'Bottled' };

/** One row per collection, boil and bottling, oldest first: when, what, gallons, syrup, Brix, note. No names, emails or places. */
export function seasonCsv(events: TankEvent[], when: (at: number) => string): string {
  const rows = [...new Map(events.filter((e) => KIND[e.kind]).map((e) => [e.id, e])).values()].sort((a, b) => a.at - b.at);
  const out = ['season,date,event,gallons,syrup_gallons,brix,note'];
  for (const e of rows) out.push([e.season, when(e.at), KIND[e.kind], e.gallons ?? '', e.syrup ?? '', e.brix ?? '', text(e.note ?? '')].join(','));
  return out.join('\r\n');
}
