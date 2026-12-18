import { describe, expect, it } from 'vitest';
import { brixToBaume, cToF, finishTemp, fToC, reverseOsmosis, sapPerSyrup, seasonEstimate, tapsForTree } from '../../src/domain/calc';

describe('calculators', () => {
  it('Rule of 86', () => { expect(sapPerSyrup(2)).toBe(43); expect(sapPerSyrup(0)).toBeNull(); expect(sapPerSyrup(2, 88.2)).toBeCloseTo(44.1); });
  it('season estimate', () => {
    expect(seasonEstimate(100, 10, 2)).toEqual({ sapGal: 1000, syrupGal: 23.3, ratio: 43, bottles8oz: 372 });
    expect(seasonEstimate('', 10, 2)).toBeNull();
    expect(seasonEstimate(10, 10, 0)).toBeNull();
    expect(seasonEstimate(-1, 10, 2)).toBeNull();
  });
  it('taps by width and health', () => {
    expect(tapsForTree(6)?.taps).toBe(0); expect(tapsForTree(8)?.taps).toBe(1);
    expect(tapsForTree(12)?.taps).toBe(1);
    expect(tapsForTree(20)?.taps).toBe(2);
    expect(tapsForTree(30)?.taps).toBe(3);
    expect(tapsForTree(30, 'fair')?.taps).toBe(1);
    expect(tapsForTree(30, 'poor')?.taps).toBe(0);
    expect(tapsForTree('x')).toBeNull();
  });
  it('temperatures', () => { expect(fToC(212)).toBe(100); expect(cToF(0)).toBe(32); expect(finishTemp(212)).toBe(219); expect(finishTemp(5)).toBeNull(); });
  it('Brix to Baumé matches the 66 Brix syrup standard (about 36 Baumé)', () => {
    const r = brixToBaume(66)!; expect(r.baume).toBeGreaterThan(35.5); expect(r.baume).toBeLessThan(36.5); expect(brixToBaume(-1)).toBeNull();
  });
  it('reverse osmosis', () => {
    expect(reverseOsmosis(100, 2, 8)).toEqual({ concentrateGal: 25, waterRemovedGal: 75, savedPct: 75, syrupGal: 2.3 });
    expect(reverseOsmosis(100, 8, 2)).toBeNull();
  });
});
