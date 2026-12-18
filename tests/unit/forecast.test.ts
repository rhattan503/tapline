// Tests for fetchForecast with a fake network and an in-memory cache.
import { describe, expect, it } from 'vitest';
import { fetchForecast, type ForecastCache } from '../../src/data/weather';
import type { DayForecast } from '../../src/domain/outlook';

const HOUR = 3600_000;
const NOW = Date.UTC(2027, 1, 3, 18, 0);
const period = (date: string, isDaytime: boolean, temperature: number) => ({
  startTime: `${date}T${isDaytime ? '06' : '18'}:00:00-08:00`, isDaytime, temperature,
  probabilityOfPrecipitation: { value: null },
});
const forecastBody = { properties: { periods: [period('2027-02-03', true, 44), period('2027-02-03', false, 28), period('2027-02-04', true, 46), period('2027-02-04', false, 30)] } };

function fakeFetch(calls: { url: string; init?: RequestInit }[], failAll = false) {
  return async (url: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const u = String(url);
    calls.push({ url: u, init });
    if (failAll) throw new TypeError('offline');
    if (u.includes('/points/')) return new Response(JSON.stringify({ properties: { forecast: 'https://api.weather.gov/gridpoints/PQR/1,2/forecast' } }), { status: 200 });
    return new Response(JSON.stringify(forecastBody), { status: 200 });
  };
}
function memCache(initial?: { days: DayForecast[]; fetchedAt: number }): ForecastCache & { saved?: { days: DayForecast[]; fetchedAt: number } } {
  const c: ForecastCache & { saved?: { days: DayForecast[]; fetchedAt: number } } = {
    saved: initial,
    load: async () => c.saved ?? null,
    save: async (v) => { c.saved = v; },
  };
  return c;
}

describe('fetchForecast', () => {
  it('follows points to the forecast URL and parses days', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const cache = memCache();
    const r = await fetchForecast(44.13, -121.53, { fetch: fakeFetch(calls), cache, now: () => NOW });
    expect(calls.map((c) => c.url)).toEqual(['https://api.weather.gov/points/44.13,-121.53', 'https://api.weather.gov/gridpoints/PQR/1,2/forecast']);
    expect(r.days).toHaveLength(2);
    expect(r.days[0]).toMatchObject({ date: '2027-02-03', lowF: 28, highF: 44 });
    expect(r).toMatchObject({ fetchedAt: NOW, stale: false });
    expect(cache.saved?.fetchedAt).toBe(NOW);
  });
  it('adds hours below freezing from the hourly forecast, and still works when it fails', async () => {
    const night = Array.from({ length: 15 }, (_, i) => ({ startTime: `2027-02-${i < 6 ? '03' : '04'}T${String((18 + i) % 24).padStart(2, '0')}:00:00-08:00`, temperature: i < 8 ? 27 : 36 }));
    const mk = (hourlyOk: boolean) => async (url: string | URL | Request): Promise<Response> => {
      const u = String(url);
      if (u.includes('/points/')) return new Response(JSON.stringify({ properties: { forecast: 'https://api.weather.gov/gridpoints/PQR/1,2/forecast', forecastHourly: 'https://api.weather.gov/gridpoints/PQR/1,2/forecast/hourly' } }), { status: 200 });
      if (u.endsWith('/hourly')) return hourlyOk ? new Response(JSON.stringify({ properties: { periods: night } }), { status: 200 }) : new Response('no', { status: 500 });
      return new Response(JSON.stringify(forecastBody), { status: 200 });
    };
    const ok = await fetchForecast(44.1, -121.5, { fetch: mk(true), cache: memCache(), now: () => NOW });
    expect(ok.days.find((d) => d.date === '2027-02-04')?.freezeHours).toBe(8);
    const bad = await fetchForecast(44.1, -121.5, { fetch: mk(false), cache: memCache(), now: () => NOW });
    expect(bad.days).toHaveLength(2);
    expect(bad.days.every((d) => d.freezeHours === undefined)).toBe(true);
  });
  it('sends no custom User-Agent, only Accept', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    await fetchForecast(44.1, -121.5, { fetch: fakeFetch(calls), cache: memCache(), now: () => NOW });
    for (const c of calls) {
      const keys = Object.keys((c.init?.headers as Record<string, string>) ?? {}).map((k) => k.toLowerCase());
      expect(keys).not.toContain('user-agent');
      expect(keys.every((k) => k === 'accept')).toBe(true);
    }
  });
  it('on failure returns the saved forecast, fresh within 36 hours', async () => {
    const saved = { days: [{ date: '2027-02-03', lowF: 28, highF: 44 }], fetchedAt: NOW - 10 * HOUR };
    const r = await fetchForecast(44.1, -121.5, { fetch: fakeFetch([], true), cache: memCache(saved), now: () => NOW });
    expect(r).toEqual({ ...saved, stale: false });
  });
  it('on failure marks a saved forecast older than 36 hours stale', async () => {
    const saved = { days: [{ date: '2027-02-01', lowF: 28, highF: 44 }], fetchedAt: NOW - 37 * HOUR };
    const r = await fetchForecast(44.1, -121.5, { fetch: fakeFetch([], true), cache: memCache(saved), now: () => NOW });
    expect(r.stale).toBe(true);
    expect(r.days).toEqual(saved.days);
  });
  it('with no saved forecast and no network, throws a plain error', async () => {
    await expect(fetchForecast(44.1, -121.5, { fetch: fakeFetch([], true), cache: memCache(), now: () => NOW }))
      .rejects.toThrow(/forecast/i);
  });
  it('treats an HTTP error like a failure and falls back to the saved forecast', async () => {
    const saved = { days: [{ date: '2027-02-03', lowF: 28, highF: 44 }], fetchedAt: NOW - HOUR };
    const bad = async () => new Response('nope', { status: 503 });
    const r = await fetchForecast(44.1, -121.5, { fetch: bad, cache: memCache(saved), now: () => NOW });
    expect(r.days).toEqual(saved.days);
  });
  it('does not overwrite the saved forecast with an empty parse', async () => {
    const saved = { days: [{ date: '2027-02-03', lowF: 28, highF: 44 }], fetchedAt: NOW - HOUR };
    const cache = memCache(saved);
    const empty = async (url: string | URL | Request) => String(url).includes('/points/')
      ? new Response(JSON.stringify({ properties: { forecast: 'https://api.weather.gov/x' } }))
      : new Response(JSON.stringify({ properties: { periods: [] } }));
    const r = await fetchForecast(44.1, -121.5, { fetch: empty, cache, now: () => NOW });
    expect(cache.saved).toEqual(saved);
    expect(r.days).toEqual(saved.days);
  });
  it('never follows a forecast link that is not on api.weather.gov', async () => {
    const urls: string[] = [];
    const evil = async (url: string | URL | Request) => {
      urls.push(String(url));
      return new Response(JSON.stringify({ properties: { forecast: 'https://evil.example/steal' } }));
    };
    await expect(fetchForecast(44.1, -121.5, { fetch: evil, cache: memCache(), now: () => NOW })).rejects.toThrow(/forecast/i);
    expect(urls).toEqual(['https://api.weather.gov/points/44.1,-121.5']);
  });
});
