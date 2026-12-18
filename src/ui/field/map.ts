// Map screen markup and the model the live map draws. Guarantee: pure string and data output, no Leaflet and no network here;
// status named in text as well as colour; names escaped. The picture itself is src/map/leafletMap.ts. Copyright (c) Brass & Ember.
import type { Area, Line, Tank, Tree, TreeStatus } from '../../domain/types';
import { bearingWords, distanceWords, nearestTo, ringAreaM2, type Here } from '../../domain/geo';
import { LAYERS, boxAround, megabytes, offlinePlan, type MapLayer } from '../../domain/tiles';
import type { OfflineRecord } from '../../map/offline';
import { facingWords } from '../../domain/heading';
import { heightUnit, heightWords, isMetric } from '../../domain/units';
import { renderToolButtons, renderToolsPanel, type LineCheck, type ToolsState } from './mapTools';

export interface MapModel {
  trees: { id: string; name: string; lat: number; lon: number; status: TreeStatus }[];
  tank?: { id: string; name: string; lat: number; lon: number };
  lines: { id: string; route: { lat: number; lon: number }[] }[];
  /** The sugarbush outline's ring when it is shown (the toggle is on), else empty. */
  outline: { lat: number; lon: number }[];
  layer: MapLayer['id'];
  here?: Here;
  /** Which way the phone faces (true-north degrees) and the arrow's running rotation; unset when unknown. */
  heading?: { deg: number; rot: number };
  /** Trees that have a photo: they get a camera badge. */
  badges: string[];
  /** The dot is not drawn (Hide me during a walk); the fix still counts for the rest of the page. */
  hideMe: boolean;
  follow: boolean;
  selected?: string;
  /** Slope shading on or off, the measure tool's points, the walked track so far, and whether the scale bar reads metric. */
  slope: boolean; measure: { lat: number; lon: number }[]; measuring: boolean; track: { lat: number; lon: number }[]; metric: boolean;
}

export interface OfflineView {
  phase: 'idle' | 'saving' | 'failed';
  done: number; total: number; failed: number;
  saved?: OfflineRecord; online: boolean;
}

export interface MapState {
  trees: Tree[]; tank?: Tank; lines: Line[]; /** The imported outline, and whether its layer is on. */ area?: Area; outlineOn?: boolean; status: Record<string, TreeStatus>;
  layer: MapLayer['id'];
  /** Where this phone is, from its GPS (works with no signal), whether it is followed, and what to tell the person about it. */
  here?: Here; heading?: { deg: number; rot: number }; /** Trees with a photo, and the selected tree's newest photo (src is missing until it has loaded). */ photoBadges?: string[]; photo?: { id: string; at: number; src?: string }; watching?: boolean; follow?: boolean; hereNote?: string;
  /** Hide me was pressed during a walk: the dot is not drawn, but the fix still counts everywhere else. */
  hideMe?: boolean;
  full?: boolean; selected?: string;
  offline?: OfflineView;
  slope?: boolean; measuring?: boolean; measure?: { lat: number; lon: number }[];
  /** Walking a hose line: points so far, and the words after saving or failing. */
  record?: { on: boolean; pts: { lat: number; lon: number }[]; error?: string; suggested: string };
  /** Measure tool answer and each line's downhill check, worked out from the terrain model. */
  measureNote?: string;
  checks?: Record<string, LineCheck>;
  /** Renaming and deleting lines: shown to owners and operators only. */
  lineEdit?: { can: boolean; renaming?: string; confirm?: string };
  /** The Add a point here panel: shown to owners and operators only. */
  add?: { open: boolean; error?: string; suggested: string; readings?: number; secs?: number; goal?: number };
}

/** Offline copy covers the trees plus this much around them, so walking the edge of the sugarbush is covered. */
export const OFFLINE_MARGIN_M = 150;

const WORDS: Record<TreeStatus, string> = { untapped: 'Not tapped yet', tapped: 'Tapped', paused: 'Paused', removed: 'Removed' };
const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const sitesOf = (s: Pick<MapState, 'trees'>): Tree[] => s.trees.filter((t) => t.kind === 'tree');

const outlineView = (s: Pick<MapState, 'area' | 'outlineOn'>): ToolsState['outline'] =>
  s.area ? { on: s.outlineOn !== false, name: s.area.name, areaM2: ringAreaM2(s.area.ring) } : undefined;

/** What the live map draws. */
export function mapModel(s: MapState): MapModel {
  return {
    trees: sitesOf(s).map((t) => ({ id: t.id, name: t.name, lat: t.lat, lon: t.lon, status: s.status[t.id] ?? 'untapped' })),
    tank: s.tank ? { id: s.tank.id, name: s.tank.name, lat: s.tank.lat, lon: s.tank.lon } : undefined,
    lines: s.lines.map((l) => ({ id: l.id, route: l.route })),
    outline: s.area && s.outlineOn !== false ? s.area.ring : [],
    layer: s.layer, here: s.here, heading: s.here ? s.heading : undefined, badges: s.photoBadges ?? [], hideMe: !!s.hideMe, follow: !!s.follow, selected: s.selected,
    slope: !!s.slope, measure: s.measure ?? [], measuring: !!s.measuring, track: s.record?.on ? s.record.pts : [], metric: isMetric(),
  };
}

/** Every Satellite and Topo tile the sugarbush needs, with the size it will take. */
export function offlineEstimate(s: Pick<MapState, 'trees' | 'tank'>): { urls: string[]; bytes: number } {
  const pts = sitesOf(s).map((t) => ({ lat: t.lat, lon: t.lon }));
  if (s.tank) pts.push({ lat: s.tank.lat, lon: s.tank.lon });
  return offlinePlan(boxAround(pts, OFFLINE_MARGIN_M), ['satellite', 'topo']);
}

const btn = (action: string, label: string, text: string, extra = '', value = ''): string =>
  `<button type="button" class="map-btn${extra}" data-action="${action}" aria-label="${label}"${value ? ` data-value="${value}"` : ''}>${text}</button>`;

const feet = heightWords;
const savedOn = (at: number): string => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Los_Angeles' });

function sheet(s: MapState): string {
  const t = s.selected ? sitesOf(s).find((x) => x.id === s.selected) : undefined;
  if (!t) return '';
  const st = s.status[t.id] ?? 'untapped';
  const near = s.here ? nearestTo(s.here, [t]) : null;
  const away = near ? `${distanceWords(near.m)} ${near.way} of you` : '';
  const dir = `https://www.google.com/maps/dir/?api=1&destination=${t.lat},${t.lon}&travelmode=walking`;
  const coords = `${t.lat.toFixed(6)}, ${t.lon.toFixed(6)}`;
  const name = t.name.trim() || 'Unnamed tree';
  const thumb = s.photo
    ? (s.photo.src
      ? `<a class="map-sheet-photo" href="#/tree/${encodeURIComponent(t.id)}" aria-label="Open ${esc(name)} to see its photos"><img src="${esc(s.photo.src)}" alt="Latest photo of ${esc(name)}, taken ${esc(new Date(s.photo.at).toISOString().slice(0, 10))}"></a>`
      : '<p class="soft map-sheet-photo-wait">Loading photo…</p>')
    : '';
  return `<div class="map-sheet" role="region" aria-label="Selected tree">`
    + `<div class="map-sheet-head"><div><strong>${esc(t.name.trim() || 'Unnamed tree')}</strong>`
    + `<span class="map-sheet-state tree-status tree-status-${st}">${WORDS[st]}</span></div>`
    + `<button type="button" class="map-x" data-action="map-select" aria-label="Close">×</button></div>`
    + `<p class="map-sheet-meta">${[esc(t.species), t.eleM !== undefined ? `${feet(t.eleM)} up` : '', away].filter(Boolean).join(' · ')}</p>`
    + thumb
    + `<div class="map-sheet-actions"><a class="btn" href="#/tree/${encodeURIComponent(t.id)}">Open tree</a>`
    + `<a class="btn btn-quiet" href="#/compass/${encodeURIComponent(t.id)}">Compass</a>`
    + `<a class="btn btn-quiet" href="${dir}" target="_blank" rel="noopener">Directions</a>`
    + `<button type="button" class="btn btn-quiet" data-copy="${coords}">Copy spot</button></div></div>`;
}

function offlinePanel(s: MapState): string {
  const o = s.offline;
  if (!o) return '';
  const est = offlineEstimate(s);
  const bar = o.phase === 'saving'
    ? `<div class="offline-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${o.total}" aria-valuenow="${o.done}"><span style="width:${Math.round((o.done / Math.max(1, o.total)) * 100)}%"></span></div>`
      + `<p>Saving ${o.done.toLocaleString('en-US')} of ${o.total.toLocaleString('en-US')} pictures…</p><button type="button" class="btn btn-quiet" data-action="offline-cancel">Stop</button>`
    : '';
  const state = o.phase === 'saving' ? bar
    : o.saved ? `<p>Saved ${savedOn(o.saved.at)}: ${o.saved.tiles.toLocaleString('en-US')} pictures, about ${megabytes(o.saved.bytes)}. Works with no signal.</p>`
      + `<div class="offline-actions">${o.online ? '<button type="button" class="btn" data-action="offline-save">Update</button>' : ''}<button type="button" class="btn btn-quiet" data-action="offline-remove">Remove</button></div>`
    : `<p>Satellite and Topo for every tree and 150 m around, about ${megabytes(est.bytes)} (${est.urls.length.toLocaleString('en-US')} pictures). Street needs signal.</p>`
      + (o.online ? '<button type="button" class="btn" data-action="offline-save">Save map for offline</button>' : '<p class="note">Get signal to save the map.</p>');
  const fail = o.phase === 'failed' ? '<p class="alert-inline" role="status">Some pictures did not save. Try again with better signal.</p>' : '';
  return `<details class="map-offline dash-fold"${o.phase === 'saving' ? ' open' : ''}><summary>Offline map${o.saved ? ' · saved' : ''}</summary>${state}${fail}</details>`;
}

const PLAN_OPTIONS: [string, string][] = [['yes', 'Yes, tap it'], ['maybe', 'Maybe'], ['no', 'No']];

/** Add a point where you stand: the same facts as a point from Gaia. The spot comes from the GPS, never typed. */
export function renderAddPoint(s: MapState): string {
  if (!s.add) return '';
  if (!s.add.open) return '<p class="map-add"><button type="button" class="btn" data-action="add-point-open">Add a point here</button></p>';
  const ready = !!s.here && (s.add.readings ?? 0) > 0;
  const fix = ready
    ? `${s.add.readings} reading${s.add.readings === 1 ? '' : 's'}, good to about ${distanceWords(s.here!.accuracyM)}${s.here!.altM !== undefined ? `, about ${feet(s.here!.altM)} up. GPS height can be off by tens of metres on some phones, so it is best for comparing points taken with the same phone` : ', no height from this phone'}.`
    : 'Finding where you are…';
  const goal = s.add.goal ?? 20, secs = Math.min(goal, s.add.secs ?? 0), done = ready && secs >= goal;
  // The bar is for the eye; the words say the same, and only the finish is announced so a screen reader is not read to every second.
  const capture = !ready ? '<div class="capture" data-patch="capture"></div>'
    : `<div class="capture" data-patch="capture"><progress max="${goal}" value="${secs}" aria-hidden="true"></progress>`
      + (done ? '<p class="soft" role="status">Steady. Ready to save.</p>' : `<p class="soft">Capturing: ${secs} of ${goal} seconds. Stand still. You can save sooner, but the spot and height are steadier with the full time.</p>`) + '</div>';
  const err = s.add.error ? `<p class="flag" id="add-why" role="alert">${esc(s.add.error)}</p>` : '';
  return `<form class="map-add-form" data-form="add-point" novalidate aria-labelledby="add-h" data-ask="add-point-open|">`
    + `<h2 id="add-h" tabindex="-1">Add a point here</h2><p class="soft" data-patch="fix">${fix}</p>${capture}<div data-patch="err">${err}</div>`
    + `<label><span class="lbl">Name</span><input type="text" name="name" maxlength="60" autocomplete="off" placeholder="${esc(s.add.suggested)}"></label>`
    + `<label><span class="lbl">Species</span><input type="text" name="species" maxlength="60" autocomplete="off" placeholder="Big leaf maple"></label>`
    + `<label><span class="lbl">Tap it?</span><select name="tapPlan">${PLAN_OPTIONS.map(([v, l]) => `<option value="${v}"${v === 'maybe' ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`
    + `<label><span class="lbl">Trunk width, inches</span><input type="text" name="dbh" inputmode="decimal" autocomplete="off"></label>`
    + `<label><span class="lbl">Elevation, ${heightUnit()} (blank uses the GPS height)</span><input type="text" name="eleFt" inputmode="decimal" autocomplete="off"></label>`
    + `<label><span class="lbl">Notes</span><textarea name="notes" rows="2" maxlength="500"></textarea></label>`
    + `<div class="people-actions"><button type="submit" class="btn" data-patch="save"${ready ? '' : ' disabled'}>${ready && !(s.add.secs !== undefined && s.add.secs >= (s.add.goal ?? 20)) ? 'Save now' : 'Save this point'}</button>`
    + `<button type="button" class="btn btn-quiet" data-action="add-point-cancel">Cancel</button></div></form>`;
}

export function renderMap(s: MapState): string {
  const sites = sitesOf(s);
  // Walking a line needs only the GPS, so its button and recorder stay even with no trees to draw (slope and measure need the map).
  if (!sites.length) return `<p class="note">No trees on the map yet. Import your Gaia file to add them.</p>${s.record ? renderToolButtons({ lines: s.lines, record: s.record }, false) : ''}${renderToolsPanel({ lines: s.lines, record: s.record, checks: s.checks, online: s.offline?.online, edit: s.lineEdit })}${renderAddPoint(s)}`;
  const near = s.here ? nearestTo(s.here, sites) : null;
  const facing = s.here && s.heading && !s.hideMe ? ` ${facingWords(s.heading.deg)}.` : '';
  const line = s.hereNote ? esc(s.hereNote)
    : near ? `Nearest: ${esc(near.tree.name.trim() || 'Unnamed tree')}, ${distanceWords(near.m)} ${near.way}. GPS is good to about ${distanceWords(s.here!.accuracyM)}.${facing}`
    : s.watching ? 'Finding where you are…' : '';
  const switcher = `<div class="map-layers" role="group" aria-label="Map type">${LAYERS.map((l) =>
    `<button type="button" class="map-layer${l.id === s.layer ? ' is-on' : ''}" data-action="map-layer" data-value="${l.id}" aria-pressed="${l.id === s.layer}">${l.label}</button>`).join('')}</div>`;
  const tools = btn('map-in', 'Zoom in', '+') + btn('map-out', 'Zoom out', '−') + btn('map-fit', 'Fit: show every tree', 'Fit')
    + btn('here-toggle', s.follow ? 'Hide me: stop showing where I am' : 'Find me: show where I am', s.follow ? 'Hide me' : 'Find me', s.watching ? ' is-on' : '')
    + btn('map-next', 'Go to the next tree to tap', 'Next')
    + btn('map-full', s.full ? 'Close full screen' : 'Full screen', s.full ? 'Close' : 'Full');
  return `<div class="map-wrap${s.full ? ' is-full' : ''}" data-map>`
    + '<button type="button" class="skip-map" data-skip="map-end">Skip past the trees on the map</button>'
    + `<div class="map-slot" data-map-slot role="application" aria-label="Map of ${sites.length} trees. Drag to move, pinch or use the plus and minus to zoom."></div>`
    + switcher + renderToolButtons({ lines: s.lines, slope: s.slope, measuring: s.measuring, record: s.record, outline: outlineView(s) })
    + `<div class="map-tools" role="group" aria-label="Map controls">${tools}</div>`
    + `<p class="map-here" role="status" id="map-end" tabindex="-1">${line}</p>`
    + sheet(s)
    + `</div>${renderToolsPanel({ lines: s.lines, outline: outlineView(s), slope: s.slope, measuring: s.measuring, measure: s.measure, measureNote: s.measureNote, record: s.record, checks: s.checks, online: s.offline?.online, edit: s.lineEdit, canUseHere: !!s.here })}${renderAddPoint(s)}${offlinePanel(s)}`;
}
