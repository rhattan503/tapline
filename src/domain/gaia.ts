// Gaia GPX import, classification and export. Guarantee: pure functions, no I/O;
// bad input throws a plain-language Error; export output is escaped XML.
// Copyright (c) Brass & Ember.
import { XMLParser } from 'fast-xml-parser';
import type { Line, SiteKind, Tank, TapPlan, Tree, TreeStatus } from './types';

export interface GpxWaypoint {
  name: string; desc: string; sym: string; lat: number; lon: number; eleM?: number; time?: string;
}
export interface GpxTrack { name: string; points: { lat: number; lon: number }[] }
type Pt = { lat: number; lon: number };

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
  parseAttributeValue: false,
  isArray: (name) => ['wpt', 'trk', 'trkseg', 'trkpt'].includes(name),
});

const MAX_GPX_CHARS = 5 * 1024 * 1024;
const text = (v: unknown): string => (typeof v === 'string' ? v : '');

export function parseGpx(xml: string): { waypoints: GpxWaypoint[]; tracks: GpxTrack[] } {
  if (xml.length > MAX_GPX_CHARS) throw new Error('That GPX file is too big (over 5 MB). Export fewer items from Gaia.');
  let doc: any;
  try { doc = parser.parse(xml); } catch { throw new Error('That file is not a GPX file Tapline can read.'); }
  const gpx = doc?.gpx;
  if (!gpx || typeof gpx !== 'object') throw new Error('That file is not a GPX file Tapline can read.');
  const waypoints: GpxWaypoint[] = (gpx.wpt ?? []).map((w: any) => {
    const lat = Number(w['@_lat']);
    const lon = Number(w['@_lon']);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error('A GPX waypoint is missing its location.');
    const ele = w.ele === undefined ? NaN : Number(w.ele);
    const out: GpxWaypoint = { name: text(w.name), desc: text(w.desc), sym: text(w.sym), lat, lon };
    if (Number.isFinite(ele)) out.eleM = ele;
    if (typeof w.time === 'string') out.time = w.time;
    return out;
  });
  const tracks: GpxTrack[] = (gpx.trk ?? []).map((t: any) => ({
    name: text(t.name),
    points: (t.trkseg ?? []).flatMap((s: any) =>
      (s.trkpt ?? []).map((p: any) => ({ lat: Number(p['@_lat']), lon: Number(p['@_lon']) })),
    ),
  }));
  return { waypoints, tracks };
}

export function isClosedLoop(points: Pt[]): boolean {
  if (points.length < 4) return false;
  const a = points[0]!;
  const b = points[points.length - 1]!;
  return a.lat === b.lat && a.lon === b.lon;
}

export function classifyWaypoint(w: { name: string; desc: string; sym: string }): {
  kind: SiteKind | 'collection'; species: string; tapPlan: TapPlan;
} {
  const n = w.name.toLowerCase();
  if (/collection point/.test(n)) return { kind: 'collection', species: '', tapPlan: 'no' };
  if (/blackberr|holly/.test(n) && /remov/.test(n)) return { kind: 'task', species: '', tapPlan: 'no' };
  const tree = (species: string, tapPlan: TapPlan) => ({ kind: 'tree' as const, species, tapPlan });
  if (/baby/.test(n)) return tree('Bigleaf maple', 'maybe');
  if (/norway/.test(n)) return tree('Norway maple', 'maybe');
  if (/vine maple/.test(n)) return tree('Vine maple', 'maybe');
  if (/buckthorn/.test(n)) return tree('Alder buckthorn', 'no');
  if (/alder/.test(n)) return tree('Red alder', 'no');
  if (/cherry/.test(n)) return tree('Cherry', 'no');
  if (/snowberr/.test(n)) return tree('Snowberry', 'no');
  if (/bigleaf|\bbl\b/.test(n)) return tree('Bigleaf maple', 'yes');
  return tree('', 'maybe'); // bare "#2" and anything unrecognized: owner decides
}

/** Tapline's own export adds " [status]" to names; it is not part of the point's name. */
export const withoutStatus = (name: string): string => name.replace(/ \[(untapped|tapped|paused|removed)\]$/, '');

export function stableId(w: { name: string; lat: number; lon: number }): string {
  const slug = w.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `${slug}-${w.lat.toFixed(5)}-${w.lon.toFixed(5)}`;
}

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function exportGpx(
  trees: Tree[], lines: Line[], tanks: Tank[], statusById: Record<string, TreeStatus>,
): string {
  const wpt = (lat: number, lon: number, name: string, desc: string, eleM?: number, sym?: string) =>
    `  <wpt lat="${lat}" lon="${lon}">\n` +
    (eleM === undefined ? '' : `    <ele>${eleM}</ele>\n`) +
    `    <name>${esc(name)}</name>\n` +
    (desc ? `    <desc>${esc(desc)}</desc>\n` : '') +
    (sym ? `    <sym>${esc(sym)}</sym>\n` : '') +
    `  </wpt>\n`;
  const body =
    trees.map((t) => {
      const st = statusById[t.id];
      return wpt(t.lat, t.lon, st ? `${t.name} [${st}]` : t.name, t.notes, t.eleM);
    }).join('') +
    tanks.map((k) => wpt(k.lat, k.lon, k.name, '', k.eleM, 'market')).join('') +
    lines.map((l) =>
      `  <trk>\n    <name>${esc(l.name)}</name>\n    <trkseg>\n` +
      l.route.map((p) => `      <trkpt lat="${p.lat}" lon="${p.lon}"></trkpt>\n`).join('') +
      `    </trkseg>\n  </trk>\n`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Tapline" xmlns="http://www.topografix.com/GPX/1/1">\n${body}</gpx>\n`;
}
