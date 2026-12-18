// Season report generator. Guarantee: pure; returns one self-contained HTML page with
// inline CSS only (no scripts, no external requests); every stored string is escaped.
// Look follows Ship (theme.css tokens). Copyright (c) Brass & Ember.
import type { DayForecast } from '../domain/outlook';
import { seasonTotals } from '../domain/status';
import type { Line, Tank, TankEvent, Tree, TreeEvent } from '../domain/types';
import { dashboardModel, pacificDate } from '../ui/owner/dashboardModel';

const esc = (s: unknown): string =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const CSS = `:root{--page:#f6efe4;--card:#fcf8f1;--line:#e6dccd;--ink:#2a211e;--muted:#5c524d;--soft:#6b5f57;--red:#a8341f;--dark:#2b2321;--orange:#e27a43}
*{box-sizing:border-box}body{margin:0;background:var(--page);color:var(--ink);font:16px/1.5 system-ui,-apple-system,'Segoe UI',sans-serif}
main{max-width:960px;margin:0 auto;padding:24px 16px 48px}
.eyebrow{font:11px ui-monospace,Menlo,Consolas,monospace;letter-spacing:.12em;text-transform:uppercase;color:var(--soft)}
h1{margin:4px 0 16px;font-size:28px}h2{margin:32px 0 8px;font-size:18px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:14px 16px}
.card b{display:block;font-size:26px}.card span{color:var(--muted);font-size:14px}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:16px;overflow:hidden}
th,td{text-align:left;padding:8px 12px;border-bottom:1px solid var(--line);font-size:15px;vertical-align:top}
th{color:var(--soft);font-weight:600}.bar{height:10px;background:var(--orange);border-radius:5px}
.band{margin-top:40px;background:var(--dark);color:#f6efe4;border-radius:16px;padding:16px;font-size:14px}`;

type Sites = { trees: Tree[]; lines: Line[]; tanks: Tank[] };
type Events = { treeEvents: TreeEvent[]; tankEvents: TankEvent[] };

export function renderSeasonReport(sites: Sites, events: Events, season: string, weather: DayForecast[] = []): string {
  const m = dashboardModel(sites, events, season, weather);
  const maxBar = Math.max(1, ...m.bars.map((b) => b.gallons));
  const nameOf = (e: TreeEvent | TankEvent): string =>
    'treeId' in e
      ? sites.trees.find((t) => t.id === e.treeId)?.name ?? 'A tree'
      : sites.tanks.find((k) => k.id === e.tankId)?.name ?? 'A tank';

  const cards = m.statCards
    .map((c) => `<div class="card"><span>${esc(c.label)}</span><b>${esc(c.value)}</b><span>${esc(c.sub)}</span></div>`).join('');
  const bars = m.bars.length
    ? `<table><tr><th>Where</th><th>Gallons</th><th></th></tr>${m.bars.map((b) =>
        `<tr><td>${esc(b.label)}</td><td>${esc(b.gallons)}</td><td style="width:40%"><div class="bar" style="width:${Math.round((100 * b.gallons) / maxBar)}%"></div></td></tr>`).join('')}</table>`
    : '<p>No gallons collected yet this season.</p>';
  const rows = `<table><tr><th>Tree</th><th>Tap plan</th><th>Status</th><th>Last visit</th><th>Notes</th></tr>${m.rows.map((r) =>
    `<tr><td>${esc(r.tree.name)}</td><td>${esc(r.tree.tapPlan)}</td><td>${esc(r.status)}</td><td>${r.lastAt === undefined ? '' : esc(pacificDate(r.lastAt))}</td><td>${esc(r.tree.notes)}</td></tr>`).join('')}</table>`;
  const problems = m.flags.length
    ? `<table><tr><th>Date</th><th>Where</th><th>Note</th></tr>${m.flags.map((f) =>
        `<tr><td>${esc(pacificDate(f.at))}</td><td>${esc(nameOf(f))}</td><td>${esc(f.note ?? '')}</td></tr>`).join('')}</table>`
    : '<p>No problems logged.</p>';

  const seasons = [...new Set([...events.treeEvents.map((e) => e.season), ...events.tankEvents.map((e) => e.season)])].sort();
  const comparison = seasons.length > 1
    ? `<h2>Season comparison</h2><table><tr><th>Season</th><th>Planned trees tapped</th><th>Gallons collected</th></tr>${seasons.map((s) => {
        const t = seasonTotals(sites.trees, events.treeEvents, events.tankEvents, s);
        return `<tr><td>${esc(s)}</td><td>${t.plannedTapped} of ${t.plannedTotal}</td><td>${esc(Math.round(t.gallonsTotal * 10) / 10)}</td></tr>`;
      }).join('')}</table>`
    : '';

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Tapline season report ${esc(season)}</title><style>${CSS}</style></head><body><main>
<div class="eyebrow">TAPLINE · ${esc(season)}</div><h1>Season report ${esc(season)}</h1>
<div class="cards">${cards}</div>
<h2>Gallons by tank and line</h2>${bars}
<h2>Trees</h2>${rows}
<h2>Problems</h2>${problems}
${comparison}
<div class="band">Private to the owners. Not shared with the tapping operator or OSU.</div>
</main></body></html>`;
}
