import { describe, expect, it } from 'vitest';
import { bearingDeg, declination, dirWord, headingFromAbsolute, normDeg, turnTo, turnWords } from '../../src/domain/compass';

describe('compass maths', () => {
  it('names the 16 points and wraps', () => {
    expect(dirWord(0)).toBe('N'); expect(dirWord(359)).toBe('N'); expect(dirWord(90)).toBe('E'); expect(dirWord(225)).toBe('SW'); expect(dirWord(-90)).toBe('W');
    expect(normDeg(-10)).toBe(350);
  });
  it('bearings between points: due east, due north, south-west', () => {
    expect(Math.round(bearingDeg({ lat: 44, lon: -121 }, { lat: 45, lon: -121 }))).toBe(0);
    expect(Math.round(bearingDeg({ lat: 44, lon: -121 }, { lat: 44, lon: -120 }))).toBe(90);
    expect(Math.round(bearingDeg({ lat: 44, lon: -121 }, { lat: 43.5, lon: -121.5 }))).toBe(216); // south-west: worked out by hand with atan2, not by the code under test
    const sw = bearingDeg({ lat: 44, lon: -121 }, { lat: 43.9, lon: -121.1 });
    expect(sw).toBeGreaterThan(180); expect(sw).toBeLessThan(270);
  });
  it('turns the short way and says it in words', () => {
    expect(turnTo(350, 10)).toBe(20); expect(turnTo(10, 350)).toBe(-20); expect(turnTo(0, 180)).toBe(-180);
    expect(turnWords(5)).toBe('Straight ahead'); expect(turnWords(40)).toBe('Turn right 40°'); expect(turnWords(-95)).toBe('Turn left 95°'); expect(turnWords(175)).toBe('Turn around');
  });
  it('flat phones: the top points where alpha says; a phone turned east reads 90', () => {
    expect(Math.round(headingFromAbsolute(0, 0, 0))).toBe(0);
    expect(Math.round(headingFromAbsolute(270, 0, 0))).toBe(90);
    expect(Math.round(headingFromAbsolute(90, 0, 0))).toBe(270);
  });
  it("declination matches NOAA's published WMM2025 test values", () => {
    const at = (y: number): number => Date.UTC(2025, 0, 1) + (y - 2025) * 31556952e3;
    for (const [y, h, la, lo, want] of [[2025, 28, 89, -121, -99.77], [2025, 65, 43, 93, 0.5], [2025, 18, 0, 21, 1.29], [2025.5, 6, -36, -137, 20.28]] as const) {
      expect(Math.abs(declination(la, lo, h, at(y))! - want)).toBeLessThan(0.1);
    }
  });
  it('declination in Oregon is east by roughly 14 degrees, and bad input is null', () => {
    const d = declination(44.1, -121.5, 0.3, Date.UTC(2026, 11, 17))!;
    expect(d).toBeGreaterThan(13); expect(d).toBeLessThan(16);
    expect(declination(95, 0)).toBeNull();
  });
});
