import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { exportGpx } from '../../src/domain/gaia';
import { planImport } from '../../src/domain/importPlan';

const points = readFileSync('tests/fixtures/points.gpx', 'utf8'); // keel:allow-mem small checked-in fixture
const outline = readFileSync('tests/fixtures/outline.gpx', 'utf8'); // keel:allow-mem small checked-in fixture
const empty = { trees: [], tanks: [] };

describe('planImport', () => {
  it('first import creates every Gaia point: 45 sites and one tank', () => {
    const r = planImport(points, empty);
    expect(r.created).toBe(46);
    expect(r.updated).toBe(0);
    expect(r.tanks).toHaveLength(1);
    expect(r.trees).toHaveLength(45);
    expect(r.trees.filter((t) => t.kind === 'tree' && t.tapPlan === 'yes')).toHaveLength(26);
  });
  it('second import updates all 46 and creates none', () => {
    const first = planImport(points, empty);
    const second = planImport(points, first);
    expect(second.created).toBe(0);
    expect(second.updated).toBe(46);
    expect(second.trees).toHaveLength(45);
  });
  it('keeps a trunk width and the GPS accuracy a person recorded, and a height Gaia does not give', () => {
    const first = planImport(points, empty);
    const tree = first.trees.find((t) => t.kind === 'tree')!;
    const edited = first.trees.map((t) => (t.id === tree.id ? { ...t, dbhIn: 14, accM: 3.2, altAccM: 6, eleM: 801 } : t));
    const again = planImport(points, { trees: edited, tanks: first.tanks }).trees.find((t) => t.id === tree.id)!;
    expect(again).toMatchObject({ dbhIn: 14, accM: 3.2, altAccM: 6 });
  });
  it('keeps a tap plan and notes the owner already changed', () => {
    const first = planImport(points, empty);
    const tree = first.trees.find((t) => t.tapPlan === 'yes')!;
    const edited = first.trees.map((t) => (t.id === tree.id ? { ...t, tapPlan: 'no' as const, notes: 'dead limb' } : t));
    const second = planImport(points, { trees: edited, tanks: first.tanks });
    const again = second.trees.find((t) => t.id === tree.id)!;
    expect(again.tapPlan).toBe('no');
    expect(again.notes).toBe('dead limb');
  });
  it('re-imports its own export onto the same trees, without the status in their names', () => {
    const first = planImport(points, empty);
    const statuses = Object.fromEntries(first.trees.map((t) => [t.id, 'tapped' as const]));
    const second = planImport(exportGpx(first.trees, [], first.tanks, statuses), first);
    expect(second.created).toBe(0);
    expect(second.updated).toBe(46);
    expect(second.trees.map((t) => t.name)).toEqual(first.trees.map((t) => t.name));
  });
  it('marks "#5 Bigleaf" as below the tank', () => {
    const r = planImport(points, empty);
    expect(r.trees.find((t) => /#5 Bigleaf/i.test(t.name))?.belowTank).toBe(true);
  });
  it('turns the closed-loop outline into the area, not a line', () => {
    const r = planImport(outline, empty);
    expect(r.area.length).toBeGreaterThan(3);
    expect(r.lines).toEqual([]);
  });
  it('imports an open track named Line A as a line to the tank and links nearby trees', () => {
    const base = planImport(points, empty);
    const tree = base.trees.find((t) => t.kind === 'tree')!;
    const tank = base.tanks[0]!;
    const gpx = `<?xml version="1.0"?><gpx version="1.1"><trk><name>Line A</name><trkseg>` +
      `<trkpt lat="${tree.lat}" lon="${tree.lon}"></trkpt><trkpt lat="${tank.lat}" lon="${tank.lon}"></trkpt>` +
      `</trkseg></trk></gpx>`;
    const r = planImport(gpx, base);
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0]!.name).toBe('Line A');
    expect(r.lines[0]!.tankId).toBe(tank.id);
    expect(r.trees.find((t) => t.id === tree.id)?.lineId).toBe(r.lines[0]!.id);
  });
});

describe('adding points in Gaia and importing again', () => {
  const gpx = (name: string, lat: number) => `<?xml version="1.0"?><gpx version="1.1" creator="t"><wpt lat="${lat}" lon="-121.4"><ele>10</ele><name>${name}</name></wpt></gpx>`;
  it('does not double a tree that was renamed or nudged less than 1 m', () => {
    const first = planImport(gpx('Big maple', 44.1), { trees: [], tanks: [] });
    const again = planImport(gpx('Big maple by barn', 44.1000005), { trees: first.trees, tanks: [] });
    expect(again.trees.filter((t) => t.kind === 'tree')).toHaveLength(1);
    expect(again.updated).toBe(1);
  });
  it('still adds a tree that is somewhere else', () => {
    const first = planImport(gpx('Big maple', 44.1), { trees: [], tanks: [] });
    const again = planImport(gpx('New maple', 44.1001), { trees: first.trees, tanks: [] });
    expect(again.trees.filter((t) => t.kind === 'tree')).toHaveLength(2);
  });
});

describe('new points near existing trees', () => {
  const gpx2 = (pts: [string, number][]) => `<?xml version="1.0"?><gpx version="1.1" creator="t">${pts.map(([n, lat]) => `<wpt lat="${lat}" lon="-121.4"><ele>10</ele><name>${n}</name></wpt>`).join('')}</gpx>`;
  it('keeps a new tree 2 m from an old one, even when it is listed first', () => {
    const first = planImport(gpx2([['Old', 44.1]]), { trees: [], tanks: [] });
    const again = planImport(gpx2([['New', 44.100018], ['Old', 44.1]]), { trees: first.trees, tanks: [] });
    expect(again.trees.filter((t) => t.kind === 'tree').map((t) => t.name).sort()).toEqual(['New', 'Old']);
  });
});
