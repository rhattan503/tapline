import { describe, it, expect } from 'vitest';
import { project, nearestTree, assignToLines, belowTank, distanceM } from '../../src/domain/geo';
import type { Tree, Line, Tank } from '../../src/domain/types';

const tree = (id: string, lat: number, lon: number, o: Partial<Tree> = {}): Tree =>
  ({ id, kind: 'tree', name: id, species: 'Bigleaf', lat, lon, tapPlan: 'yes', notes: '', ...o });
const M = 1 / 111195; // degrees of latitude per metre

describe('distanceM', () => {
  it('is about 111 km per degree of latitude', () =>
    expect(distanceM({ lat: 45, lon: -122 }, { lat: 46, lon: -122 })).toBeGreaterThan(111000));
});

describe('project', () => {
  const pts = [{ lat: 45.0, lon: -122.0 }, { lat: 45.002, lon: -122.0 }, { lat: 45.001, lon: -121.998 }];
  it('keeps north up and fits within size', () => {
    const out = project(pts, { w: 200, h: 100 });
    expect(out[1]!.y).toBeLessThan(out[0]!.y);
    for (const p of out) { expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(200);
      expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y).toBeLessThanOrEqual(100); }
  });
  it('handles one point and no points without NaN', () => {
    const one = project([{ lat: 45, lon: -122 }], { w: 100, h: 100 });
    expect(Number.isFinite(one[0]!.x) && Number.isFinite(one[0]!.y)).toBe(true);
    expect(project([], { w: 100, h: 100 })).toEqual([]);
  });
});

describe('nearestTree', () => {
  const trees = [tree('a', 45, -122), tree('b', 45 + 30 * M, -122), tree('r', 45 + 5 * M, -122, { kind: 'reference' })];
  it('picks the nearest real tree', () =>
    expect(nearestTree({ lat: 45 + 28 * M, lon: -122, accuracyM: 10 }, trees)?.id).toBe('b'));
  it('is null when accuracy is worse than 50 m', () =>
    expect(nearestTree({ lat: 45, lon: -122, accuracyM: 51 }, trees)).toBeNull());
  it('is null when nothing is within 100 m', () =>
    expect(nearestTree({ lat: 45 + 500 * M, lon: -122, accuracyM: 5 }, trees)).toBeNull());
});

describe('assignToLines', () => {
  const lines: Line[] = [
    { id: 'A', name: 'A', tankId: 't', route: [{ lat: 45, lon: -122 }, { lat: 45 + 100 * M, lon: -122 }] },
    { id: 'B', name: 'B', tankId: 't', route: [{ lat: 45, lon: -122.001 }, { lat: 45 + 100 * M, lon: -122.001 }] },
  ];
  it('picks the closest line within maxM and leaves others unassigned', () => {
    const near = tree('n', 45 + 50 * M, -122 + 0.00002); // ~1.6 m from A
    const far = tree('f', 45 + 50 * M, -122.0005);       // ~39 m from both
    expect(assignToLines([near, far], lines, 15)).toEqual({ n: 'A' });
  });
  it('does not assign non-trees or tolerate no lines', () => {
    expect(assignToLines([tree('r', 45, -122, { kind: 'task' })], lines, 15)).toEqual({});
    expect(assignToLines([tree('a', 45, -122)], [], 15)).toEqual({});
  });
});

describe('belowTank', () => {
  const tank: Tank = { id: 't', name: 'Sample tank', lat: 0, lon: 0, eleM: 287 };
  it('is true for a tree 16 m below with a 5 m margin', () =>
    expect(belowTank(tree('5', 0, 0, { eleM: 271 }), tank, 5)).toBe(true));
  it('is false for a tree above the tank', () =>
    expect(belowTank(tree('x', 0, 0, { eleM: 297 }), tank, 5)).toBe(false));
  it('is false when either elevation is unknown', () => {
    expect(belowTank(tree('x', 0, 0), tank, 5)).toBe(false);
    expect(belowTank(tree('x', 0, 0, { eleM: 100 }), { ...tank, eleM: undefined }, 5)).toBe(false);
  });
});
