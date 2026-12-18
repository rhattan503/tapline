// Tank screen markup. Guarantee: pure string output, everything escaped, meaning in words,
// experts get no buttons that write,
// and only owners see the season total. Copyright (c) Brass & Ember.
import type { Role, Tank } from '../../domain/types';
import type { MetricsDay } from './metricsModel';
import { pacificDate } from '../owner/dashboardModel';
import { volWords, volNum, isMetric } from '../../domain/units';

export interface TankScreenState {
  tank: Tank; role: Role; totalGallons: number; lastCollectAt?: number; now: number;
  /** The season's days, oldest first, for the owner's timeline. */
  days?: MetricsDay[];
}

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function ago(at: number, now: number): string {
  const mins = Math.max(0, Math.round((now - at) / 60_000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
  return `${Math.round(hrs / 24)} days ago`;
}

const BUTTONS: [string, string][] = [
  ['log-collect', 'Log a collection'], ['log-boil', 'Log a boil'], ['log-bottle', 'Log bottling'], ['log-check', 'Tank looks fine'], ['log-problem', 'Report a problem'],
];

const dayWords = (date: string): string => {
  const t = Date.parse(`${date}T12:00:00Z`);
  return Number.isFinite(t) ? new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(t)) : date;
};

/** The season in a few lines: first taps, most trees tapped, best day and last collection, over a strip of gallons per day. */
export function renderSeasonTimeline(days: MetricsDay[]): string {
  const hauls = days.filter((d) => d.gallons > 0);
  if (!hauls.length && !days.some((d) => d.tapped > 0)) return '';
  const rows: [string, string][] = [];
  const first = days.find((d) => d.tapped > 0);
  if (first) rows.push(['First taps', `${dayWords(first.date)}, ${first.tapped} tree${first.tapped === 1 ? '' : 's'}`]);
  const most = days.reduce((m, d) => (d.tapped > m.tapped ? d : m), { date: '', tapped: 0, gallons: 0 } as MetricsDay);
  if (most.tapped > 0 && most.tapped !== first?.tapped) rows.push(['Most tapped', `${dayWords(most.date)}, ${most.tapped} trees`]);
  if (hauls.length) {
    const best = hauls.reduce((m, d) => (d.gallons > m.gallons ? d : m));
    rows.push(['Best day', `${dayWords(best.date)}, ${volWords(best.gallons)}`]);
    const last = hauls[hauls.length - 1]!;
    rows.push(['Last collection', `${dayWords(last.date)}, ${volWords(last.gallons)}`]);
  }
  const max = Math.max(1, ...days.map((d) => d.gallons));
  const strip = hauls.length
    ? `<div class="tank-strip" aria-hidden="true">${days.map((d) => `<i style="height:${Math.round((d.gallons / max) * 100)}%"></i>`).join('')}</div>` : '';
  return `<section class="tank-timeline"><h3>This season</h3>${strip}<dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></section>`;
}

/** The last seven days at a glance: gallons in words, over a bar for each day. None when the season has no days yet. */
export function weekLine(days: MetricsDay[] | undefined, today?: string): string {
  // The season's days also hold forecast dates still to come, so count back from today, not from the end of the list.
  const upto = today ? days?.filter((d) => d.date <= today) : days;
  if (!upto?.length) return '';
  const last = upto.slice(-7);
  const gal = Math.round(last.reduce((a, d) => a + d.gallons, 0) * 10) / 10;
  const max = Math.max(1, ...last.map((d) => d.gallons));
  const bars = last.map((d) => `<i style="height:${Math.max(4, Math.round((d.gallons / max) * 100))}%"></i>`).join('');
  return `<div class="tank-week"><p>${gal > 0 ? `${isMetric() ? `${volNum(gal)} litres` : `${gal} gallon${gal === 1 ? '' : 's'}`} in the last 7 days` : 'Nothing collected in the last 7 days'}</p><div class="tank-strip" aria-hidden="true">${bars}</div></div>`;
}

export function renderTankScreen(s: TankScreenState): string {
  const last = s.lastCollectAt === undefined || s.totalGallons <= 0
    ? 'Nothing collected yet' : `Last collected ${ago(s.lastCollectAt, s.now)}`;
  const writes = s.role === 'owner' || s.role === 'operator';
  const actions = writes
    ? `<div class="tank-actions">${BUTTONS.map(([a, l]) => `<button class="btn btn-field" data-action="${a}">${l}</button>`).join('')}</div>`
    : '<p class="note">This screen is view only for experts.</p>';
  const week = weekLine(s.days, pacificDate(s.now));
  return `<section class="tank-screen"><h2>${esc(s.tank.name)}</h2>`
    + (s.role === 'owner' ? `<p class="tank-total">${volWords(s.totalGallons)} this season</p>` : '')
    + `<p class="tank-last">${last}</p>${week}${actions}`
    + (s.role === 'owner' && s.days ? renderSeasonTimeline(s.days) : '') + '</section>';
}
