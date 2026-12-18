import { describe, it, expect } from 'vitest';
import { flowScore, parseNwsDaily, parseNwsFreezeHours, withFreezeHours } from '../../src/domain/outlook';

describe('flowScore', () => {
  it('good run: low 28 / high 44 is 7', () =>
    expect(flowScore({ date: 'd', lowF: 28, highF: 44 })).toEqual({ score: 7, label: 'Good run' }));
  it('weak: low 31 / high 40 is 3', () =>
    expect(flowScore({ date: 'd', lowF: 31, highF: 40 })).toEqual({ score: 3, label: 'Weak' }));
  it('low 24 / high 34 is 4', () => expect(flowScore({ date: 'd', lowF: 24, highF: 34 }).score).toBe(4));
  it('no freeze: low 38 / high 48 is 0 and No freeze', () =>
    expect(flowScore({ date: 'd', lowF: 38, highF: 48 })).toEqual({ score: 0, label: 'No freeze' }));
  it('never thaws: low 20 / high 28 is 0 and Weak', () =>
    expect(flowScore({ date: 'd', lowF: 20, highF: 28 })).toEqual({ score: 0, label: 'Weak' }));
  it('low exactly 32 is No freeze', () => expect(flowScore({ date: 'd', lowF: 32, highF: 50 }).label).toBe('No freeze'));
  it('takes 1 off for 70% precipitation, never below 0', () => {
    expect(flowScore({ date: 'd', lowF: 28, highF: 44, precipPct: 70 }).score).toBe(6);
    expect(flowScore({ date: 'd', lowF: 28, highF: 44, precipPct: 69 }).score).toBe(7);
    expect(flowScore({ date: 'd', lowF: 40, highF: 50, precipPct: 90 }).score).toBe(0);
  });
  it('is always an integer from 0 to 10, even for extreme input', () => {
    for (const lo of [-40, 0, 20, 31, 32, 40, 100]) for (const hi of [-40, 20, 32, 45, 60, 120])
      for (const p of [undefined, 0, 80]) {
        const s = flowScore({ date: 'd', lowF: lo, highF: hi, precipPct: p }).score;
        expect(Number.isInteger(s) && s >= 0 && s <= 10).toBe(true);
      }
    expect(flowScore({ date: 'd', lowF: 0, highF: 80 }).score).toBe(10);
  });
});

const period = (date: string, isDaytime: boolean, temperature: number, hour: number, pop: number | null = null) => ({
  startTime: `${date}T${String(hour).padStart(2, '0')}:00:00-08:00`, isDaytime, temperature,
  probabilityOfPrecipitation: { value: pop },
});
const dates = ['2027-02-01', '2027-02-02', '2027-02-03', '2027-02-04', '2027-02-05', '2027-02-06', '2027-02-07', '2027-02-08'];

describe('parseNwsDaily', () => {
  it('pairs each night low with the following morning', () => {
    const periods: unknown[] = [];
    dates.slice(0, 7).forEach((d, i) => { periods.push(period(d, true, 40 + i, 6, i === 2 ? 80 : 10)); periods.push(period(d, false, 30 + i, 18)); });
    const days = parseNwsDaily(periods);
    expect(days).toHaveLength(7);
    expect(days[1]).toEqual({ date: '2027-02-02', lowF: 30, highF: 41, precipPct: 10 });
    expect(days[3]!.lowF).toBe(32);       // night of 02-03 (index 2) was 32
    expect(days[2]!.precipPct).toBe(80);
  });
  it('a payload that starts on a night period gives tomorrow its low', () => {
    const periods = [period('2027-02-01', false, 27, 18), period('2027-02-02', true, 45, 6), period('2027-02-02', false, 33, 18), period('2027-02-03', true, 41, 6)];
    const days = parseNwsDaily(periods);
    expect(days.map((d) => d.date)).toEqual(['2027-02-02', '2027-02-03']);
    expect(days[0]).toMatchObject({ lowF: 27, highF: 45 });
    expect(days[1]).toMatchObject({ lowF: 33, highF: 41 });
  });
  it('ignores junk periods and returns [] for an empty or bad payload', () => {
    expect(parseNwsDaily([])).toEqual([]);
    expect(parseNwsDaily([null, 5, {}, { startTime: 'x' }])).toEqual([]);
  });
});

describe('parseNwsDaily: night before', () => {
  const p = (startTime: string, isDaytime: boolean, temperature: number) => ({ startTime, isDaytime, temperature });
  it('marks a day whose own night has passed, and not a day with a night before it', () => {
    const days = parseNwsDaily([
      p('2026-12-16T06:00:00-08:00', true, 41), p('2026-12-16T18:00:00-08:00', false, 27),
      p('2026-12-17T06:00:00-08:00', true, 44),
    ]);
    expect(days[0]!.lowIsTonight).toBe(true);
    expect(days[1]!.lowIsTonight).toBeUndefined();
    expect(days[1]!.lowF).toBe(27);
  });
});

import { trust, SOLID_DAYS } from '../../src/domain/outlook';
describe('trust in a day\'s verdict', () => {
  it('falls with distance and drops one level near freezing', () => {
    expect(trust(0, 20)).toBe('High');
    expect(trust(1, 40)).toBe('High');
    expect(trust(2, 20)).toBe('Medium');
    expect(trust(4, 20)).toBe('Low');
    expect(trust(0, 31)).toBe('Medium');
    expect(trust(3, 33)).toBe('Low');
    expect(trust(6, 31)).toBe('Low');
    expect(SOLID_DAYS).toBe(3);
  });
});

import { renderSapDays } from '../../src/ui/field/home';
describe('sap days list', () => {
  const day = (date: string, label: string, daysOut: number, t: 'High' | 'Medium' | 'Low') => ({ date, label, lowF: 26, highF: 42, daysOut, trust: t });
  const html = renderSapDays([
    day('2026-12-17', 'Good run', 0, 'High'), day('2026-12-18', 'Weak', 1, 'High'), day('2026-12-19', 'Good run', 2, 'Medium'),
    day('2026-12-20', 'Good run', 3, 'Medium'), day('2026-12-21', 'No freeze', 4, 'Low'),
  ], '2026-12-17');
  it('counts the first three days as the plan and the rest apart', () => {
    expect(html).toContain('2 good sap days in the next 3, and 1 possible after that');
  });
  it('gives later days no firm verdict, and every day its confidence in words', () => {
    expect(html).toContain('Maybe good run');
    expect(html).toContain('Maybe no freeze');
    expect(html).toContain('Low confidence');
    expect(html).toContain('High confidence');
    expect(html).not.toMatch(/<b>Good run<\/b>[\s\S]*<b>Good run<\/b>[\s\S]*<b>Good run<\/b>/);
  });
});

// One hourly period per hour from `fromDate` hour `fromHour`, for `count` hours, temperature from a function of the hour index.
function hourly(fromDate: string, fromHour: number, count: number, temp: (i: number) => number) {
  const out: { startTime: string; temperature: number }[] = [];
  for (let i = 0; i < count; i++) {
    const t = new Date(Date.UTC(Number(fromDate.slice(0, 4)), Number(fromDate.slice(5, 7)) - 1, Number(fromDate.slice(8, 10)), fromHour + i));
    out.push({ startTime: `${t.toISOString().slice(0, 13)}:00:00-08:00`, temperature: temp(i) });
  }
  return out;
}

describe('freeze hours', () => {
  it('counts the hours below 32 between 6 pm and 9 am, keyed by the night\'s start date', () => {
    // 6 pm Feb 3 to 8 am Feb 4 is 15 hours; 9 of them at 28 F, the rest at 34 F.
    const ps = hourly('2027-02-03', 18, 15, (i) => (i >= 3 && i < 12 ? 28 : 34));
    expect(parseNwsFreezeHours(ps).get('2027-02-03')).toBe(9);
  });
  it('exactly 32 F is not below freezing', () => {
    expect(parseNwsFreezeHours(hourly('2027-02-03', 18, 15, () => 32)).get('2027-02-03')).toBe(0);
  });
  it('gives no number for a night with hours missing', () => {
    expect(parseNwsFreezeHours(hourly('2027-02-03', 22, 11, () => 25)).has('2027-02-03')).toBe(false);
    expect(parseNwsFreezeHours(hourly('2027-02-03', 18, 10, () => 25)).has('2027-02-03')).toBe(false);
  });
  it('ignores junk periods', () => {
    expect(parseNwsFreezeHours([null, 3, { startTime: 5, temperature: 1 }, { startTime: '2027-02-03T20:00:00-08:00' }]).size).toBe(0);
  });
  it('puts a night on the day after it, or on today when the low is tonight', () => {
    const nights = new Map([['2027-02-03', 9]]);
    const out = withFreezeHours([
      { date: '2027-02-04', lowF: 28, highF: 44 },
      { date: '2027-02-03', lowF: 28, highF: 44, lowIsTonight: true },
      { date: '2027-02-05', lowF: 28, highF: 44 },
    ], nights);
    expect(out.map((d) => d.freezeHours)).toEqual([9, 9, undefined]);
  });
});
