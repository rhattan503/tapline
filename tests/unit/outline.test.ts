import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ringAreaM2 } from '../../src/domain/geo';
import { areaWords, setUnits } from '../../src/domain/units';
import { planImport, SUGARBUSH_ID } from '../../src/domain/importPlan';
import { exportGpx } from '../../src/domain/gaia';
import { mapModel, renderMap, type MapState } from '../../src/ui/field/map';
import { UPDATES } from '../../src/app/updates';
import type { Area } from '../../src/domain/types';

afterEach(() => setUnits('imperial'));

// Made-up square near 44.1, -121.5: about 100 m on a side.
const LAT = 0.001 / 1.11195; // ~100 m in degrees of latitude
const LON = LAT / Math.cos((44.1 * Math.PI) / 180);
const square = [
  { lat: 44.1, lon: -121.5 }, { lat: 44.1 + LAT, lon: -121.5 }, { lat: 44.1 + LAT, lon: -121.5 + LON }, { lat: 44.1, lon: -121.5 + LON },
];
const outlineGpx = readFileSync('tests/fixtures/outline.gpx', 'utf8'); // keel:allow-mem small checked-in fixture

describe('ringAreaM2', () => {
  it('measures a made-up 100 m square at about one hectare, closed or open, either direction', () => {
    expect(ringAreaM2(square)).toBeGreaterThan(9900);
    expect(ringAreaM2(square)).toBeLessThan(10100);
    expect(ringAreaM2([...square, square[0]!])).toBeCloseTo(ringAreaM2(square), 3);
    expect(ringAreaM2([...square].reverse())).toBeCloseTo(ringAreaM2(square), 3);
  });
  it('is zero for fewer than three points', () => {
    expect(ringAreaM2([])).toBe(0);
    expect(ringAreaM2(square.slice(0, 2))).toBe(0);
  });
});

describe('areaWords', () => {
  it('shows acres or hectares by the unit in use; the stored value is square metres either way', () => {
    expect(areaWords(10000)).toBe('2.5 acres');
    expect(areaWords(4046.86)).toBe('1 acre');
    expect(areaWords(100)).toBe('1,076 sq ft');
    setUnits('metric');
    expect(areaWords(10000)).toBe('1 ha');
    expect(areaWords(500)).toBe('500 m²');
  });
});

describe('planImport keeps the outline', () => {
  it('turns the closed loop into one stored area without the repeated closing point', () => {
    const r = planImport(outlineGpx, { trees: [], tanks: [] });
    expect(r.areas).toHaveLength(1);
    expect(r.areas[0]!.id).toBe(SUGARBUSH_ID);
    expect(r.areas[0]!.ring.length).toBe(r.area.length - 1);
    expect(r.areas[0]!.ring.length).toBeGreaterThanOrEqual(3);
    expect(r.lines).toEqual([]);
  });
  it('stores nothing when the file has no closed loop', () => {
    const open = '<gpx version="1.1"><trk><name>Line A</name><trkseg><trkpt lat="44.1" lon="-121.5"/><trkpt lat="44.101" lon="-121.5"/></trkseg></trk></gpx>';
    expect(planImport(open, { trees: [], tanks: [] }).areas).toEqual([]);
  });
});

describe('the outline on the map', () => {
  const area: Area = { id: SUGARBUSH_ID, name: 'Sugarbush outline', ring: square };
  const base: MapState = {
    trees: [{ id: 't1', kind: 'tree', name: 'A', species: '', lat: 44.1005, lon: -121.5, tapPlan: 'yes', notes: '' }],
    lines: [], status: { t1: 'untapped' }, layer: 'satellite',
  };
  it('draws the ring when the layer is on, and not when it is off or there is none', () => {
    expect(mapModel({ ...base, area }).outline).toEqual(square);
    expect(mapModel({ ...base, area, outlineOn: false }).outline).toEqual([]);
    expect(mapModel(base).outline).toEqual([]);
  });
  it('has a named pressed button only when an outline exists, and says the area in the unit in use', () => {
    expect(renderMap(base)).not.toContain('map-outline');
    const on = renderMap({ ...base, area });
    expect(on).toContain('data-action="map-outline"');
    expect(on).toContain('aria-pressed="true"');
    expect(on).toContain('aria-label="Sugarbush outline"');
    expect(on).toMatch(/Inside the outline: about 2\.5 acres/);
    expect(renderMap({ ...base, area, outlineOn: false })).toContain('aria-pressed="false"');
    expect(renderMap({ ...base, area, outlineOn: false })).not.toContain('Inside the outline');
    setUnits('metric');
    expect(renderMap({ ...base, area })).toContain(`about ${areaWords(ringAreaM2(square))}`);
  });
});

describe('the outline stays out of exports', () => {
  it('the Gaia export carries trees, lines and tanks only', () => {
    const gpx = exportGpx([], [], [], {});
    expect(gpx).not.toContain('Sugarbush outline');
  });
});

describe('the update note', () => {
  it('is in the list and its id is unique', () => {
    expect(UPDATES.some((u) => u.id === 'sugarbush-outline')).toBe(true);
    expect(UPDATES.filter((u) => u.id === 'sugarbush-outline')).toHaveLength(1);
  });
});
