// Tests for the owner dashboard model.
import { describe, expect, it } from 'vitest';
import { dashboardModel } from '../../src/ui/owner/dashboardModel';
import type { Line, Tank, TankEvent, Tree, TreeEvent } from '../../src/domain/types';

const S = '2027';
const day = (d: number) => Date.UTC(2027, 1, d, 20, 0); // noon Pacific on Feb d
const mkTree = (i: number, tapPlan: Tree['tapPlan'], kind: Tree['kind'] = 'tree'): Tree => ({
  id: `t${i}`, kind, name: `Tree ${i}`, species: 'Bigleaf maple', lat: 44.13, lon: -121.53, tapPlan, notes: '',
});
const trees: Tree[] = [
  ...Array.from({ length: 26 }, (_, i) => mkTree(i, 'yes')),
  mkTree(100, 'maybe'), mkTree(101, 'no'), mkTree(200, 'no', 'task'),
];
const tanks: Tank[] = [{ id: 'k1', name: 'Driveway tank', lat: 44.1, lon: -121.5, eleM: 287 }];
const lines: Line[] = [
  { id: 'lA', name: 'Line A', tankId: 'k1', route: [] },
  { id: 'lB', name: 'Line B', tankId: 'k1', route: [] },
];
let n = 0;
const te = (treeId: string, kind: TreeEvent['kind'], at: number, season = S): TreeEvent =>
  ({ id: `e${n++}`, treeId, season, kind, at, by: 'u', role: 'operator' });
const ke = (kind: TankEvent['kind'], at: number, extra: Partial<TankEvent> = {}): TankEvent =>
  ({ id: `k${n++}`, tankId: 'k1', season: S, kind, at, by: 'u', role: 'operator', ...extra });

const treeEvents: TreeEvent[] = [
  ...Array.from({ length: 12 }, (_, i) => te(`t${i}`, 'tap', day(1))),
  te('t100', 'tap', day(1)), te('t101', 'tap', day(1)), // not planned: must not count
  te('t0', 'problem', day(5)),
];
const tankEvents: TankEvent[] = [
  ke('collect', day(2), { gallons: 10, lineId: 'lA' }),
  ke('collect', day(2) + 1000, { gallons: 2.5, lineId: 'lB' }),
  ke('collect', day(3), { gallons: 5, lineId: 'lA' }),
  ke('flow', day(3) + 5, { flow: 6, forecastMatch: 'spot' }),
  ke('flow', day(4), { flow: 2, forecastMatch: 'off' }),
  ke('problem', day(6), { note: 'leak' }),
  ke('check', day(7)),
];
const model = dashboardModel({ trees, lines, tanks }, { treeEvents, tankEvents }, S, [
  { date: '2027-02-03', lowF: 28, highF: 44 },
  { date: '2027-02-04', lowF: 38, highF: 48 },
  { date: '2027-02-09', lowF: 30, highF: 40 },
]);

describe('dashboardModel', () => {
  it('first card counts only planned trees: 12 of 26', () => {
    expect(model.statCards[0]).toMatchObject({ label: 'Trees tapped', value: '12 of 26' });
  });
  it('gallons card sums collects; last reading is the latest collect', () => {
    expect(model.statCards[1]).toMatchObject({ label: 'Gallons collected', value: '17.5' });
    expect(model.statCards[2]).toMatchObject({ label: 'Last tank reading', value: '5 gal', sub: '2027-02-03' });
  });
  it('open problems card counts tree and tank problems', () => {
    expect(model.statCards[3]).toMatchObject({ label: 'Open problems', value: '2' });
  });
  it('bars are sorted high to low and labeled by tank or line', () => {
    expect(model.bars).toEqual([
      { label: 'Driveway tank', gallons: 17.5 },
      { label: 'Line A', gallons: 15 },
      { label: 'Line B', gallons: 2.5 },
    ].sort((a, b) => b.gallons - a.gallons));
  });
  it('flags are the problem events only, newest first', () => {
    expect(model.flags.map((f) => f.kind)).toEqual(['problem', 'problem']);
    expect(model.flags[0]!.at).toBeGreaterThan(model.flags[1]!.at);
  });
  it('rows list trees only, with derived status and last visit', () => {
    expect(model.rows).toHaveLength(28);
    const r0 = model.rows.find((r) => r.tree.id === 't0')!;
    expect(r0.status).toBe('tapped');
    expect(r0.lastAt).toBe(day(5));
    const untouched = model.rows.find((r) => r.tree.id === 't20')!;
    expect(untouched.status).toBe('untapped');
    expect(untouched.lastAt).toBeUndefined();
  });
  it('calibration has one row per day with a reading, joined to weather and flow', () => {
    expect(model.calibration.map((c) => c.date)).toEqual(['2027-02-02', '2027-02-03', '2027-02-04']);
    expect(model.calibration[1]).toEqual({
      date: '2027-02-03', gallons: 5, lowF: 28, highF: 44, score: 7, flow: 6, match: 'spot',
    });
    expect(model.calibration[0]).toEqual({ date: '2027-02-02', gallons: 12.5 });
    expect(model.calibration[2]).toMatchObject({ date: '2027-02-04', gallons: 0, flow: 2, match: 'off' });
  });
  it('an empty season shows zeros and no rows of data', () => {
    const e = dashboardModel({ trees, lines, tanks }, { treeEvents, tankEvents }, '2099');
    expect(e.statCards.map((c) => c.value)).toEqual(['0 of 26', '0', 'None yet', '0']);
    expect(e.bars).toEqual([]);
    expect(e.flags).toEqual([]);
    expect(e.calibration).toEqual([]);
  });
  it('a site with no sites at all does not break', () => {
    const e = dashboardModel({ trees: [], lines: [], tanks: [] }, { treeEvents: [], tankEvents: [] }, S);
    expect(e.statCards[0]!.value).toBe('0 of 0');
  });
});
