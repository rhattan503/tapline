// Sap Outlook screen markup. Guarantee: pure string output, everything escaped, meaning always in words
// (never color or fill alone), no jargon, and experts get no buttons that write. Copyright (c) Brass & Ember.
import { flowScore, type DayForecast } from '../../domain/outlook';
import type { Role } from '../../domain/types';
import { describeScore, glassSvg } from './glass';
import { tempWords, freezeWords, isMetric } from '../../domain/units';

export interface OutlookForecast { days: DayForecast[]; fetchedAt: number; stale: boolean; source?: { lat: number; lon: number; what?: string } }

/** Where the temperatures come from, with a link to that exact forecast page. Rounded to 2 places (about 1 km), as NWS does. */
export function forecastSourceNote(source: { lat: number; lon: number; what?: string } | undefined): string {
  if (!source || !Number.isFinite(source.lat) || !Number.isFinite(source.lon)) return '';
  const lat = source.lat.toFixed(2), lon = source.lon.toFixed(2);
  return `<p class="note forecast-source">Temperatures: <a href="https://forecast.weather.gov/MapClick.php?lat=${lat}&amp;lon=${lon}" target="_blank" rel="noopener noreferrer">National Weather Service forecast</a> `
    + `for the grid square at ${source.what ?? 'the tank'} (${lat}, ${lon}). It is a forecast for that spot, not a reading from a weather station.</p>`;
}
export interface OutlookState { forecast: OutlookForecast | null; role: Role; now: number }

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const pacificDate = (ms: number): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date(ms));

/** "Wed, Dec 16" for a Pacific calendar date; the date is noon UTC so no time zone can move it a day. */
function dateWords(date: string, style: 'short' | 'long'): string {
  const t = Date.parse(`${date}T12:00:00Z`);
  if (!Number.isFinite(t)) return date;
  return new Intl.DateTimeFormat('en-US', { weekday: style, month: style, day: 'numeric', timeZone: 'UTC' }).format(new Date(t));
}
const isToday = (date: string, now: number): boolean => date === pacificDate(now);

function age(fetchedAt: number, now: number): string {
  const mins = Math.max(0, Math.round((now - fetchedAt) / 60_000));
  if (mins < 1) return 'Updated just now';
  if (mins < 60) return `Updated ${mins} minute${mins === 1 ? '' : 's'} ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `Updated ${hrs} hour${hrs === 1 ? '' : 's'} ago`;
  return `Updated ${Math.round(hrs / 24)} days ago`;
}

/** "9 h below 32°" under a day's temperatures; nothing when the hourly forecast did not cover that night. */
// The daily low and the hourly forecast are separate Weather Service numbers and can differ by a degree or two: a 31° low
// with every hour at 32° is "may", never "no hours" and never a dip the hours don't show (Robert, Dec 17).
export function freezeNote(d: { freezeHours?: number; lowF?: number }): string {
  if (d.freezeHours === undefined) return '';
  const words = d.freezeHours === 0 ? (d.lowF !== undefined && d.lowF < 32 ? `May dip below ${freezeWords()}` : `No hours below ${freezeWords()}`) : `${d.freezeHours} h below ${freezeWords()}`;
  return `<small class="freeze-hours">${words}</small>`;
}

/** Daily low-to-high bars for the week with the 32° line, so the freeze and thaw are seen at a glance. Words and a table back it up. */
export function forecastChart(days: DayForecast[]): string {
  const d = days.slice(0, 7);
  if (d.length < 2) return '';
  const W = 320, H = 150, L = 30, R = 8, T = 10, B = 22;
  const lo = Math.min(20, ...d.map((x) => Math.floor(x.lowF))), hi = Math.max(50, ...d.map((x) => Math.ceil(x.highF)));
  const y = (f: number): number => T + ((H - T - B) * (hi - f)) / (hi - lo);
  const band = (W - L - R) / d.length;
  const bars = d.map((x, i) => {
    const cx = L + band * (i + 0.5), flows = x.lowF < 32 && x.highF > 32;
    return `<line class="${flows ? 'temp flow' : 'temp'}" x1="${cx}" x2="${cx}" y1="${y(x.highF)}" y2="${y(x.lowF)}"/>`
      + `<text x="${cx}" y="${H - 6}" text-anchor="middle" class="axis">${esc(dateWords(x.date, 'short').split(',')[0]!)}</text>`;
  }).join('');
  const grid = [hi, 32, lo].map((t) => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" class="${t === 32 ? 'freeze' : 'grid'}"/><text x="${L - 4}" y="${y(t) + 3}" text-anchor="end" class="axis">${t === 32 ? freezeWords() : tempWords(t, true)}</text>`).join('');
  const n = d.filter((x) => x.lowF < 32 && x.highF > 32).length;
  const label = `Daily low and high for the next ${d.length} days. ${n} of them drop below ${freezeWords()} and rise above it, the pattern sap runs on.`;
  return `<section class="chart-card"><h2>Freeze and thaw</h2><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${grid}${bars}</svg><p class="soft">${esc(label)}</p></section>`;
}

export function renderOutlook(state: OutlookState): string {
  const { forecast, role, now } = state;
  if (!forecast || forecast.days.length === 0) {
    return `<section class="outlook"><p class="eyebrow">Sap outlook</p>` +
      `<p>No forecast yet. Connect to the internet once and Tapline will fetch it.</p></section>`;
  }
  // A saved forecast can be days old: passed days are dropped so the first row is never yesterday.
  const days = forecast.days.filter((d) => d.date >= pacificDate(now));
  const today = days[0];
  if (!today) {
    return `<section class="outlook"><p class="eyebrow">Sap outlook</p>` +
      `<p>The saved forecast is out of date. Connect to the internet for a fresh one.</p></section>`;
  }
  const t = flowScore(today);
  const buttons = role === 'expert' ? '' :
    `<div class="outlook-feedback"><p>Did the sap match this?</p>` +
    `<button type="button" class="btn btn-field" data-action="flow-spot-on">Spot on</button>` +
    `<button type="button" class="btn btn-field" data-action="flow-not-so-much">Not so much</button></div>`;
  const staleNote = forecast.stale
    ? `<p class="note">This forecast is more than a day old. Connect to the internet for a fresh one.</p>` : '';
  const rows = days.slice(0, 7).map((d, i) => {
    const f = flowScore(d);
    return `<li data-day="${esc(d.date)}"><span class="day">${esc(dateWords(d.date, 'short'))}` +
      `${isToday(d.date, now) ? '<small>Today</small>' : ''}</span>` +
      `<span class="temps">${tempWords(d.lowF, true)} / ${tempWords(d.highF, true)}${freezeNote(d)}</span>` +
      `<span class="label">${esc(f.label)}</span><span class="score">${f.score} of 10</span>` +
      `<span class="mini">${glassSvg(f.score, `d${i}`)}</span></li>`;
  }).join('');
  return `<section class="outlook"><div class="outlook-head"><p class="eyebrow">Sap outlook</p><a href="#/calendar">Weather calendar <span aria-hidden="true">›</span></a></div>` +
    `<div class="outlook-today">${glassSvg(t.score, 'today')}` +
    `<div><h2>${esc(isToday(today.date, now) ? 'Today' : 'Next')}, ${esc(dateWords(today.date, 'long'))}: ${esc(t.label)}</h2><p>${describeScore(t.score)}</p>` +
    `${today.freezeHours === undefined || today.freezeHours === 0 ? '' : `<p class="soft">The night before is forecast below ${freezeWords()}${isMetric() ? '' : 'F'} for ${today.freezeHours} hour${today.freezeHours === 1 ? '' : 's'}. Tapline does not score freeze length yet; it is shown so you can compare it with what your tanks give.</p>`}` +
    `<p class="soft">${esc(age(forecast.fetchedAt, now))}</p></div></div>` +
    `${staleNote}${buttons}${forecastChart(days)}<ul class="outlook-days">${rows}</ul>${forecastSourceNote(forecast.source)}</section>`;
}
