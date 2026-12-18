import { describe, it, expect } from 'vitest';
import { deriveTreeStatus, seasonTotals } from '../../src/domain/status';
import type { Tree, TreeEvent, TankEvent, TreeEventKind } from '../../src/domain/types';

const S = '2027';
let n = 0;
const te = (kind: TreeEventKind, at: number, o: Partial<TreeEvent> = {}): TreeEvent =>
  ({ id: `e${++n}`, treeId: 't1', season: S, kind, at, by: 'sam', role: 'operator', ...o });
const ke = (o: Partial<TankEvent>): TankEvent =>
  ({ id: `k${++n}`, tankId: 'tank', season: S, kind: 'collect', at: 1, by: 'sam', role: 'operator', ...o });
const tree = (id: string, o: Partial<Tree> = {}): Tree =>
  ({ id, kind: 'tree', name: id, species: 'Bigleaf', lat: 0, lon: 0, tapPlan: 'yes', notes: '', ...o });

describe('deriveTreeStatus', () => {
  it('is untapped with no events', () => expect(deriveTreeStatus([], S)).toBe('untapped'));
  it('tap gives tapped', () => expect(deriveTreeStatus([te('tap', 1)], S)).toBe('tapped'));
  it('pause then resume returns to tapped', () => {
    expect(deriveTreeStatus([te('tap', 1), te('pause', 2)], S)).toBe('paused');
    expect(deriveTreeStatus([te('tap', 1), te('pause', 2), te('resume', 3)], S)).toBe('tapped');
  });
  it('remove wins, even over a later tap', () =>
    expect(deriveTreeStatus([te('tap', 1), te('remove', 2), te('tap', 3)], S)).toBe('removed'));
  it('ignores other seasons', () =>
    expect(deriveTreeStatus([te('tap', 1, { season: '2026' })], S)).toBe('untapped'));
  it('counts a duplicate id once', () => {
    const p = te('pause', 2);
    expect(deriveTreeStatus([te('tap', 1), p, { ...p }, te('resume', 3)], S)).toBe('tapped');
  });
  it('orders equal "at" by serverAt, not input order', () => {
    const a = te('pause', 5, { serverAt: 20 });
    const b = te('resume', 5, { serverAt: 10 });
    expect(deriveTreeStatus([te('tap', 1), a, b], S)).toBe('paused');
    expect(deriveTreeStatus([te('tap', 1), b, a], S)).toBe('paused');
  });
  it('pause before any tap leaves the tree untapped', () =>
    expect(deriveTreeStatus([te('pause', 1)], S)).toBe('untapped'));
  it('notes, checks and problems do not change status', () =>
    expect(deriveTreeStatus([te('tap', 1), te('note', 2), te('check', 3), te('problem', 4)], S)).toBe('tapped'));
});

describe('seasonTotals', () => {
  const trees = [
    tree('a'), tree('b'), tree('c', { tapPlan: 'maybe' }), tree('r', { kind: 'reference' }),
    tree('x', { kind: 'task' }),
  ];
  it('plannedTotal counts only tree + yes; plannedTapped counts those currently tapped', () => {
    const ev = [te('tap', 1, { treeId: 'a' }), te('tap', 1, { treeId: 'c' }), te('tap', 1, { treeId: 'r' })];
    const t = seasonTotals(trees, ev, [], S);
    expect(t.plannedTotal).toBe(2);
    expect(t.plannedTapped).toBe(1);
  });
  it('gallonsByTank sums only collect; gallonsByLine only collects carrying a lineId', () => {
    const t = seasonTotals(trees, [], [
      ke({ gallons: 10, lineId: 'A' }), ke({ gallons: 5 }), ke({ kind: 'check', gallons: 99 }),
      ke({ gallons: 7, tankId: 't2', lineId: 'A' }), ke({ gallons: 100, season: '2026' }),
    ], S);
    expect(t.gallonsTotal).toBe(22);
    expect(t.gallonsByTank).toEqual({ tank: 15, t2: 7 });
    expect(t.gallonsByLine).toEqual({ A: 17 });
  });
  it('counts a duplicate collect once', () => {
    const c = ke({ gallons: 10 });
    expect(seasonTotals(trees, [], [c, { ...c }], S).gallonsTotal).toBe(10);
  });
  it('lists problems from this season and reports the latest visit', () => {
    const p = te('problem', 50); const q = ke({ kind: 'problem', at: 60 });
    const t = seasonTotals(trees, [te('tap', 10, { treeId: 'a' }), p], [q, ke({ at: 70, season: '2026' })], S);
    expect(t.openProblems.map((e) => e.id).sort()).toEqual([p.id, q.id].sort());
    expect(t.lastVisitAt).toBe(60);
  });
  it('a note does not move the latest visit', () => {
    const t = seasonTotals(trees, [te('check', 10, { treeId: 'a' }), te('note', 99, { treeId: 'a' })], [], S);
    expect(t.lastVisitAt).toBe(10);
  });
  it('has no lastVisitAt when there are no events', () =>
    expect(seasonTotals(trees, [], [], S).lastVisitAt).toBeUndefined());
});
