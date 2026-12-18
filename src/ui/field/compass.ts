// Compass screen. Guarantee: pure string output plus one small painter that moves only the dial and the numbers, so the
// heading can update many times a second without rebuilding the page. Works with no signal: the heading and GPS are the
// phone's own. With a point chosen it shows the way and the distance to it. Copyright (c) Brass & Ember.
import { bearingDeg, declination, dirWord, normDeg, turnTo, turnWords, wholeDeg } from '../../domain/compass';
import { distanceM, distanceWords } from '../../domain/geo';

export interface CompassPoint { id: string; name: string; lat: number; lon: number; kind: 'tree' | 'tank' }
export interface CompassView {
  on: boolean;
  /** Magnetic heading in degrees, as the phone reports it. */
  heading?: number;
  /** Within about this many degrees (iPhone only). */
  accuracy?: number;
  err?: 'denied' | 'none' | 'unsupported';
  trueNorth: boolean;
  here?: { lat: number; lon: number; accuracyM: number };
  hereNote?: string;
  points: CompassPoint[];
  targetId?: string;
  now: number;
}

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const declAt = (v: CompassView): number | null => {
  const p = v.here ?? v.points[0];
  return p ? declination(p.lat, p.lon, 0, v.now) : null;
};
const declWords = (d: number | null): string => d === null ? 'not known' : `${Math.abs(d).toFixed(1)}° ${d >= 0 ? 'east' : 'west'}`;

export interface Frame {
  shown?: number; deg: string; dir: string; ring: string;
  /** Where the chosen point sits on the ring, in the ring's own north. */
  markerAt?: number;
  away: string; turn: string;
}

/** Everything that changes as the phone turns, computed once so the page and the painter agree. */
export function compassFrame(v: CompassView): Frame {
  const decl = declAt(v) ?? 0;
  const shown = v.heading === undefined ? undefined : normDeg(v.trueNorth ? v.heading + decl : v.heading);
  const target = v.points.find((p) => p.id === v.targetId);
  const trueBearing = target && v.here ? bearingDeg(v.here, target) : undefined;
  const bearing = trueBearing === undefined ? undefined : normDeg(v.trueNorth ? trueBearing : trueBearing - decl);
  const frame: Frame = {
    shown,
    deg: shown === undefined ? '—' : `${wholeDeg(shown)}°`,
    dir: shown === undefined ? '' : dirWord(shown),
    ring: shown === undefined ? '' : `rotate(${(-shown).toFixed(1)} 120 120)`,
    markerAt: bearing,
    away: target && v.here ? distanceWords(distanceM(v.here, target)) : '',
    turn: '',
  };
  if (bearing !== undefined) {
    frame.turn = shown === undefined
      ? `Head ${wholeDeg(bearing)}° ${dirWord(bearing)}`
      : turnWords(turnTo(shown, bearing));
  }
  return frame;
}

function dial(f: Frame): string {
  const ticks: string[] = [], labels: string[] = [];
  for (let a = 0; a < 360; a += 5) {
    const big = a % 30 === 0, r2 = big ? 98 : 104, s = Math.sin((a * Math.PI) / 180), c = Math.cos((a * Math.PI) / 180);
    ticks.push(`<line x1="${(120 + 112 * s).toFixed(1)}" y1="${(120 - 112 * c).toFixed(1)}" x2="${(120 + r2 * s).toFixed(1)}" y2="${(120 - r2 * c).toFixed(1)}" class="${big ? 'cp-tick-big' : 'cp-tick'}"/>`);
  }
  for (let a = 0; a < 360; a += 30) {
    const k = ({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' } as Record<number, string>)[a];
    labels.push(`<text x="120" y="${k ? 38 : 36}" transform="rotate(${a} 120 120)" text-anchor="middle" class="${a === 0 ? 'cp-k cp-nn' : k ? 'cp-k' : 'cp-n'}">${k ?? a}</text>`);
  }
  const marker = `<g id="cpTarget"${f.markerAt === undefined ? ' hidden' : ` transform="rotate(${f.markerAt.toFixed(1)} 120 120)"`}><path d="M120 54 109 74h22z" class="cp-target"/></g>`;
  return `<svg viewBox="0 0 240 240" aria-hidden="true" class="cp-svg"><circle cx="120" cy="120" r="119" class="cp-bg"/><circle cx="120" cy="120" r="74" class="cp-inner"/>`
    + `<g id="cpRing"${f.ring ? ` transform="${f.ring}"` : ''}>${ticks.join('')}${labels.join('')}${marker}</g><path d="M120 3 113 17h14z" class="cp-mark"/></svg>`;
}

function note(v: CompassView, got: boolean): string {
  if (!v.on) return 'Tap Start. Your phone may ask to allow motion and orientation, and your location.';
  if (v.err === 'denied') return 'Motion and orientation was not allowed, so there is no heading. Close Tapline, open it again, tap Start and choose Allow. The distance and bearing still work.';
  if (v.err === 'none' || v.err === 'unsupported') return 'This device did not send a compass reading. Phones and tablets with a compass show one here; computers do not. The distance and bearing still work.';
  if (!got) return 'Waiting for the compass…';
  return `${v.trueNorth ? 'True north' : 'Magnetic north'}${v.accuracy !== undefined ? `, within about ${v.accuracy}°` : ''}. Hold the phone flat, away from metal and engines.`;
}

function choose(v: CompassView): string {
  const sorted = [...v.points].sort((a, b) => v.here ? distanceM(v.here, a) - distanceM(v.here, b) : a.name.localeCompare(b.name, 'en', { numeric: true }));
  const items = sorted.map((p) => {
    const far = v.here ? ` <span class="soft">${distanceWords(distanceM(v.here, p))}</span>` : '';
    const on = p.id === v.targetId;
    const label = p.name.trim() || (p.kind === 'tank' ? 'Tank' : 'Unnamed tree');
    return `<li data-search="${esc(label.toLowerCase())}"><a class="cp-pick${on ? ' cp-pick-on' : ''}" href="#/compass/${encodeURIComponent(p.id)}"${on ? ' aria-current="true"' : ''}>${esc(p.name.trim() || (p.kind === 'tank' ? 'Tank' : 'Unnamed tree'))}${far}</a></li>`;
  }).join('');
  return `<details class="cp-choose"${v.targetId ? '' : ' open'}><summary>${v.targetId ? 'Choose another point' : 'Choose a point to walk to'}</summary><label class="visually-hidden" for="cp-search">Search points</label><input id="cp-search" class="tree-search" type="search" data-filter placeholder="Search points" autocomplete="off"><ul class="cp-list">${items}</ul><p class="note" data-none hidden>No point matches that.</p></details>`;
}

export function renderCompass(v: CompassView): string {
  const f = compassFrame(v);
  const target = v.points.find((p) => p.id === v.targetId);
  const go = target
    ? `<section class="cp-go" aria-label="Walking to ${esc(target.name || 'the point')}"><h2>${esc(target.name.trim() || 'Chosen point')}</h2>`
      + (v.here
        ? `<p class="cp-away"><strong id="cpAway">${esc(f.away)}</strong> away · <span id="cpTurn">${esc(f.turn)}</span></p>`
        : `<p class="note">${v.on ? 'Finding where you are…' : 'Tap Start to see how far it is.'}</p>`)
      + `<div class="cp-actions"><a class="btn btn-quiet" href="https://www.google.com/maps/dir/?api=1&destination=${target.lat},${target.lon}&travelmode=walking" target="_blank" rel="noopener">Directions</a>`
      + (target.kind === 'tree' ? `<a class="btn btn-quiet" href="#/tree/${encodeURIComponent(target.id)}">Open tree</a>` : '')
      + `<a class="btn btn-quiet" href="#/compass">Clear</a></div></section>`
    : '';
  const here = v.here
    ? `<dl class="cp-dl"><div><dt>Latitude</dt><dd>${v.here.lat.toFixed(6)}</dd></div><div><dt>Longitude</dt><dd>${v.here.lon.toFixed(6)}</dd></div>`
      + `<div><dt>Accuracy</dt><dd>${distanceWords(v.here.accuracyM)}</dd></div><div><dt>Datum</dt><dd>WGS 84</dd></div></dl>`
    : `<p class="note">${v.hereNote || (v.on ? 'Finding where you are…' : 'Tap Start to see where you are.')}</p>`;
  const decl = declAt(v);
  return `<section class="cp" aria-label="Compass"><div class="cp-head"><h1 class="owner-title">Compass</h1>`
    + `${v.on ? '<button type="button" class="btn" data-action="compass-stop">Stop</button>' : '<button type="button" class="btn btn-primary cp-start" data-action="compass-start">Start</button>'}</div>`
    + `<div class="cp-face" role="img" aria-label="Compass dial">${dial(f)}<div class="cp-mid"><span id="cpDeg" class="cp-deg">${esc(f.deg)}</span><span id="cpDir" class="cp-dir">${esc(f.dir)}</span></div></div>`
    + `<p id="cpNote" class="note" role="status">${esc(note(v, v.heading !== undefined))}</p>`
    + go + choose(v)
    + `<div class="cp-north"><span>North:</span><button type="button" class="btn ${v.trueNorth ? '' : 'btn-quiet'}" data-action="compass-north" data-value="true" aria-pressed="${v.trueNorth}">True</button>`
    + `<button type="button" class="btn ${v.trueNorth ? 'btn-quiet' : ''}" data-action="compass-north" data-value="mag" aria-pressed="${!v.trueNorth}">Magnetic</button></div>`
    + `<p class="soft cp-decl">Declination ${declWords(decl)}${v.here ? ' where you are' : ' at the sugarbush'} (NOAA World Magnetic Model 2025): magnetic north is ${decl === null ? '' : Math.abs(decl).toFixed(1) + '° '}${decl !== null && decl >= 0 ? 'east' : 'west'} of true north.</p>`
    + here + `<p class="soft">Nothing here is saved. Location stops when you leave this page.</p></section>`;
}

/** Moves the dial and numbers in place, and says whether the page needs a full redraw instead. */
export function paintCompass(root: ParentNode, v: CompassView): boolean {
  const ring = root.querySelector('#cpRing');
  if (!ring) return false;
  const f = compassFrame(v);
  if (f.ring) ring.setAttribute('transform', f.ring);
  const set = (id: string, t: string): void => { const el = root.querySelector(id); if (el && el.textContent !== t) el.textContent = t; };
  set('#cpDeg', f.deg); set('#cpDir', f.dir); set('#cpAway', f.away); set('#cpTurn', f.turn);
  const n = note(v, v.heading !== undefined); set('#cpNote', n);
  const m = root.querySelector('#cpTarget');
  if (m) { if (f.markerAt === undefined) m.setAttribute('hidden', ''); else { m.removeAttribute('hidden'); m.setAttribute('transform', `rotate(${f.markerAt.toFixed(1)} 120 120)`); } }
  return true;
}
