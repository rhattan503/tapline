// Tests for Gaia GPX import, classification and export, using Robert's real exports.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { classifyWaypoint, exportGpx, isClosedLoop, parseGpx, stableId } from '../../src/domain/gaia';
import type { Line, Tank, Tree } from '../../src/domain/types';

const points = readFileSync('tests/fixtures/points.gpx', 'utf8'); // keel:allow-mem small checked-in fixture
const parsed = parseGpx(points);
const cls = parsed.waypoints.map((w) => ({ w, c: classifyWaypoint(w) }));
const count = (f: (x: (typeof cls)[number]) => boolean) => cls.filter(f).length;

describe('parseGpx', () => {
  it('reads all 46 waypoints with coordinates, elevation and name', () => {
    expect(parsed.waypoints).toHaveLength(46);
    const first = parsed.waypoints[0]!;
    expect(first.name).toBe('Baby Bigleafs 7 stems 3”');
    expect(first.lat).toBeCloseTo(44.100913, 5);
    expect(first.lon).toBeCloseTo(-121.502252, 5);
    expect(first.eleM).toBe(910);
  });
  it('returns the outline as a closed-loop track', () => {
    expect(parsed.tracks).toHaveLength(1);
    expect(isClosedLoop(parsed.tracks[0]!.points)).toBe(true);
  });
  it('keeps a description when there is one', () => {
    expect(parsed.waypoints.some((w) => w.desc.includes('Holly removed'))).toBe(true);
  });
  it('refuses a file over 5 MB instead of loading it', () => {
    expect(() => parseGpx('<gpx>' + ' '.repeat(5 * 1024 * 1024 + 1) + '</gpx>')).toThrow(/too big/);
  });
  it('rejects text that is not GPX with a plain message', () => {
    expect(() => parseGpx('hello')).toThrow(/GPX/);
  });
});

describe('isClosedLoop', () => {
  const p = (lat: number, lon: number) => ({ lat, lon });
  it('needs the same first and last point and at least 4 points', () => {
    expect(isClosedLoop([p(1, 1), p(1, 2), p(2, 2), p(1, 1)])).toBe(true);
    expect(isClosedLoop([p(1, 1), p(1, 2), p(2, 2)])).toBe(false);
    expect(isClosedLoop([p(1, 1), p(1, 2), p(2, 2), p(2, 3)])).toBe(false);
    expect(isClosedLoop([p(1, 1), p(2, 2), p(1, 1)])).toBe(false);
  });
});

describe('classifyWaypoint on the real file', () => {
  it('counts 26 yes, 7 maybe, 7 no', () => {
    expect(count((x) => x.c.kind === 'tree' && x.c.tapPlan === 'yes')).toBe(26);
    expect(count((x) => x.c.kind === 'tree' && x.c.tapPlan === 'maybe')).toBe(7);
    expect(count((x) => x.c.kind === 'tree' && x.c.tapPlan === 'no')).toBe(7);
  });
  it('counts 5 tasks and 1 collection point', () => {
    expect(count((x) => x.c.kind === 'task')).toBe(5);
    expect(count((x) => x.c.kind === 'collection')).toBe(1);
  });
  it('treats baby bigleafs, Norway, vine maple and a bare number as maybe', () => {
    const c = (name: string) => classifyWaypoint({ name, desc: '', sym: '' });
    expect(c('Baby Bigleafs 7 stems 3”').tapPlan).toBe('maybe');
    expect(c('Norway #1').tapPlan).toBe('maybe');
    expect(c('Vine maple grove').tapPlan).toBe('maybe');
    expect(c('#2 ').tapPlan).toBe('maybe');
  });
  it('treats #4 BL as a bigleaf and names the species', () => {
    const r = classifyWaypoint({ name: '#4 BL', desc: '', sym: '' });
    expect(r).toMatchObject({ kind: 'tree', tapPlan: 'yes', species: 'Bigleaf maple' });
  });
  it('does not call the collection point or tasks trees', () => {
    const t = cls.find((x) => /collection point/i.test(x.w.name))!;
    expect(t.c.kind).toBe('collection');
    expect(t.w.eleM).toBe(900);
  });
});

describe('stableId', () => {
  it('is the same on repeat and differs between the two blackberry tasks', () => {
    const bb = parsed.waypoints.filter((w) => /remove blackberries/i.test(w.name));
    expect(bb).toHaveLength(2);
    expect(stableId(bb[0]!)).toBe(stableId(bb[0]!));
    expect(stableId(bb[0]!)).not.toBe(stableId(bb[1]!));
  });
  it('is a safe slug with the name and 5-decimal coordinates', () => {
    expect(stableId({ name: 'Bigleaf 24”', lat: 44.1301234, lon: -121.5356789 })).toBe(
      'bigleaf-24-44.13012--121.53568',
    );
  });
});

describe('exportGpx', () => {
  const trees: Tree[] = [
    { id: 't1', kind: 'tree', name: 'Bigleaf 24”', species: 'Bigleaf maple', lat: 44.13, lon: -121.53, eleM: 290, tapPlan: 'yes', notes: '' },
    { id: 't2', kind: 'tree', name: '#5 Bigleaf', species: 'Bigleaf maple', lat: 44.131, lon: -121.531, tapPlan: 'yes', notes: 'steep & wet <slick>' },
  ];
  const tanks: Tank[] = [{ id: 'k1', name: 'Driveway tank', lat: 44.1295, lon: -121.5305, eleM: 287 }];
  const lines: Line[] = [
    { id: 'l1', name: 'Line A', tankId: 'k1', route: [{ lat: 44.13, lon: -121.53 }, { lat: 44.1295, lon: -121.5305 }] },
  ];
  const out = exportGpx(trees, lines, tanks, { t1: 'tapped', t2: 'untapped' });
  const back = parseGpx(out);
  it('re-parses with every tree and tank as a waypoint', () => {
    expect(back.waypoints).toHaveLength(3);
  });
  it('puts the status in the tree name', () => {
    expect(back.waypoints.map((w) => w.name)).toContain('Bigleaf 24” [tapped]');
  });
  it('writes lines as tracks and escapes special characters in notes', () => {
    expect(back.tracks).toHaveLength(1);
    expect(back.tracks[0]!.name).toBe('Line A');
    expect(back.tracks[0]!.points).toHaveLength(2);
    expect(back.waypoints.find((w) => w.name.startsWith('#5'))!.desc).toBe('steep & wet <slick>');
  });
});
