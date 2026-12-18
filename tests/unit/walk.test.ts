import { describe, it, expect } from 'vitest';
import { emptyWalk, readWalk, saveWalk, stepWalk, WALK_MAX, type WalkState } from '../../src/domain/walk';

const fix = (lat: number, accuracyM = 5) => ({ lat, lon: -121.5, accuracyM });
const run = (s: WalkState, steps: [number, number, number?][]): WalkState => steps.reduce((st, [lat, at, acc]) => stepWalk(st, fix(lat, acc), at).state, s);

describe('walk filter', () => {
  it('keeps the first steady fix, ignores one that is too close or too unsteady', () => {
    const s = run(emptyWalk(), [[44.1, 1000], [44.1, 2000], [44.10002, 3000], [44.1002, 4000, 80]]);
    expect(s.pts).toHaveLength(1);
  });
  it('drops a single jump no walker could make and carries on from the last good point', () => {
    const s = run(emptyWalk(), [[44.1, 1000], [44.1002, 6000], [44.103, 7000], [44.1006, 17000]]);
    expect(s.pts.map((p) => p.lat)).toEqual([44.1, 44.1002, 44.1006]);
  });
  it('a bad first point is replaced when the next two fixes agree on another place', () => {
    const s = run(emptyWalk(), [[44.2, 1000], [44.1, 3000], [44.10001, 5000]]);
    expect(s.pts.map((p) => p.lat)).toEqual([44.10001]);
  });
  it('a sustained move (signal back after a tunnel) is trusted once two fixes agree, and the points before it stay', () => {
    const s = run(emptyWalk(), [[44.1, 1000], [44.1003, 20_000], [44.11, 22_000], [44.11001, 24_000]]);
    expect(s.pts.map((p) => p.lat)).toEqual([44.1, 44.1003, 44.11001]);
  });
  it('two glitches in different places never agree', () => {
    const s = run(emptyWalk(), [[44.1, 1000], [44.15, 3000], [44.2, 5000], [44.1003, 20_000]]);
    expect(s.pts.map((p) => p.lat)).toEqual([44.1, 44.1003]);
  });
  it('a pending jump is forgotten after 30 seconds, so a late fix near it is only a new pending one', () => {
    const s = run(emptyWalk(), [[44.1, 1000], [44.11, 3000], [44.11001, 40_000]]);
    expect(s.pts.map((p) => p.lat)).toEqual([44.1]);
  });
  it('stops at the longest line and says so', () => {
    const full: WalkState = { pts: Array.from({ length: WALK_MAX }, (_, i) => ({ lat: 44 + i * 1e-5, lon: -121.5 })), lastAt: 1 };
    const r = stepWalk(full, fix(45), 10);
    expect(r.full).toBe(true);
    expect(r.state.pts).toHaveLength(WALK_MAX);
  });
});

describe('saved walk', () => {
  const mem = () => { const m = new Map<string, string>(); return { m, setItem: (k: string, v: string) => void m.set(k, v), getItem: (k: string) => m.get(k) ?? null }; };
  it('round-trips, expires after 12 hours, and ignores junk', () => {
    const st = mem();
    saveWalk(st, [{ lat: 44.1, lon: -121.5 }, { lat: 44.2, lon: -121.5 }], 1_000_000, 'u1');
    expect(readWalk(st, 1_000_000 + 3_600_000, 'u1')).toHaveLength(2);
    expect(readWalk(st, 1_000_000 + 3_600_000, 'u2')).toEqual([]);
    expect(readWalk(st, 1_000_000 + 13 * 3_600_000, 'u1')).toEqual([]);
    st.m.set('tapline.walk', 'not json');
    expect(readWalk(st, 1, 'u1')).toEqual([]);
    st.m.set('tapline.walk', JSON.stringify({ at: 5, uid: 'u1', pts: [{ lat: 'x', lon: 1 }, { lat: 91, lon: 0 }, { lat: 44, lon: -121 }] }));
    expect(readWalk(st, 6, 'u1')).toEqual([{ lat: 44, lon: -121 }]);
  });
  it('a full or blocked store never throws', () => {
    expect(() => saveWalk({ setItem: () => { throw new Error('full'); } }, [{ lat: 1, lon: 1 }], 1, 'u1')).not.toThrow();
  });
});
