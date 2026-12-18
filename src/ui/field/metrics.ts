// Numbers screen markup. Guarantee: pure string output, everything escaped, every chart has a text summary
// and a table of its values (never bar height or color alone), no scripts. Copyright (c) Brass & Ember.
import type { MetricsDay, MetricsModel } from './metricsModel';
import { tempWords, freezeWords, volNum, volUnit, volUnitCap, volWords } from '../../domain/units';

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const W = 320, H = 150, L = 30, R = 8, T = 10, B = 22;
const short = (date: string): string => {
  const t = Date.parse(`${date}T12:00:00Z`);
  return Number.isFinite(t) ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(t)) : date;
};
const x = (i: number, n: number): number => L + ((W - L - R) * (n <= 1 ? 0.5 : i / (n - 1)));
const bandX = (i: number, n: number): number => L + ((W - L - R) * (i + 0.5)) / n;

function frame(label: string, inner: string, top: string, ticks: { y: number; text: string }[], first: string, last: string): string {
  const grid = ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${t.y}" y2="${t.y}" class="grid"/><text x="${L - 4}" y="${t.y + 3}" text-anchor="end" class="axis">${esc(t.text)}</text>`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${grid}${inner}`
    + `<text x="${L}" y="${H - 6}" class="axis">${esc(first)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end" class="axis">${esc(last)}</text>${top}</svg>`;
}
const table = (head: string[], rows: string[][]): string =>
  `<details class="numbers"><summary>Show the numbers</summary><table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>`
  + rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('') + '</tbody></table></details>';

function gallonsChart(days: MetricsDay[]): string {
  const withGal = days.filter((d) => d.gallons > 0);
  if (!withGal.length) return '<p class="soft">No collections yet. Log one from the Tank tab and it shows up here.</p>';
  const max = Math.max(1, ...days.map((d) => d.gallons));
  const bars = days.map((d, i) => {
    const h = ((H - T - B) * d.gallons) / max;
    const w = Math.max(2, ((W - L - R) / days.length) * 0.7);
    return d.gallons > 0 ? `<rect class="bar-gal" x="${bandX(i, days.length) - w / 2}" y="${H - B - h}" width="${w}" height="${h}" rx="2"/>` : '';
  }).join('');
  const best = withGal.reduce((a, b) => (b.gallons > a.gallons ? b : a));
  const label = `${volUnitCap()} collected each day. ${withGal.length} collection day${withGal.length === 1 ? '' : 's'}; most was ${volNum(best.gallons)} ${volUnit()} on ${short(best.date)}.`;
  return frame(label, bars, '', [{ y: H - B, text: '0' }, { y: T, text: String(max) }], short(days[0]!.date), short(days[days.length - 1]!.date))
    + table(['Day', volUnitCap(), 'Forecast'], withGal.map((d) => [short(d.date), volWords(d.gallons), d.score === undefined ? 'None saved' : `${d.score} of 10`]));
}

function weatherChart(days: MetricsDay[]): string {
  const wx = days.filter((d) => d.lowF !== undefined && d.highF !== undefined);
  if (!wx.length) return '<p class="soft">No weather saved yet. Open the Outlook tab with signal and each day is kept here.</p>';
  const lo = Math.min(20, ...wx.map((d) => d.lowF!)), hi = Math.max(50, ...wx.map((d) => d.highF!));
  const y = (f: number): number => T + ((H - T - B) * (hi - f)) / (hi - lo);
  const n = days.length;
  const lines = days.map((d, i) => d.lowF === undefined ? '' :
    `<line class="temp" x1="${bandX(i, n)}" x2="${bandX(i, n)}" y1="${y(d.highF!)}" y2="${y(d.lowF)}"/>`).join('');
  const freeze = `<line x1="${L}" x2="${W - R}" y1="${y(32)}" y2="${y(32)}" class="freeze"/><text x="${W - R}" y="${y(32) - 3}" text-anchor="end" class="axis">${freezeWords()}</text>`;
  const cross = wx.filter((d) => d.lowF! < 32 && d.highF! > 32).length;
  const label = `Daily low and high temperature. ${cross} of ${wx.length} saved days dropped below freezing and rose above it, the pattern sap runs on.`;
  return frame(label, lines, freeze, [{ y: y(hi), text: tempWords(hi, true) }, { y: y(lo), text: tempWords(lo, true) }], short(days[0]!.date), short(days[n - 1]!.date))
    + table(['Day', 'Low', 'High', 'Forecast'], wx.map((d) => [short(d.date), tempWords(d.lowF!, true), tempWords(d.highF!, true), `${d.score} of 10`]));
}

function tappedChart(days: MetricsDay[], planned: number): string {
  if (!days.length || !planned) return '<p class="soft">No taps yet.</p>';
  const max = Math.max(1, planned);
  const y = (v: number): number => H - B - ((H - T - B) * v) / max;
  const pts = days.map((d, i) => `${x(i, days.length)},${y(d.tapped)}`).join(' ');
  const last = days[days.length - 1]!;
  const label = `Trees tapped over time. ${last.tapped} of ${planned} planned trees are tapped as of ${short(last.date)}.`;
  return frame(label, `<polyline class="line-tapped" points="${pts}" fill="none"/>`, '', [{ y: y(0), text: '0' }, { y: y(max), text: String(max) }], short(days[0]!.date), short(last.date))
    + table(['Day', 'Trees tapped'], days.filter((d, i) => i === 0 || d.tapped !== days[i - 1]!.tapped).map((d) => [short(d.date), String(d.tapped)]));
}

export function renderMetrics(m: MetricsModel): string {
  const cards = m.cards.map((c) => `<div class="stat-card"><p class="eyebrow">${esc(c.label)}</p><p class="stat-value">${esc(c.value)}</p><p class="soft">${esc(c.sub)}</p></div>`).join('');
  const sweet = m.sweetest.length
    ? `<section class="chart-card"><h2>Sweetest trees</h2><table class="plain"><thead><tr><th>Tree</th><th>Brix</th><th>Measured</th></tr></thead><tbody>${m.sweetest.map((t) => `<tr><td>${esc(t.name)}</td><td>${t.brix}</td><td>${esc(short(t.date))}</td></tr>`).join('')}</tbody></table></section>` : '';
  const seasons = m.seasons.length > 1 || (m.seasons.length === 1 && (m.seasons[0]!.syrupMade > 0 || m.seasons[0]!.bottled > 0))
    ? `<section class="chart-card"><h2>Seasons</h2><table class="plain"><thead><tr><th>Season</th><th>Sap</th><th>Syrup</th><th>Bottled</th></tr></thead><tbody>${m.seasons.map((s) => `<tr><td>${esc(s.season)}</td><td>${volWords(s.collected)}</td><td>${volWords(s.syrupMade, 2)}</td><td>${volWords(s.bottled, 2)}</td></tr>`).join('')}</tbody></table></section>` : '';
  return `<section class="metrics"><p class="eyebrow">Numbers</p><div class="stat-row">${cards}</div>`
    + `<section class="chart-card"><h2>${volUnitCap()} collected</h2>${gallonsChart(m.days)}</section>${sweet}${seasons}`
    + `<section class="chart-card"><h2>Weather</h2>${weatherChart(m.days)}</section>`
    + `<section class="chart-card"><h2>Trees tapped</h2>${tappedChart(m.days, m.planned)}</section></section>`;
}
