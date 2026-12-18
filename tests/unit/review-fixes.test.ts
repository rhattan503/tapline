// Review fixes: line names and deletes survive a Gaia re-import, a big outline is thinned, a rename form never goes stale.
// Made-up points near 44.1, -121.5 only. Copyright (c) Brass & Ember.
import { describe, it, expect } from 'vitest';
import { planImport, MAX_RING_POINTS } from '../../src/domain/importPlan';
import { thinRing } from '../../src/domain/geo';
import type { Line } from '../../src/domain/types';

const track = (name: string, pts: [number, number][]) =>
  `<trk><name>${name}</name><trkseg>${pts.map(([a, b]) => `<trkpt lat="${a}" lon="${b}"/>`).join('')}</trkseg></trk>`;
const gpx = (body: string) => `<gpx version="1.1">${body}</gpx>`;
const A: [number, number][] = [[44.1, -121.5], [44.1005, -121.5], [44.101, -121.5]];
const tank = { id: 'tk', name: 'Tank', lat: 44.0995, lon: -121.5 };

describe('a Gaia re-import and the lines edited in the app', () => {
  const file = gpx(track('Upper line', A) + track('Lower line', [[44.102, -121.5], [44.1025, -121.5]]));
  const first = planImport(file, { trees: [], tanks: [tank] });
  it('first import makes both lines under their Gaia names', () => {
    expect(first.lines.map((l) => l.name)).toEqual(['Upper line', 'Lower line']);
  });
  it('keeps a name the owner changed, and its tank', () => {
    const edited: Line[] = first.lines.map((l, i) => (i === 0 ? { ...l, name: 'Hill line', tankId: 'other' } : l));
    const again = planImport(file, { trees: [], tanks: [tank], lines: edited });
    expect(again.lines.map((l) => l.name)).toEqual(['Hill line', 'Lower line']);
    expect(again.lines[0]!.tankId).toBe('other');
    expect(again.lines[0]!.route).toHaveLength(3); // the route still comes from the file
  });
  it('does not bring back a line that was deleted', () => {
    const gone: Line[] = first.lines.map((l, i) => (i === 0 ? { ...l, route: [], removed: true } : l));
    const again = planImport(file, { trees: [], tanks: [tank], lines: gone });
    expect(again.lines.map((l) => l.name)).toEqual(['Lower line']);
  });
});

describe('an oversized boundary', () => {
  const loop = (n: number): [number, number][] => {
    const pts = Array.from({ length: n }, (_, i) => [44.1 + 0.001 * Math.sin((2 * Math.PI * i) / n), -121.5 + 0.001 * Math.cos((2 * Math.PI * i) / n)] as [number, number]);
    return [...pts, pts[0]!];
  };
  it('is thinned to the most the rules allow, not refused', () => {
    const r = planImport(gpx(track('Boundary', loop(12000))), { trees: [], tanks: [] });
    expect(r.areas).toHaveLength(1);
    expect(r.areas[0]!.ring.length).toBe(MAX_RING_POINTS);
    expect(r.areas[0]!.ring[0]).toEqual({ lat: 44.1, lon: -121.5 + 0.001 });
  });
  it('leaves a ring that already fits alone', () => {
    const r = planImport(gpx(track('Boundary', loop(300))), { trees: [], tanks: [] });
    expect(r.areas[0]!.ring).toHaveLength(300);
  });
  it('thinRing spreads points evenly, keeps the first and never goes under three', () => {
    const ring = Array.from({ length: 100 }, (_, i) => i);
    expect(thinRing(ring, 10)).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90]);
    expect(thinRing(ring, 200)).toBe(ring);
    expect(thinRing(ring, 2)).toBe(ring);
  });
});
