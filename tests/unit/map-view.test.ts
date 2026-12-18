import { describe, it, expect } from 'vitest';
import { mapModel, offlineEstimate, renderMap, type MapState } from '../../src/ui/field/map';
import type { Tree, Tank } from '../../src/domain/types';

const mk = (id: string, lat: number, lon: number, name = id): Tree =>
  ({ id, kind: 'tree', name, species: 'bigleaf', lat, lon, tapPlan: 'yes', notes: '' });
const tank: Tank = { id: 'tk', name: 'Driveway tank', lat: 44.1, lon: -122.0 };
const trees = [mk('t1', 44.101, -122.001), mk('t2', 44.102, -122.002, 'A<b>')];
const base: MapState = { trees, tank, lines: [], status: { t1: 'tapped', t2: 'untapped' }, layer: 'satellite' };

describe('map screen markup', () => {
  it('is a shell: a slot for the live map, a base-map switch and controls; no tiles or markers drawn here', () => {
    const html = renderMap(base);
    expect(html.startsWith('<div class="map-wrap')).toBe(true);
    expect(html).toContain('data-map-slot');
    expect(html).not.toContain('<svg');
    expect(html).not.toContain('<image');
  });
  it('offers Street, Topo and Satellite in that order, with the current one pressed', () => {
    const html = renderMap({ ...base, layer: 'topo' });
    const order = [...html.matchAll(/data-action="map-layer" data-value="(\w+)" aria-pressed="(\w+)"/g)].map((m) => `${m[1]}:${m[2]}`);
    expect(order).toEqual(['street:false', 'topo:true', 'satellite:false']);
    expect(html).toContain('>Street<'); expect(html).toContain('>Topo<'); expect(html).toContain('>Satellite<');
  });
  it('has zoom, fit, find me, next and full screen controls with names', () => {
    const html = renderMap(base);
    for (const a of ['map-in', 'map-out', 'map-fit', 'here-toggle', 'map-next', 'map-full']) expect(html).toContain(`data-action="${a}"`);
    expect(html).toContain('aria-label="Zoom in"');
  });
  it('shows an empty-state message with no trees', () => {
    expect(renderMap({ ...base, trees: [] })).toContain('No trees on the map yet');
    // walking a line needs only the GPS, so its button stays when there are no trees
    const none = renderMap({ ...base, trees: [], record: { on: false, pts: [], suggested: 'Line 1' } });
    expect(none).toContain('data-action="record-toggle"'); expect(none).not.toContain('data-action="map-measure"');
  });
  it('says where you are and the nearest tree, in words', () => {
    const html = renderMap({ ...base, here: { lat: 44.101, lon: -122.001, accuracyM: 8 }, watching: true, follow: true });
    expect(html).toContain('Nearest: t1');
    expect(html).toContain('Hide me');
  });
  it('shows the selected tree with its status in words, escaped name, links and a copy button', () => {
    const html = renderMap({ ...base, selected: 't2' });
    expect(html).toContain('A&lt;b&gt;');
    expect(html).not.toContain('A<b>');
    expect(html).toContain('Not tapped yet');
    expect(html).toContain('href="#/tree/t2"');
    expect(html).toContain('destination=44.102,-122.002');
    expect(html).toContain('data-copy="44.102000, -122.002000"');
  });
  it('shows no sheet for a tree that is not on the list', () => {
    expect(renderMap({ ...base, selected: 'gone' })).not.toContain('map-sheet');
  });
});

describe('what the live map draws', () => {
  it('one entry per tree with its status, the tank, the tubing and the layer', () => {
    const m = mapModel({ ...base, lines: [{ id: 'l1', name: 'A', tankId: 'tk', route: [{ lat: 44.1, lon: -122 }, { lat: 44.101, lon: -122.001 }] }], follow: true, selected: 't1' });
    expect(m.trees.map((t) => `${t.id}:${t.status}`)).toEqual(['t1:tapped', 't2:untapped']);
    expect(m.tank?.id).toBe('tk');
    expect(m.lines[0]!.route).toHaveLength(2);
    expect(m.layer).toBe('satellite');
    expect(m.follow).toBe(true);
    expect(m.selected).toBe('t1');
  });
  it('leaves reference points and tasks off the map', () => {
    const m = mapModel({ ...base, trees: [...trees, { ...mk('ref', 44.1, -122), kind: 'reference' }] });
    expect(m.trees.map((t) => t.id)).toEqual(['t1', 't2']);
  });
  it('treats a tree with no status yet as not tapped', () => {
    expect(mapModel({ ...base, status: {} }).trees.every((t) => t.status === 'untapped')).toBe(true);
  });
});

describe('offline panel', () => {
  const view = { phase: 'idle' as const, done: 0, total: 0, failed: 0, online: true };
  it('offers the save with a size and picture count before anything is saved', () => {
    const html = renderMap({ ...base, offline: view });
    expect(html).toContain('Save map for offline');
    expect(html).toMatch(/about \d+(\.\d)? (KB|MB)/);
    expect(offlineEstimate(base).urls.length).toBeGreaterThan(0);
  });
  it('does not offer to save with no signal', () => {
    const html = renderMap({ ...base, offline: { ...view, online: false } });
    expect(html).not.toContain('data-action="offline-save"');
    expect(html).toContain('Get signal to save the map.');
  });
  it('shows progress while saving, with a Stop', () => {
    const html = renderMap({ ...base, offline: { ...view, phase: 'saving', done: 5, total: 20 } });
    expect(html).toContain('aria-valuenow="5"');
    expect(html).toContain('width:25%');
    expect(html).toContain('data-action="offline-cancel"');
  });
  it('shows the date saved, Update and Remove once saved', () => {
    const html = renderMap({ ...base, offline: { ...view, saved: { at: Date.UTC(2026, 11, 16, 20), tiles: 321, bytes: 3_000_000, layers: [] } } });
    expect(html).toContain('Saved Dec 16, 2026');
    expect(html).toContain('321 pictures');
    expect(html).toContain('data-action="offline-remove"');
    expect(html).toContain('data-action="offline-save"');
  });
});

describe('map: facing and photo pins', () => {
  const st: MapState = { ...base, here: { lat: 44.101, lon: -122.001, accuracyM: 8 }, watching: true, follow: true };
  it('says which way you face in the status line, only when the heading is known', () => {
    expect(renderMap({ ...st, heading: { deg: 45, rot: 45 } })).toContain('Facing north-east.');
    expect(renderMap(st)).not.toContain('Facing');
    expect(renderMap({ ...st, heading: { deg: 45, rot: 45 }, hideMe: true })).not.toContain('Facing');
    expect(mapModel({ ...st, heading: { deg: 45, rot: 45 } }).heading).toEqual({ deg: 45, rot: 45 });
    expect(mapModel({ ...base, heading: { deg: 45, rot: 45 } }).heading).toBeUndefined(); // no dot, no arrow
  });
  it('passes the photo badges to the live map', () => {
    expect(mapModel({ ...base, photoBadges: ['t1'] }).badges).toEqual(['t1']);
    expect(mapModel(base).badges).toEqual([]);
  });
  it('shows the newest photo on the sheet, or says it is loading, and shows nothing without one', () => {
    const sel = { ...base, selected: 't1' };
    const img = renderMap({ ...sel, photo: { id: 'p', at: Date.parse('2027-02-01T00:00:00Z'), src: 'data:image/jpeg;base64,AAAA' } });
    expect(img).toContain('<img src="data:image/jpeg;base64,AAAA" alt="Latest photo of t1, taken 2027-02-01">');
    expect(img).toContain('href="#/tree/t1"');
    expect(renderMap({ ...sel, photo: { id: 'p', at: 1 } })).toContain('Loading photo');
    expect(renderMap(sel)).not.toContain('map-sheet-photo');
  });
});
