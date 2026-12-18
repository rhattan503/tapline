// The facing arrow's maths and the photo-pin decisions. Made-up numbers and ids only.
import { describe, expect, it } from 'vitest';
import { arrowRotation, chooseHeading, facingWords, smoothDeg, worthDrawing } from '../../src/domain/heading';
import { latestPhotoId, treesWithPhotos } from '../../src/domain/pins';

describe('facingWords', () => {
  it('says the eight-point direction', () => {
    expect(facingWords(0)).toBe('Facing north');
    expect(facingWords(44)).toBe('Facing north-east');
    expect(facingWords(90)).toBe('Facing east');
    expect(facingWords(200)).toBe('Facing south');
    expect(facingWords(270)).toBe('Facing west');
    expect(facingWords(350)).toBe('Facing north');
    expect(facingWords(-45)).toBe('Facing north-west');
    expect(facingWords(405)).toBe('Facing north-east');
  });
});

describe('chooseHeading', () => {
  it('uses the GPS heading while moving, the corrected compass when still, and nothing when neither is known', () => {
    expect(chooseHeading({ gpsDeg: 90, speedMps: 1.4, compassDeg: 10, declDeg: 15 })).toBe(90);
    expect(chooseHeading({ gpsDeg: 90, speedMps: 0.2, compassDeg: 10, declDeg: 15 })).toBe(25);
    expect(chooseHeading({ speedMps: 3, compassDeg: 350, declDeg: 15 })).toBe(5); // no GPS heading: compass
    expect(chooseHeading({ gpsDeg: Number.NaN, speedMps: 3 })).toBeUndefined();
    expect(chooseHeading({})).toBeUndefined();
    expect(chooseHeading({ compassDeg: 100 })).toBe(100); // no declination known: left as read
  });
});

describe('arrowRotation and smoothing', () => {
  it('turns the short way across north, never the long way round', () => {
    expect(arrowRotation(undefined, 350)).toBe(350);
    expect(arrowRotation(350, 10)).toBe(370);
    expect(arrowRotation(370, 350)).toBe(350);
    expect(arrowRotation(10, 350)).toBe(-10);
    expect(arrowRotation(90, 90)).toBe(90);
    expect(Math.abs(arrowRotation(0, 179) - 0)).toBeLessThan(180);
  });
  it('smooths the short way round', () => {
    expect(smoothDeg(undefined, 400)).toBe(40);
    expect(smoothDeg(350, 10, 0.5)).toBeCloseTo(0, 5);
    expect(smoothDeg(10, 350, 0.5)).toBeCloseTo(0, 5);
  });
});

describe('worthDrawing', () => {
  it('draws the first heading, then only a real turn and not more often than every 250 ms', () => {
    expect(worthDrawing(undefined, 10, 0, 0)).toBe(true);
    expect(worthDrawing(10, 12, 0, 1000)).toBe(false); // too small a turn
    expect(worthDrawing(10, 40, 900, 1000)).toBe(false); // too soon
    expect(worthDrawing(10, 40, 0, 1000)).toBe(true);
    expect(worthDrawing(359, 3, 0, 1000)).toBe(false); // 4 degrees across north
    expect(worthDrawing(355, 5, 0, 1000)).toBe(true);
  });
});

const ev = (treeId: string, at: number, photoIds?: string[]) => ({ treeId, at, photoIds });
describe('photo pins', () => {
  const events = [ev('t1', 1, ['a']), ev('t1', 5, ['b', 'c']), ev('t2', 3), ev('t3', 4, []), ev('t4', 2, ['d'])];
  it('badges only trees that have a photo', () => {
    expect(treesWithPhotos(events).sort()).toEqual(['t1', 't4']);
    expect(treesWithPhotos([])).toEqual([]);
  });
  it('picks the first photo of the newest event that has one', () => {
    expect(latestPhotoId(events, 't1')).toBe('b');
    expect(latestPhotoId(events, 't4')).toBe('d');
    expect(latestPhotoId(events, 't2')).toBeUndefined();
    expect(latestPhotoId(events, 't3')).toBeUndefined();
    expect(latestPhotoId(events, 'nope')).toBeUndefined();
    expect(latestPhotoId([ev('t1', 9), ev('t1', 2, ['old'])], 't1')).toBe('old'); // a newer event without a photo does not hide it
  });
});
