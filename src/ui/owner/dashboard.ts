// Owner dashboard markup. Guarantee: pure string output, everything escaped, every number and status
// written in words (never bar length or color alone), no scripts. Copyright (c) Brass & Ember.
import type { TreeStatus } from '../../domain/types';
import { lead } from '../icons';
import { pacificDate, type DashboardModel } from './dashboardModel';
import { volUnitCap, volWords } from '../../domain/units';

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const STATUS_WORDS: Record<TreeStatus, string> = {
  untapped: 'Not tapped yet', tapped: 'Tapped', paused: 'Paused', removed: 'Removed',
};

export function renderDashboard(m: DashboardModel): string {
  const cards = m.statCards.map((c) =>
    `<div class="stat-card"><p class="eyebrow">${esc(c.label)}</p><p class="stat-value">${esc(c.value)}</p>` +
    `<p class="soft">${esc(c.sub)}</p></div>`).join('');

  const max = Math.max(1, ...m.bars.map((b) => b.gallons));
  const bars = m.bars.length === 0 ? '<p>No gallons yet.</p>' :
    `<ul class="bars">${m.bars.map((b) =>
      `<li><span class="bar-label">${esc(b.label)}</span>` +
      `<span class="bar" style="width:${Math.round((b.gallons / max) * 100)}%"></span>` +
      `<span class="bar-value">${volWords(b.gallons)}</span></li>`).join('')}</ul>`;

  const rows = m.rows.map((r) =>
    `<tr><th scope="row">${lead('tree', 16)}${esc(r.tree.name)}</th><td>${esc(STATUS_WORDS[r.status])}</td>` +
    `<td>${r.lastAt ? esc(pacificDate(r.lastAt)) : 'No visits yet'}</td></tr>`).join('');
  const table = m.rows.length === 0 ? '<p>No trees yet.</p>' :
    `<table><caption class="visually-hidden">Every tree and its last visit</caption><thead><tr><th scope="col">Tree</th><th scope="col">Status</th><th scope="col">Last visit</th></tr></thead><tbody>${rows}</tbody></table>`;

  const flags = m.flags.length === 0 ? '<p>No open problems.</p>' :
    `<ul class="flags">${m.flags.map((f) =>
      `<li><span class="eyebrow">${esc(pacificDate(f.at))}</span> ${esc(f.note ?? 'Problem logged, no note')}</li>`).join('')}</ul>`;

  const cal = m.calibration.length === 0 ? '<p>No forecast checks yet.</p>' :
    `<table><caption class="visually-hidden">Forecast checks by day</caption><thead><tr><th scope="col">Day</th><th scope="col">Gallons</th><th scope="col">Forecast</th><th scope="col">Result</th></tr></thead><tbody>` +
    m.calibration.map((c) =>
      `<tr><th scope="row">${esc(c.date)}</th><td>${volWords(c.gallons)}</td>` +
      `<td>${c.score === undefined ? 'No forecast saved' : `${c.score} of 10`}</td>` +
      `<td>${c.match === 'spot' ? 'Spot on' : c.match === 'off' ? 'Not so much' : 'Not rated'}</td></tr>`).join('') +
    `</tbody></table>`;

  return `<div class="dashboard"><div class="stat-row">${cards}</div>` +
    `<section><h2>${lead('gallons', 22)}${volUnitCap()} by line</h2>${bars}</section>` +
    `<details class="dash-fold"><summary><h2>${lead('sun', 22)}Did the forecast match?</h2></summary>${cal}</details>` +
    `<details class="dash-fold"${m.flags.length ? ' open' : ''}><summary><h2>${lead('flag', 22)}Open problems (${m.flags.length})</h2></summary>${flags}</details>` +
    `<details class="dash-fold"><summary><h2>${lead('tree', 22)}Trees (${m.rows.length})</h2></summary>${table}</details></div>`;

}
