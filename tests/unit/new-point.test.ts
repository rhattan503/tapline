import { describe, it, expect } from 'vitest';
import { heightCheck, averageFixes, buildPoint, nextPointName } from '../../src/domain/newPoint';

const here = { lat: 44.1, lon: -121.5, accuracyM: 5 };
describe('new point from a GPS fix', () => {
  it('names the next point so no two share a name', () => {
    expect(nextPointName([])).toBe('Point 1');
    expect(nextPointName([{ name: 'Point 1' }, { name: ' point 2 ' }])).toBe('Point 3');
  });
  it('refuses with no fix, a bad trunk width, a bad plan and long text', () => {
    expect(buildPoint({}, undefined, 'a', [])).toHaveProperty('error');
    expect(buildPoint({ dbh: '0' }, here, 'a', [])).toHaveProperty('error');
    expect(buildPoint({ dbh: '1.25' }, here, 'a', [])).toHaveProperty('error');
    expect(buildPoint({ tapPlan: 'sure' }, here, 'a', [])).toHaveProperty('error');
    expect(buildPoint({ name: 'x'.repeat(61) }, here, 'a', [])).toHaveProperty('error');
    expect(buildPoint({ notes: 'x'.repeat(501) }, here, 'a', [])).toHaveProperty('error');
  });
  it('builds a tree with the defaults an imported one has, and no elevation when the phone gives none', () => {
    const r = buildPoint({}, here, 'id1', []);
    expect(r).toEqual({ tree: { id: 'id1', kind: 'tree', name: 'Point 1', species: 'Big leaf maple', lat: 44.1, lon: -121.5, tapPlan: 'maybe', notes: '', accM: 5 } });
  });
  it('takes a typed elevation in feet over the GPS height, and records how sure the GPS was', () => {
    const r = buildPoint({ eleFt: '2600' }, { ...here, altM: 700, altAccM: 9 }, 'id', []);
    expect(r).toMatchObject({ tree: { eleM: 792, accM: 5 } });
    expect((r as unknown as { tree: Record<string, unknown> }).tree).not.toHaveProperty('altAccM');
    const g = buildPoint({}, { ...here, altM: 700.4, altAccM: 9 }, 'id', []);
    expect(g).toMatchObject({ tree: { eleM: 700, altAccM: 9 } });
    expect(buildPoint({ eleFt: '26 00' }, here, 'id', [])).toHaveProperty('error');
  });
});

describe('weak fixes', () => {
  it('refuses a spot no better than 50 m', () => {
    expect(buildPoint({}, { lat: 44.1, lon: -121.5, accuracyM: 80 }, 'a', [])).toHaveProperty('error');
    expect(buildPoint({}, { lat: 44.1, lon: -121.5, accuracyM: 50 }, 'a', [])).toHaveProperty('tree');
  });
});

describe('averaging readings', () => {
  const r = (lat: number, acc: number, alt?: number) => ({ lat, lon: -121.5, accuracyM: acc, ...(alt !== undefined ? { altM: alt, altAccM: acc * 2 } : {}) });
  it('trusts the sure readings and drops the worst half', () => {
    const out = averageFixes([r(44.1000, 3, 800), r(44.1001, 3, 804), r(44.1100, 40, 900), r(44.1200, 60, 950)])!;
    expect(out.lat).toBeGreaterThan(44.1);
    expect(out.lat).toBeLessThan(44.1002);
    expect(out.altM!).toBeGreaterThan(799);
    expect(out.altM!).toBeLessThan(805);
    expect(out.accuracyM).toBe(3);
  });
  it('gives nothing for no usable reading and no height when none had one', () => {
    expect(averageFixes([])).toBeUndefined();
    expect(averageFixes([{ lat: NaN, lon: 1, accuracyM: 3 }])).toBeUndefined();
    expect(averageFixes([r(44.1, 4), r(44.1, 5)])!.altM).toBeUndefined();
  });
});

import { renderAddPoint } from '../../src/ui/field/map';
describe('the capture bar', () => {
  const base = { trees: [], lines: [], status: {}, layer: 'satellite', here: { lat: 44.1, lon: -121.5, accuracyM: 5 } } as never;
  const add = (secs: number) => renderAddPoint({ ...(base as object), add: { open: true, suggested: 'Point 1', readings: 4, secs, goal: 20 } } as never);
  it('fills as time passes, says to stand still, and lets you save sooner', () => {
    const html = add(7);
    expect(html).toContain('<progress max="20" value="7" aria-hidden="true">');
    expect(html).toContain('Capturing: 7 of 20 seconds. Stand still.');
    expect(html).toContain('Save now');
    expect(html).not.toContain('Steady. Ready to save.');
  });
  it('announces only the finish', () => {
    const html = add(20);
    expect(html).toContain('role="status">Steady. Ready to save.');
    expect(html).toContain('Save this point');
    expect(add(3)).not.toContain('role="status"');
  });
  it('shows no bar until there is a fix', () => {
    expect(renderAddPoint({ trees: [], lines: [], status: {}, layer: 'satellite', add: { open: true, suggested: 'Point 1' } } as never)).not.toContain('<progress');
  });
});

describe('height check against the trees around it', () => {
  const tree = (lat: number, ele: number) => ({ kind: 'tree' as const, lat, lon: -121.5, eleM: ele });
  const spot = { lat: 44.1, lon: -121.5, eleM: 800 };
  it('passes a height that fits its neighbours, slope allowed', () => {
    expect(heightCheck(spot, [tree(44.1003, 790), tree(44.1004, 812), tree(44.1005, 805)])).toBeUndefined();
    expect(heightCheck(spot, [tree(44.1004, 830)])).toBeUndefined(); // 30 m in 44 m is a steep but real slope
  });
  it('flags a height that every near neighbour disagrees with, and says how far', () => {
    const w = heightCheck(spot, [tree(44.1003, 740), tree(44.1004, 742), tree(44.1005, 738)])!;
    expect(w).toMatch(/about 19\d ft higher than the 3 trees/);
  });
  it('stays quiet with no neighbours, far neighbours, no height, or one odd neighbour among agreeing ones', () => {
    expect(heightCheck(spot, [])).toBeUndefined();
    expect(heightCheck(spot, [tree(44.12, 500)])).toBeUndefined();
    expect(heightCheck({ lat: 44.1, lon: -121.5 }, [tree(44.1003, 500)])).toBeUndefined();
    expect(heightCheck(spot, [tree(44.1003, 795), tree(44.1004, 700), tree(44.1005, 801)])).toBeUndefined();
  });
});

import { compressToTarget, dataUrlBytes, TARGET_BYTES } from '../../src/domain/photo';
describe('picture compression', () => {
  // A fake encoder: size grows with the square of the edge and with quality, like a real JPEG roughly does.
  const url = (bytes: number): string => 'data:image/jpeg;base64,' + 'A'.repeat(Math.ceil((bytes * 4) / 3));
  const encoder = (scale: number) => { const calls: [number, number][] = []; return { calls, fn: (edge: number, q: number) => { calls.push([edge, q]); return url(Math.round(scale * edge * edge * q)); } }; };
  it('keeps the biggest size and the best quality that fits the target', async () => {
    const e = encoder(0.12); // 1280 px: 0.12 * 1280^2 * q = 196608 q -> q <= 0.76 to fit 150 KB
    const out = await compressToTarget(e.fn);
    expect(dataUrlBytes(out)).toBeLessThanOrEqual(TARGET_BYTES);
    expect(dataUrlBytes(out)).toBeGreaterThan(TARGET_BYTES * 0.9);
    expect(new Set(e.calls.map(([edge]) => edge))).toEqual(new Set([1280]));
  });
  it('returns the first try when a small picture already fits', async () => {
    const e = encoder(0.01);
    await compressToTarget(e.fn);
    expect(e.calls).toEqual([[1280, 0.85]]);
  });
  it('goes smaller only when the lowest acceptable quality is still too big', async () => {
    const e = encoder(0.5); // 1280 px at q 0.5 is ~400 KB: too big; 800 px at 0.5 is 160 KB: still too big; 640 px fits
    const out = await compressToTarget(e.fn);
    expect(dataUrlBytes(out)).toBeLessThanOrEqual(TARGET_BYTES);
    expect(e.calls.some(([edge]) => edge === 640)).toBe(true);
  });
  it('gives a plain error when nothing fits the shared limit', async () => {
    await expect(compressToTarget(() => url(2_000_000))).rejects.toThrow('too big');
  });
});
