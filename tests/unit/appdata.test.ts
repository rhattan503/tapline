import { describe, it, expect } from 'vitest';
import { buildAppData } from '../../src/app/appData';
import type { Tree, Tank, TreeEvent, TankEvent } from '../../src/domain/types';

const tree = (id: string): Tree => ({ id, kind: 'tree', name: id, lat: 44.1, lon: -121.5, tapPlan: 'yes' } as Tree);
const tank = { id: 'tank', name: 'Tank', lat: 44.1, lon: -121.5 } as Tank;
const tev = (id: string, treeId: string, kind: TreeEvent['kind'], at: number, season = '2027'): TreeEvent =>
  ({ id, treeId, season, kind, at, by: 'j', role: 'operator' });
const kev = (id: string, kind: TankEvent['kind'], at: number, gallons?: number, season = '2027'): TankEvent =>
  ({ id, tankId: 'tank', season, kind, at, by: 'j', role: 'operator', gallons });

const input = (over = {}) => ({
  role: 'operator' as const, now: 9000, season: '2027', trees: [tree('a'), tree('b')], tank,
  treeEvents: [] as TreeEvent[], tankEvents: [] as TankEvent[], forecast: null, outlookScore: 5,
  ...over,
});

describe('buildAppData', () => {
  it('derives each tree status from its events', () => {
    const d = buildAppData(input({ treeEvents: [tev('1', 'a', 'tap', 100)] }));
    expect(d.status).toEqual({ a: 'tapped', b: 'untapped' });
  });
  it('sums gallons, finds the last collect, and counts a collect once even if duplicated', () => {
    const d = buildAppData(input({ tankEvents: [kev('1', 'collect', 100, 5), kev('1', 'collect', 100, 5), kev('2', 'collect', 300, 2.5), kev('3', 'check', 400)] }));
    expect(d.totalGallons).toBe(7.5);
    expect(d.lastCollectAt).toBe(300);
  });
  it('ignores other seasons', () => {
    const d = buildAppData(input({ tankEvents: [kev('1', 'collect', 100, 9, '2026')], treeEvents: [tev('2', 'a', 'tap', 50, '2026')] }));
    expect(d.totalGallons).toBe(0);
    expect(d.lastCollectAt).toBeUndefined();
    expect(d.status.a).toBe('untapped');
  });
  it('records the latest visit per tree', () => {
    const d = buildAppData(input({ treeEvents: [tev('1', 'a', 'tap', 100), tev('2', 'a', 'check', 500)] }));
    expect(d.lastVisit).toEqual({ a: 500 });
  });
  it('a later note or photo is not a visit', () => {
    const d = buildAppData(input({ treeEvents: [tev('1', 'a', 'check', 100), tev('2', 'a', 'note', 900)] }));
    expect(d.lastVisit).toEqual({ a: 100 });
  });
});
