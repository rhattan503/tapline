import { describe, expect, it } from 'vitest';
import { isMonth, monthWeeks, renderCalendar, shiftMonth } from '../../src/ui/field/calendar';
import { resolveRoute } from '../../src/app/router';

describe('calendar', () => {
  it('lays out a month Sunday first, padded to whole weeks', () => {
    const w = monthWeeks('2027-02'); // Feb 1, 2027 is a Monday
    expect(w[0]![0]).toBeNull();
    expect(w[0]![1]).toBe('2027-02-01');
    expect(w.flat().filter(Boolean)).toHaveLength(28);
    expect(w.every((r) => r.length === 7)).toBe(true);
  });
  it('steps across years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(isMonth('2027-13')).toBe(false);
    expect(isMonth('2027-02')).toBe(true);
  });
  it('says the colour in words and shows temps and gallons', () => {
    const html = renderCalendar({
      month: '2027-02', today: '2027-02-10',
      days: [{ date: '2027-02-09', lowF: 26, highF: 44, freezeHours: 9 }, { date: '2027-02-12', lowF: 38, highF: 50 }],
      gallonsByDay: { '2027-02-09': 12.34 },
    });
    expect(html).toContain('26°/44°');
    expect(html).toContain('Good run');
    expect(html).toContain('No freeze');
    expect(html).toContain('12.3 gal collected');
    expect(html).toContain('9 hours below freezing');
    expect(html).toContain('cal-today');
    expect(html).toContain('Past days show the last forecast Tapline saved');
  });
  it('a low under 32 is never read out beside 0 hours below freezing', () => {
    const html = renderCalendar({ month: '2027-02', today: '2027-02-10', days: [{ date: '2027-02-12', lowF: 31, highF: 40, freezeHours: 0 }], gallonsByDay: {} });
    expect(html).toContain('low 31');
    expect(html).not.toContain('0 hours below freezing');
  });
  it('a day with no weather says so and escapes nothing unsafe', () => {
    const html = renderCalendar({ month: '2027-02', today: '2027-02-10', days: [], gallonsByDay: {} });
    expect(html).toContain('no weather saved');
    expect(html).not.toContain('<script');
  });
  it('the route takes any role and a valid month only', () => {
    expect(resolveRoute('#/calendar', 'expert')).toEqual({ screen: 'calendar' });
    expect(resolveRoute('#/calendar/2027-02', 'operator')).toEqual({ screen: 'calendar', month: '2027-02' });
    expect(resolveRoute('#/calendar/nope', 'owner')).toEqual({ screen: 'calendar' });
  });
});
