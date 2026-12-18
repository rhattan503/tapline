// NWS forecast fetch with a saved fallback. Guarantee: only api.weather.gov is contacted; the
// request carries no custom headers beyond Accept; a failure falls back to the saved forecast
// (stale after 36 h); the hourly forecast only adds hours below freezing and its failure is ignored and only a first run with nothing saved reports an error.
// Copyright (c) Brass & Ember.
import { parseNwsDaily, parseNwsFreezeHours, withFreezeHours, type DayForecast } from '../domain/outlook';

export interface SavedForecast { days: DayForecast[]; fetchedAt: number }
export interface ForecastCache { load(): Promise<SavedForecast | null>; save(v: SavedForecast): Promise<void> }
export interface ForecastDeps {
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
  cache: ForecastCache;
  now?: () => number;
}

const NWS = 'https://api.weather.gov/';
const STALE_AFTER_MS = 36 * 3600_000;
const HEADERS = { Accept: 'application/geo+json' };
const TIMEOUT_MS = 10_000; // weak signal in the woods must end in the saved forecast, not a hang
const NO_FORECAST = 'No forecast yet. Connect to the internet once and Tapline will fetch it.';

async function getJson(f: NonNullable<ForecastDeps['fetch']>, url: string): Promise<any> {
  if (!url.startsWith(NWS)) throw new Error('Unexpected forecast address.');
  const res = await f(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Forecast service answered ${res.status}.`);
  return res.json();
}

export async function fetchForecast(
  lat: number, lon: number, deps: ForecastDeps,
): Promise<SavedForecast & { stale: boolean }> {
  const f = deps.fetch ?? ((u: string, i?: RequestInit) => fetch(u, i));
  const now = (deps.now ?? Date.now)();
  try {
    const point = await getJson(f, `${NWS}points/${lat},${lon}`);
    const url = point?.properties?.forecast;
    const body = await getJson(f, typeof url === 'string' ? url : '');
    let days = parseNwsDaily(Array.isArray(body?.properties?.periods) ? body.properties.periods : []);
    // Hours below freezing come from the hourly forecast; if that one fails the daily forecast still stands.
    try {
      const hUrl = point?.properties?.forecastHourly;
      const hourly = await getJson(f, typeof hUrl === 'string' ? hUrl : '');
      days = withFreezeHours(days, parseNwsFreezeHours(Array.isArray(hourly?.properties?.periods) ? hourly.properties.periods : []));
    } catch { /* no hours shown */ }
    if (!days.length) throw new Error('The forecast came back empty.');
    const fresh = { days, fetchedAt: now };
    await deps.cache.save(fresh);
    return { ...fresh, stale: false };
  } catch {
    const saved = await deps.cache.load();
    if (!saved) throw new Error(NO_FORECAST);
    return { ...saved, stale: now - saved.fetchedAt > STALE_AFTER_MS };
  }
}
