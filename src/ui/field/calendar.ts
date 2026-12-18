// Month calendar of weather and sap. Guarantee: pure string output, every colour also said in words; a day shows
// the low and high, how good a sap day it was or is forecast to be, and the gallons collected. Past days show the last
// forecast Tapline saved for them, not a station reading, and the screen says so. Copyright (c) Brass & Ember.
import { flowScore, type DayForecast, type OutlookLabel } from '../../domain/outlook';
import { tempWords, volWords } from '../../domain/units';

export interface CalendarState {
  month: string; // YYYY-MM
  today: string; // YYYY-MM-DD, Pacific
  days: DayForecast[]; // saved and forecast days; a later entry for a date wins
  gallonsByDay: Record<string, number>;
}

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
export const isMonth = (s: string | undefined): s is string => !!s && MONTH_RE.test(s);

/** The month before or after (delta -1 or 1), as YYYY-MM. */
export function shiftMonth(month: string, delta: number): string {
  const [y = 0, m = 1] = month.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`;
}

const monthWords = (month: string): string =>
  new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T12:00:00Z`));
const dayWords = (date: string): string =>
  new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));

const CLASS: Record<OutlookLabel, string> = { 'Good run': 'good', Weak: 'weak', 'No freeze': 'none' };
const WORDS: Record<OutlookLabel, string> = { 'Good run': 'Good run', Weak: 'Weak', 'No freeze': 'No freeze' };

/** Weeks of the month, Sunday first; days outside the month are null. */
export function monthWeeks(month: string): (string | null)[][] {
  const [y = 0, m = 1] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: first.getUTCDay() }, () => null);
  for (let d = 1; d <= count; d++) cells.push(`${month}-${String(d).padStart(2, '0')}`);
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

function cell(date: string, wx: DayForecast | undefined, gal: number | undefined, today: string): string {
  const n = Number(date.slice(8));
  const when = date < today ? 'past' : date === today ? 'today' : 'ahead';
  const f = wx ? flowScore(wx) : undefined;
  const gallons = gal ? volWords(gal) : '';
  const label = [dayWords(date), when === 'today' ? 'today' : '', wx ? `low ${Math.round(wx.lowF)}, high ${Math.round(wx.highF)} degrees` : 'no weather saved',
    f ? `${WORDS[f.label]}, ${f.score} of 10${wx?.freezeHours !== undefined && (wx.freezeHours > 0 || wx.lowF >= 32) ? `, ${wx.freezeHours} hours below freezing` : ''}` : '', gallons && `${gallons} collected`].filter(Boolean).join('. ');
  return `<td class="cal-day cal-${f ? CLASS[f.label] : 'blank'} cal-${when}" data-day="${esc(date)}" aria-label="${esc(label)}">` +
    `<span class="cal-n">${n}</span>` +
    (wx ? `<span class="cal-t">${tempWords(wx.lowF, true)}/${tempWords(wx.highF, true)}</span>` : '') +
    (f ? `<span class="cal-f">${esc(WORDS[f.label])}</span>` : '') +
    (gallons ? `<span class="cal-g">${esc(gallons)}</span>` : '') + `</td>`;
}

export function renderCalendar(s: CalendarState): string {
  const wx = new Map(s.days.map((d) => [d.date, d]));
  const head = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => `<th scope="col">${d}</th>`).join('');
  const body = monthWeeks(s.month).map((w) => `<tr>${w.map((d) => d ? cell(d, wx.get(d), s.gallonsByDay[d], s.today) : '<td class="cal-day cal-out" aria-hidden="true"></td>').join('')}</tr>`).join('');
  const thisMonth = s.today.slice(0, 7);
  return `<section class="calendar"><h1>Weather calendar</h1>` +
    `<nav class="cal-nav" aria-label="Month"><a class="btn btn-quiet" href="#/calendar/${shiftMonth(s.month, -1)}" aria-label="Previous month">‹</a>` +
    `<h2 aria-live="polite">${esc(monthWords(s.month))}</h2>` +
    `<a class="btn btn-quiet" href="#/calendar/${shiftMonth(s.month, 1)}" aria-label="Next month">›</a></nav>` +
    (s.month === thisMonth ? '' : `<p class="cal-today"><a href="#/calendar/${thisMonth}">Back to this month</a></p>`) +
    `<table class="cal-grid"><caption class="visually-hidden">${esc(monthWords(s.month))}: low and high, sap outlook and volume collected for each day</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>` +
    `<ul class="cal-key" aria-label="Key"><li><i class="cal-sw cal-good"></i>Good run</li><li><i class="cal-sw cal-weak"></i>Weak</li><li><i class="cal-sw cal-none"></i>No freeze</li></ul>` +
    `<p class="soft">Days ahead come from the National Weather Service forecast, about a week out. Past days show the last forecast Tapline saved for that day, not a station reading, and only days the app was opened on have one. Gallons are what was collected that day.</p></section>`;
}
