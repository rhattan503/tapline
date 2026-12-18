// The map's extra tools: slope shading, measuring, walking a hose line and the downhill check for each line.
// Guarantee: pure string output; every number is in the unit the person chose; colour is never the only signal (each band is named).
// Copyright (c) Brass & Ember.
import type { ProfileStats } from '../../domain/terrain';
import { SLOPE_BANDS, pathLength } from '../../domain/terrain';
import { areaWords, heightWords, lengthWords } from '../../domain/units';

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export type LineCheck =
  | { state: 'loading' }
  | { state: 'error'; why: string }
  | { state: 'done'; stats: ProfileStats; profile: { d: number; ele: number }[] };

export interface ToolsState {
  lines: { id: string; name: string; route: { lat: number; lon: number }[] }[];
  slope?: boolean; measuring?: boolean; measure?: { lat: number; lon: number }[]; measureNote?: string;
  record?: { on: boolean; pts: { lat: number; lon: number }[]; error?: string; suggested: string };
  checks?: Record<string, LineCheck>;
  online?: boolean;
  /** Who may change a line, and which line is being renamed or waiting on a yes to be deleted. */
  edit?: { can: boolean; renaming?: string; confirm?: string };
  /** The sugarbush outline layer: its switch, its name and its ground area in square metres. */
  outline?: { on: boolean; name: string; areaM2: number };
  /** A GPS fix exists, so "Use where I am" can place a measure point without touching the map. */
  canUseHere?: boolean;
}

const pressed = (action: string, label: string, on: boolean, aria = ''): string =>
  `<button type="button" class="map-layer${on ? ' is-on' : ''}" data-action="${action}" aria-pressed="${on}"${aria ? ` aria-label="${esc(aria)}"` : ''}>${label}</button>`;

/** The small button row under the Street / Topo / Satellite switch. */
export function renderToolButtons(s: ToolsState, mapShown = true): string {
  return `<div class="map-extras" role="group" aria-label="Map tools">${mapShown ? (s.outline ? pressed('map-outline', 'Outline', s.outline.on, 'Sugarbush outline') : '') + pressed('map-slope', 'Slope', !!s.slope) + pressed('map-measure', 'Measure', !!s.measuring) : ''}`
    + (s.record ? pressed('record-toggle', 'Walk a line', s.record.on) : '') + '</div>';
}

function chart(profile: { d: number; ele: number }[]): string {
  const W = 320, H = 120, L = 6, R = 6, T = 8, B = 16;
  const maxD = Math.max(1, profile[profile.length - 1]!.d);
  const lo = Math.min(...profile.map((p) => p.ele)), hi = Math.max(...profile.map((p) => p.ele)), span = Math.max(4, hi - lo);
  const x = (d: number): number => L + ((W - L - R) * d) / maxD, y = (e: number): number => T + ((H - T - B) * (hi - e)) / span;
  const pts = profile.map((p) => `${x(p.d).toFixed(1)},${y(p.ele).toFixed(1)}`).join(' ');
  return `<svg class="line-chart" viewBox="0 0 ${W} ${H}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2"/>`
    + `<text x="${L}" y="${H - 3}" class="axis">far end</text><text x="${W - R}" y="${H - 3}" text-anchor="end" class="axis">sap end · ${esc(lengthWords(maxD))}</text></svg>`;
}

/** Plain words for what the profile means for sap. */
export function verdictWords(st: ProfileStats): string {
  if (st.verdict === 'downhill') return `Downhill the whole way: the sap end is ${heightWords(st.dropM)} lower than the far end over ${lengthWords(st.lengthM)}. Gravity will carry it.`;
  if (st.verdict === 'flat') return `Nearly level over ${lengthWords(st.lengthM)} (a difference of ${heightWords(Math.abs(st.dropM))}, within the model's noise). Sap may not drain by gravity.`;
  const w = st.worst;
  return `Climbs about ${heightWords(st.climbM)} in total on the way to the sap end${w ? `, the biggest rise ${heightWords(w.gainM)} about ${lengthWords(w.fromM)} from the far end` : ''}. Gravity sap stops at a rise like that; vacuum can lift it.`;
}

function lineRow(l: ToolsState['lines'][number], c: LineCheck | undefined, online: boolean, edit?: ToolsState['edit']): string {
  const len = lengthWords(pathLength(l.route));
  const head = `<strong>${esc(l.name.trim() || 'Unnamed line')}</strong> <span class="soft">${len}</span>`;
  const btn = `<button type="button" class="btn btn-quiet" data-action="line-check" data-value="${esc(l.id)}"${online ? '' : ' disabled'}>${c ? 'Check again' : 'Check the downhill'}</button>`;
  let body = '';
  if (c?.state === 'loading') body = '<p class="soft" role="status">Reading the ground heights…</p>';
  else if (c?.state === 'error') body = `<p class="flag" role="alert">${esc(c.why)}</p>`;
  else if (c?.state === 'done') {
    body = `<p role="status">${esc(verdictWords(c.stats))}</p>${chart(c.profile)}`
      + `<p class="soft">Steepest stretch ${c.stats.steepestPct.toFixed(0)}%. Heights come from a free ground model good to about ${lengthWords(4)}, so a rise smaller than about ${heightWords(1.5)} may be noise. Walk it to be sure.</p>`;
  }
  const id = esc(l.id);
  const exp = `<button type="button" class="btn btn-quiet" data-action="line-export" data-value="${id}"${l.route.length < 2 ? ' disabled' : ''}>Save as GPX</button>`;
  let tools = '';
  if (edit?.can && edit.renaming === l.id) {
    return `<li class="line-row"><form data-form="line-rename" novalidate><input type="hidden" name="id" value="${id}">`
      + `<label><span class="lbl">Line name</span><input type="text" name="name" maxlength="60" autocomplete="off" value="${esc(l.name)}"></label>`
      + '<div class="people-actions"><button type="submit" class="btn">Save name</button><button type="button" class="btn btn-quiet" data-action="line-rename-cancel">Cancel</button></div></form></li>';
  }
  if (edit?.can && edit.confirm === l.id) {
    return `<li class="line-row">${head}<p role="alert">Delete ${esc(l.name.trim() || 'this line')}? The walked route is removed for everyone. Trees and past logs stay.</p>`
      + `<div class="people-actions"><button type="button" class="btn" data-action="line-delete-yes" data-value="${id}">Yes, delete it</button><button type="button" class="btn btn-quiet" data-action="line-delete-cancel">Keep it</button></div></li>`;
  }
  if (edit?.can) tools = `<button type="button" class="btn btn-quiet" data-action="line-rename" data-value="${id}">Rename</button><button type="button" class="btn btn-quiet" data-action="line-delete" data-value="${id}">Delete</button>`;
  return `<li class="line-row">${head}<div class="people-actions">${btn}${exp}${tools}</div>${body}</li>`;
}

/** Everything under the map: measure answer, slope key, the walk-a-line recorder and the hose lines. */
export function renderToolsPanel(s: ToolsState): string {
  const parts: string[] = [];
  if (s.measuring) {
    parts.push(`<div class="map-tool-card"><p class="eyebrow">Measure</p><p role="status">${esc(s.measureNote ?? 'Tap two places on the map.')}</p>`
      + `<div class="people-actions">${s.canUseHere ? '<button type="button" class="btn btn-quiet" data-action="measure-here">Use where I am</button>' : ''}${(s.measure?.length ?? 0) ? '<button type="button" class="btn btn-quiet" data-action="measure-clear">Start over</button>' : ''}</div></div>`);
  }
  if (s.outline?.on) {
    parts.push(`<div class="map-tool-card"><p class="eyebrow">${esc(s.outline.name.trim() || 'Sugarbush outline')}</p><p role="status">Inside the outline: about ${esc(areaWords(s.outline.areaM2))}.</p></div>`);
  }
  if (s.slope) {
    parts.push('<div class="map-tool-card"><p class="eyebrow">Slope shading</p><ul class="slope-key">'
      + SLOPE_BANDS.map((b) => `<li><span class="swatch" style="background:rgb(${b.rgb.join(',')})"></span>${esc(b.label)}</li>`).join('')
      + '</ul><p class="soft">Needs signal. A line wants a gentle slope all the way down.</p></div>');
  }
  const rec = s.record;
  if (rec?.on) {
    const len = lengthWords(pathLength(rec.pts));
    parts.push(`<form class="map-tool-card" data-form="record-line" novalidate><p class="eyebrow">Walking a hose line</p>`
      + `<p>${rec.pts.length} point${rec.pts.length === 1 ? '' : 's'} so far, ${rec.pts.length > 1 ? len : 'just started'}. Walk the hose from the far end to the tank. Points are kept about every ${lengthWords(5)}, and only when the GPS is steady.</p>`
      + (rec.error ? `<p class="flag" role="alert">${esc(rec.error)}</p>` : '')
      + `<label><span class="lbl">Name</span><input type="text" name="name" maxlength="60" autocomplete="off" placeholder="${esc(rec.suggested)}"></label>`
      + '<div class="people-actions"><button type="submit" class="btn">Save this line</button><button type="button" class="btn btn-quiet" data-action="record-cancel">Cancel</button></div></form>');
  }
  if (s.lines.length) {
    parts.push(`<details class="map-offline map-lines dash-fold"><summary>Hose lines (${s.lines.length})</summary>`
      + (s.online ? '' : '<p class="note">Get signal to check a line. The ground heights come from the internet.</p>')
      + `<ul class="line-list">${s.lines.map((l) => lineRow(l, s.checks?.[l.id], !!s.online, s.edit)).join('')}</ul></details>`);
  }
  return parts.join('');
}
