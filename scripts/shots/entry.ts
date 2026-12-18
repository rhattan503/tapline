// Guide pictures. Guarantee: every screen is drawn from the app's own renderers with made-up trees at a made-up place
// (a seeded scatter at 44.1, -121.5), a sample name and a sample address; no real point, person or photo.
// Copyright (c) Brass & Ember.
import '../../src/ui/theme.css';
import { renderScreen } from '../../src/app/shell';
import { renderAppBar } from '../../src/ui/accountMenu';
import { metricsModel } from '../../src/ui/field/metricsModel';
import { dashboardModel } from '../../src/ui/owner/dashboardModel';

const NOW = Date.parse('2027-03-04T19:00:00Z');
let seed = 7; const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const trees = Array.from({ length: 24 }, (_, i) => ({ id: `t${i}`, kind: 'tree' as const, name: `Maple ${i + 1}`, species: 'Bigleaf maple', lat: 44.1 + rnd() * 0.002, lon: -121.5 + rnd() * 0.002, tapPlan: 'yes' as const, notes: '' }));
const tank = { id: 'tank', name: 'Sample tank', lat: 44.0995, lon: -121.5005 };
const status: Record<string, string> = {}; trees.forEach((t, i) => { status[t.id] = i < 14 ? 'tapped' : i < 17 ? 'paused' : 'untapped'; });
const day = (d: number): number => NOW - d * 86_400_000;
const sites = { trees, lines: [{ id: 'l1', name: 'Upper line', tankId: 'tank', route: [] }], tanks: [tank] };
const events = {
  treeEvents: trees.slice(0, 14).map((t, i) => ({ id: `e${i}`, treeId: t.id, season: '2026-27', kind: 'tap', at: day(10 - (i % 5)), by: 'Sample', role: 'operator' })) as never[],
  tankEvents: [3, 4, 5, 8, 9].map((d, i) => ({ id: `k${i}`, tankId: 'tank', season: '2026-27', kind: 'collect', at: day(d), by: 'Sample', role: 'operator', gallons: 40 + i * 25 })) as never[],
};
// Eight days back (for Numbers) and seven ahead (for Today and Outlook), so no guide screen is an empty state.
const forecast = { days: Array.from({ length: 15 }, (_, i) => ({ date: new Date(NOW + (i - 8) * 86_400_000).toISOString().slice(0, 10), lowF: 24 + (i % 3), highF: 38 + (i % 4) * 2, lowIsTonight: false })), fetchedAt: NOW, stale: false };
const data: never = { role: 'owner', now: NOW, trees, tank, status, totalGallons: 180, lastVisit: {}, forecast, outlookScore: 7, lines: [], weather: forecast.days, metrics: metricsModel(trees as never, events as never, '2026-27', forecast.days, NOW), tankEvents: events.tankEvents, treeEvents: events.treeEvents, season: '2026-27',
  dashboard: dashboardModel(sites as never, events as never, '2026-27'), account: { name: 'Sample Owner', email: 'owner@example.org', role: 'owner' }, prefs: { theme: 'auto', view: 'auto' } } as never;
(window as unknown as { show: (n: string, theme: string, layout: string) => void }).show = (name, theme, layout) => {
  document.documentElement.dataset.theme = theme; document.documentElement.dataset.layout = layout;
  const open = name === 'menu';
  const screen = open ? 'home' : name;
  (document.getElementById('app') as HTMLElement).innerHTML = renderAppBar((data as never as { account: never }).account, { open, unseen: open, theme: 'auto', installable: open })
    + renderScreen({ screen } as never, data);
};
