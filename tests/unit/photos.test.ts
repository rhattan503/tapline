// Tests for photo sizing, the size check and linking photos to waypoints (pure).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseGpx } from '../../src/domain/gaia';
import {
  dataUrlBytes, fitWithin, isPhotoData, linkPhotos, MAX_BYTES, MAX_EDGE, PHOTO_PREFIX,
} from '../../src/domain/photo';

const { waypoints } = parseGpx(readFileSync('tests/fixtures/points.gpx', 'utf8'));
const timed = waypoints.filter((w) => w.time).map((w) => ({ id: `${w.name}@${w.lat}`, time: w.time, lat: w.lat, lon: w.lon }));
const at = (iso: string, plusSec = 0) => new Date(Date.parse(iso) + plusSec * 1000);

describe('fitWithin', () => {
  it('shrinks a 4000px photo to a 1280 long edge, keeping the shape', () => {
    expect(fitWithin(4000, 3000)).toEqual({ w: MAX_EDGE, h: 960 });
    expect(fitWithin(3000, 4000)).toEqual({ w: 960, h: MAX_EDGE });
  });
  it('never enlarges a small photo', () => {
    expect(fitWithin(800, 600)).toEqual({ w: 800, h: 600 });
  });
  it('never returns a zero side', () => {
    expect(fitWithin(10000, 1)).toEqual({ w: MAX_EDGE, h: 1 });
  });
});

describe('isPhotoData and dataUrlBytes', () => {
  const small = `${PHOTO_PREFIX}${Buffer.alloc(300).toString('base64')}`;
  it('accepts a small JPEG data URL and counts its real bytes', () => {
    expect(isPhotoData(small)).toBe(true);
    expect(dataUrlBytes(small)).toBe(300);
  });
  it('rejects anything that is not a JPEG data URL', () => {
    expect(isPhotoData('data:image/png;base64,AAAA')).toBe(false);
    expect(isPhotoData('data:text/html;base64,AAAA')).toBe(false);
    expect(isPhotoData('https://example.com/a.jpg')).toBe(false);
    expect(isPhotoData('')).toBe(false);
  });
  it('rejects text that could break out of an attribute', () => {
    expect(isPhotoData(`${PHOTO_PREFIX}AAAA"onerror="x`)).toBe(false);
    expect(isPhotoData(`${PHOTO_PREFIX}AAAA<script>`)).toBe(false);
    expect(isPhotoData(`${PHOTO_PREFIX}AA AA`)).toBe(false);
  });
  it('rejects a photo over the size limit and takes one just under it', () => {
    const over = `${PHOTO_PREFIX}${Buffer.alloc(MAX_BYTES + 1).toString('base64')}`;
    const under = `${PHOTO_PREFIX}${Buffer.alloc(MAX_BYTES).toString('base64')}`;
    expect(isPhotoData(over)).toBe(false);
    expect(isPhotoData(under)).toBe(true);
  });
});

describe('linkPhotos', () => {
  it('has real timed waypoints to test against', () => {
    expect(timed.length).toBeGreaterThan(30);
  });
  it('links a photo taken a minute after a waypoint to that waypoint', () => {
    const w = timed[0]!;
    expect(linkPhotos([{ id: 'p1', takenAt: at(w.time!, 60) }], timed)).toEqual({ p1: w.id });
  });
  it('links every photo taken within 5 minutes of its waypoint', () => {
    const photos = timed.map((w, i) => ({ id: `p${i}`, takenAt: at(w.time!, 120) }));
    const out = linkPhotos(photos, timed);
    // a neighbour taken inside the same window may win on time, but each photo must land within 5 minutes
    for (const p of photos) {
      const got = timed.find((w) => w.id === out[p.id])!;
      expect(Math.abs(p.takenAt.getTime() - Date.parse(got.time!))).toBeLessThanOrEqual(5 * 60_000);
    }
    expect(Object.keys(out)).toHaveLength(photos.length);
  });
  it('leaves a photo unlinked when no waypoint is within 5 minutes', () => {
    const w = timed[0]!;
    expect(linkPhotos([{ id: 'p1', takenAt: at(w.time!, 3600) }], [w])).toEqual({});
    expect(linkPhotos([{ id: 'p1', takenAt: at(w.time!, 301) }], [w])).toEqual({});
    expect(linkPhotos([{ id: 'p1', takenAt: at(w.time!, 299) }], [w])).toEqual({ p1: w.id });
  });
  it('picks the nearer in time when two waypoints are both inside the window', () => {
    const a = { id: 'a', time: '2026-09-16T21:00:00Z', lat: 44.1, lon: -121.5 };
    const b = { id: 'b', time: '2026-09-16T21:03:00Z', lat: 44.2, lon: -121.6 };
    expect(linkPhotos([{ id: 'p', takenAt: at(a.time, 150) }], [a, b])).toEqual({ p: 'b' });
    expect(linkPhotos([{ id: 'p', takenAt: at(a.time, 20) }], [a, b])).toEqual({ p: 'a' });
  });
  it('prefers the waypoint within 15 m when the photo has GPS, even if another is closer in time', () => {
    const near = { id: 'near', time: '2026-09-16T21:04:00Z', lat: 44.13, lon: -121.537 };
    const timeMatch = { id: 'timeMatch', time: '2026-09-16T21:00:10Z', lat: 44.14, lon: -121.55 };
    const photo = { id: 'p', takenAt: at('2026-09-16T21:00:00Z'), lat: 44.13005, lon: -121.537 }; // about 5 m away
    expect(linkPhotos([photo], [near, timeMatch])).toEqual({ p: 'near' });
  });
  it('falls back to time when GPS is farther than 15 m from every waypoint', () => {
    const w = { id: 'w', time: '2026-09-16T21:00:00Z', lat: 44.13, lon: -121.537 };
    const photo = { id: 'p', takenAt: at(w.time, 30), lat: 44.131, lon: -121.537 }; // about 110 m away
    expect(linkPhotos([photo], [w])).toEqual({ p: 'w' });
  });
  it('uses GPS alone for a waypoint with no time', () => {
    const w = { id: 'w', lat: 44.13, lon: -121.537 };
    expect(linkPhotos([{ id: 'p', takenAt: new Date(0), lat: 44.13, lon: -121.537 }], [w])).toEqual({ p: 'w' });
    expect(linkPhotos([{ id: 'p', takenAt: new Date(0) }], [w])).toEqual({});
  });
  it('ignores a photo with a broken date', () => {
    expect(linkPhotos([{ id: 'p', takenAt: new Date('nope') }], timed)).toEqual({});
  });
});
