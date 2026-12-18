// Sap Outlook scoring. Guarantee: pure functions. The score is a rule of thumb
// (cold night, then a thaw), never a promise of sap; the UI says so.
// Copyright (c) Brass & Ember.
/** `lowIsTonight`: the night before is already past and not in the forecast, so lowF is the coming night. */
export interface DayForecast { date: string; lowF: number; highF: number; precipPct?: number; lowIsTonight?: boolean;
  /** Hours of the night before this day's thaw (6 pm to 9 am) forecast below 32 F; absent when the hourly forecast does not cover the whole night. */
  freezeHours?: number }
export type OutlookLabel = 'Good run' | 'Weak' | 'No freeze';

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** Integer 0-10: needs a freeze below 32 F overnight and a thaw above it by day. */
export function flowScore(d: DayForecast): { score: number; label: OutlookLabel } {
  const f = clamp01((32 - d.lowF) / 8);
  const t = clamp01((d.highF - 32) / 12);
  let score = Math.round(10 * Math.sqrt(f * t));
  if ((d.precipPct ?? 0) >= 70) score -= 1;
  score = Math.max(0, Math.min(10, score));
  const label: OutlookLabel = d.lowF >= 32 ? 'No freeze' : score >= 6 ? 'Good run' : 'Weak';
  return { score, label };
}

export type Trust = 'High' | 'Medium' | 'Low';
/** Days 0 to 2 are the plan; later days are a heads up and never get a firm verdict. */
export const SOLID_DAYS = 3;

/**
 * How far to trust a day's verdict. Overnight lows are good for about two days, fair to four, then guesswork.
 * A low within 3 F of freezing (29 to 35) drops it one level: a two-degree miss flips the day.
 */
export function trust(daysOut: number, lowF: number): Trust {
  const base = daysOut <= 1 ? 2 : daysOut <= 3 ? 1 : 0;
  const level = lowF >= 29 && lowF <= 35 ? Math.max(0, base - 1) : base;
  return (['Low', 'Medium', 'High'] as const)[level]!;
}

type Period = { startTime: string; isDaytime: boolean; temperature: number; pop?: number };

function asPeriod(p: unknown): Period | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as Record<string, unknown>;
  if (typeof o.startTime !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}/.test(o.startTime)) return null;
  if (typeof o.isDaytime !== 'boolean' || typeof o.temperature !== 'number') return null;
  const pop = (o.probabilityOfPrecipitation as { value?: unknown } | undefined)?.value;
  return { startTime: o.startTime, isDaytime: o.isDaytime, temperature: o.temperature, pop: typeof pop === 'number' ? pop : undefined };
}

const nextDate = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

/**
 * NWS 12-hour periods to days. A day's high is its daytime period; its low is the night
 * before (an evening night period belongs to the next date). Today's already-passed
 * overnight is not in the payload, so a day with no earlier night uses its own following night.
 */
export function parseNwsDaily(periods: unknown[]): DayForecast[] {
  const ps = periods.map(asPeriod).filter((p): p is Period => p !== null);
  const high = new Map<string, { t: number; pop?: number }>();
  const low = new Map<string, number>();
  const nightAfter = new Map<string, number>();
  for (const p of ps) {
    const date = p.startTime.slice(0, 10);
    const hour = Number(p.startTime.slice(11, 13));
    if (p.isDaytime) { high.set(date, { t: p.temperature, pop: p.pop }); continue; }
    if (hour >= 12) { low.set(nextDate(date), p.temperature); nightAfter.set(date, p.temperature); }
    else low.set(date, p.temperature);
  }
  const out: DayForecast[] = [];
  for (const [date, h] of [...high].sort(([a], [b]) => a.localeCompare(b))) {
    const before = low.get(date);
    const l = before ?? nightAfter.get(date);
    if (l === undefined) continue;
    const day: DayForecast = { date, lowF: l, highF: h.t };
    if (before === undefined) day.lowIsTonight = true;
    if (h.pop !== undefined) day.precipPct = h.pop;
    out.push(day);
  }
  return out;
}

/** Whole days from today to a forecast date (both YYYY-MM-DD), by the calendar, not by place in a list. */
export function daysOut(today: string, date: string): number {
  return Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
}

const NIGHT_START = 18; // 6 pm
const NIGHT_END = 9;    // 9 am: the thaw is on by then
const NIGHT_HOURS = 24 - NIGHT_START + NIGHT_END;
const prevDate = (iso: string) => new Date(Date.parse(`${iso}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/**
 * NWS hourly periods to "hours below 32 F" for each night, keyed by the date the night starts.
 * A night counts only when every one of its 15 hours is in the payload, so a night already
 * under way (its early hours gone) or cut off by the end of the forecast gets no number
 * rather than a short one.
 */
export function parseNwsFreezeHours(periods: unknown[]): Map<string, number> {
  const seen = new Map<string, { hours: number; cold: number }>();
  for (const raw of periods) {
    if (!raw || typeof raw !== 'object') continue;
    const o = raw as Record<string, unknown>;
    if (typeof o.startTime !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}/.test(o.startTime) || typeof o.temperature !== 'number') continue;
    const date = o.startTime.slice(0, 10);
    const hour = Number(o.startTime.slice(11, 13));
    const key = hour >= NIGHT_START ? date : hour < NIGHT_END ? prevDate(date) : null;
    if (key === null) continue;
    const n = seen.get(key) ?? { hours: 0, cold: 0 };
    n.hours += 1;
    if (o.temperature < 32) n.cold += 1;
    seen.set(key, n);
  }
  const out = new Map<string, number>();
  for (const [k, n] of seen) if (n.hours === NIGHT_HOURS) out.set(k, n.cold);
  return out;
}

/** Put each night's freeze hours on its day: the night before the day, or tonight when the day's low is tonight's. */
export function withFreezeHours(days: DayForecast[], nights: Map<string, number>): DayForecast[] {
  return days.map((d) => {
    const h = nights.get(d.lowIsTonight ? d.date : prevDate(d.date));
    return h === undefined ? d : { ...d, freezeHours: h };
  });
}
