import { describe, expect, it } from 'vitest';
import { readPhotoFix } from '../../src/domain/exif';
import { nearestTree } from '../../src/domain/photo';
import { jpegWithGps } from '../helpers/jpeg';
import { DISMISS_DAYS, installMode, menuInstallMode, isIosSafari, renderInstallBanner } from '../../src/domain/install';

describe('reading a photo\'s position', () => {
  it('reads the GPS position and the time', () => {
    const fix = readPhotoFix(jpegWithGps(44.12996, 121.53555))!;
    expect(fix.lat).toBeCloseTo(44.12996, 4);
    expect(fix.lon).toBeCloseTo(-121.53555, 4); // W makes it negative
    expect(fix.takenAt).toBe('2026-08-16T10:32:46');
  });
  it('gives nothing for a picture with no EXIF, a short file or junk', () => {
    expect(readPhotoFix(Uint8Array.from([0xff, 0xd8, 0xff, 0xda, 0, 2, 0, 0, 0, 0, 0, 0]))).toBeUndefined();
    expect(readPhotoFix(Uint8Array.from([1, 2, 3]))).toBeUndefined();
    expect(readPhotoFix(jpegWithGps(45, 122).slice(0, 40))).toBeUndefined();
  });
  it('treats 0,0 as no position', () => {
    expect(readPhotoFix(jpegWithGps(0, 0))).toBeUndefined();
  });
});

describe('the nearest tree', () => {
  const trees = [{ id: 'a', lat: 44.1, lon: -121.5 }, { id: 'b', lat: 44.10005, lon: -121.5 }];
  it('picks the closest within 25 m', () => {
    expect(nearestTree({ lat: 44.10004, lon: -121.5 }, trees)?.id).toBe('b');
  });
  it('picks none when every tree is farther than 25 m', () => {
    expect(nearestTree({ lat: 44.101, lon: -121.5 }, trees)).toBeUndefined();
  });
});

describe('the install banner', () => {
  const base = { standalone: false, hasPrompt: false, iosSafari: false, now: 1_000_000_000_000 };
  it('stays away once installed, and when the browser cannot install', () => {
    expect(installMode({ ...base, hasPrompt: true, standalone: true })).toBeUndefined();
    expect(installMode(base)).toBeUndefined();
  });
  it('offers the prompt, or the Share steps on iPhone Safari', () => {
    expect(installMode({ ...base, hasPrompt: true })).toBe('prompt');
    expect(installMode({ ...base, iosSafari: true })).toBe('ios');
  });
  it('rests for 30 days after Not now, then asks again', () => {
    const at = base.now - 29 * 86_400_000;
    expect(installMode({ ...base, hasPrompt: true, dismissedAt: at })).toBeUndefined();
    expect(installMode({ ...base, hasPrompt: true, dismissedAt: base.now - (DISMISS_DAYS + 1) * 86_400_000 })).toBe('prompt');
  });
  it('keeps the account menu item after Not now, but not once installed', () => {
    const e = { ...base, hasPrompt: true, dismissedAt: base.now - 1000 };
    expect(installMode(e)).toBeUndefined();
    expect(menuInstallMode(e)).toBe('prompt');
    expect(menuInstallMode({ ...e, standalone: true })).toBeUndefined();
  });
  it('knows an iPad that says it is a Mac', () => {
    expect(isIosSafari('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit Version/18.0 Safari/605.1.15', 5)).toBe(true);
    expect(isIosSafari('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit Version/18.0 Safari/605.1.15', 0)).toBe(false);
  });
  it('knows iPhone Safari from iPhone Chrome', () => {
    expect(isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit Version/18.0 Mobile Safari/604.1')).toBe(true);
    expect(isIosSafari('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) AppleWebKit CriOS/130 Mobile Safari/604.1')).toBe(false);
  });
  it('has a Not now button always and an Install button only with a prompt', () => {
    expect(renderInstallBanner('prompt')).toContain('data-install="go"');
    expect(renderInstallBanner('ios')).not.toContain('data-install="go"');
    expect(renderInstallBanner('ios')).toContain('Add to Home Screen');
    expect(renderInstallBanner('ios')).toContain('data-install="no"');
  });
});

import { forecastSourceNote } from '../../src/ui/field/outlook';
describe('the forecast source note', () => {
  it('names NWS, links the exact forecast page and says it is not a station reading', () => {
    const html = forecastSourceNote({ lat: 44.1301, lon: -121.5356 });
    expect(html).toContain('href="https://forecast.weather.gov/MapClick.php?lat=44.13&amp;lon=-121.54"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('not a reading from a weather station');
  });
  it('says nothing when the place is unknown', () => {
    expect(forecastSourceNote(undefined)).toBe('');
  });
});
