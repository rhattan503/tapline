import { afterEach, describe, expect, it } from 'vitest';
import { distanceWords } from '../../src/domain/geo';
import { freezeWords, heightWords, lengthWords, setUnits, tempWords, typedHeightToMetres, widthWords, parseUnits } from '../../src/domain/units';

afterEach(() => setUnits('imperial'));

describe('units', () => {
  it('defaults to imperial and only metric switches', () => {
    expect(parseUnits(null)).toBe('imperial');
    expect(parseUnits('nonsense')).toBe('imperial');
    expect(parseUnits('metric')).toBe('metric');
  });
  it('shows distance in feet and miles, or metres and kilometres', () => {
    expect(distanceWords(30)).toBe('98 ft');
    expect(lengthWords(1000)).toBe('0.6 mi');
    setUnits('metric');
    expect(distanceWords(30)).toBe('30 m');
    expect(lengthWords(1600)).toBe('1.6 km');
  });
  it('shows heights, temperatures and the freezing line in the chosen unit', () => {
    expect(heightWords(100)).toBe('328 ft');
    expect(tempWords(32)).toBe('32°F');
    expect(freezeWords()).toBe('32°');
    setUnits('metric');
    expect(heightWords(100)).toBe('100 m');
    expect(tempWords(32)).toBe('0°C');
    expect(tempWords(23, true)).toBe('-5°');
    expect(freezeWords()).toBe('0°');
    expect(widthWords(10)).toBe('25 cm');
  });
  it('reads a typed height in the unit in use and refuses words', () => {
    expect(typedHeightToMetres('1000')).toBeCloseTo(304.8, 1);
    expect(typedHeightToMetres('abc')).toBeUndefined();
    setUnits('metric');
    expect(typedHeightToMetres('300')).toBe(300);
  });
});

describe('volumes', () => {
  it('shows gallons or litres and converts typed litres back to gallons', async () => {
    const { volWords, volNum, volUnit } = await import('../../src/domain/units');
    expect(volWords(2.5)).toBe('2.5 gal');
    setUnits('metric');
    expect(volWords(2.5)).toBe('9.5 L');
    expect(volNum(1)).toBe(3.8);
    expect(volUnit()).toBe('litres');
  });
});
