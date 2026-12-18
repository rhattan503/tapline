import { describe, it, expect } from 'vitest';
import { LAYERS, boxAround, layerById, megabytes, offlinePlan, offlineTiles, tileUrl, tileXY } from '../../src/domain/tiles';

const pts = [{ lat: 44.1288, lon: -121.5406 }, { lat: 44.1326, lon: -121.5316 }];

describe('tile numbers', () => {
  it('match what a web map uses for a known place', () => {
    expect(tileXY(44.1305, -121.5365, 18)).toEqual({ x: 42571, y: 95188 });
  });
  it('stay on the map at the edges', () => {
    expect(tileXY(89.9, 179.99, 5)).toEqual({ x: 31, y: 0 });
    expect(tileXY(-89.9, -180, 5)).toEqual({ x: 0, y: 31 });
  });
});

describe('layers', () => {
  it('are Street, Topo, Satellite in that order; Satellite is the default', () => {
    expect(LAYERS.map((l) => l.label)).toEqual(['Street', 'Topo', 'Satellite']);
    expect(layerById(undefined).id).toBe('satellite');
    expect(layerById('nonsense').id).toBe('satellite');
    expect(layerById('topo').id).toBe('topo');
  });
  it('can only be saved offline where the server allows it: not Street', () => {
    expect(LAYERS.find((l) => l.id === 'street')!.offline).toBeUndefined();
    expect(LAYERS.filter((l) => l.offline).map((l) => l.id)).toEqual(['topo', 'satellite']);
  });
  it('put y before x for the two ArcGIS servers and x before y for OpenStreetMap', () => {
    expect(tileUrl(layerById('satellite'), 18, 5, 7)).toMatch(/\/tile\/18\/7\/5$/);
    expect(tileUrl(layerById('topo'), 16, 5, 7)).toMatch(/\/tile\/16\/7\/5$/);
    expect(tileUrl(layerById('street'), 17, 5, 7)).toBe('https://tile.openstreetmap.org/17/5/7.png');
  });
  it('stop saving at the finest picture each server has (Topo 16, Satellite 19)', () => {
    expect(layerById('topo').offline!.to).toBe(layerById('topo').nativeZoom);
    expect(layerById('satellite').offline!.to).toBe(layerById('satellite').nativeZoom);
  });
});

describe('the area to save', () => {
  it('grows the box by the margin on every side, and is empty with no points', () => {
    const b = boxAround(pts, 150)!;
    expect(b.north).toBeGreaterThan(44.1326); expect(b.south).toBeLessThan(44.1288);
    expect(b.east).toBeGreaterThan(-121.5316); expect(b.west).toBeLessThan(-121.5406);
    expect((b.north - 44.1326) * 111_320).toBeCloseTo(150, 0);
    expect(boxAround([], 150)).toBeNull();
  });
  it('lists each tile once, only inside the zoom range, and covers the points', () => {
    const b = boxAround(pts, 150)!;
    const urls = offlineTiles(layerById('satellite'), b);
    expect(new Set(urls).size).toBe(urls.length);
    const zooms = new Set(urls.map((u) => Number(u.split('/tile/')[1]!.split('/')[0])));
    expect(Math.min(...zooms)).toBe(14);
    expect(Math.max(...zooms)).toBe(19);
    const z19 = tileXY(44.1305, -121.5365, 19);
    expect(urls).toContain(tileUrl(layerById('satellite'), 19, z19.x, z19.y));
  });
  it('saves nothing for Street', () => {
    expect(offlineTiles(layerById('street'), boxAround(pts, 150)!)).toEqual([]);
  });
  it('plans Satellite and Topo together with a size that grows with the tile count', () => {
    const b = boxAround(pts, 150)!;
    const both = offlinePlan(b, ['satellite', 'topo']);
    const one = offlinePlan(b, ['topo']);
    expect(both.urls.length).toBeGreaterThan(one.urls.length);
    expect(both.bytes).toBeGreaterThan(one.bytes);
    expect(offlinePlan(null, ['satellite'])).toEqual({ urls: [], bytes: 0 });
  });
  it('keeps the whole sugarbush a sensible size for a phone (under 60 MB)', () => {
    expect(offlinePlan(boxAround(pts, 150), ['satellite', 'topo']).bytes).toBeLessThan(60 * 1_048_576);
  });
});

describe('sizes in words', () => {
  it('uses KB under a megabyte and MB above', () => {
    expect(megabytes(2_000)).toBe('2 KB');
    expect(megabytes(3_500_000)).toBe('3.3 MB');
    expect(megabytes(25 * 1_048_576)).toBe('25 MB');
  });
});
