// Tests for the Sap Outlook screen markup (pure string output).
import { describe, expect, it } from 'vitest';
import { renderOutlook } from '../../src/ui/field/outlook';
import { glassSvg } from '../../src/ui/field/glass';
import type { DayForecast } from '../../src/domain/outlook';

const NOW = Date.parse('2026-12-15T20:00:00Z'); // noon Pacific, Dec 15
const days: DayForecast[] = [
  { date: '2026-12-15', lowF: 28, highF: 44 },
  { date: '2026-12-16', lowF: 38, highF: 48 },
  { date: '2026-12-17', lowF: 31, highF: 40, precipPct: 80 },
];
const fresh = { days, fetchedAt: NOW - 2 * 3600_000, stale: false };

describe('renderOutlook', () => {
  it('shows today in words with the glass, never color alone', () => {
    const html = renderOutlook({ forecast: fresh, role: 'operator', now: NOW });
    expect(html).toContain('Today');
    expect(html).toContain('Strong flow, 7 of 10');
    expect(html).toContain('Good run');
    expect(html).toContain('role="img"');
  });
  it('lists every day with low, high, label and score', () => {
    const html = renderOutlook({ forecast: fresh, role: 'owner', now: NOW });
    expect(html).toContain('Tue, Dec 15');
    expect(html).toContain('Wed, Dec 16');
    expect(html).toContain('Thu, Dec 17');
    expect(html).toContain('<small>Today</small>');
    expect(html).toContain('Today, Tuesday, December 15');
    expect(html).toContain('38°');
    expect(html).toContain('No freeze');
    expect((html.match(/data-day="/g) ?? []).length).toBe(3);
  });
  it('gives owners and operators the two feedback buttons, big enough for gloves', () => {
    for (const role of ['owner', 'operator'] as const) {
      const html = renderOutlook({ forecast: fresh, role, now: NOW });
      expect(html).toContain('data-action="flow-spot-on"');
      expect(html).toContain('data-action="flow-not-so-much"');
      expect(html).toContain('Spot on');
      expect(html).toContain('Not so much');
      expect(html).toContain('class="btn btn-field"');
    }
  });
  it('is read-only for experts', () => {
    const html = renderOutlook({ forecast: fresh, role: 'expert', now: NOW });
    expect(html).not.toContain('data-action=');
    expect(html).toContain('Strong flow, 7 of 10');
  });
  it('shows how old the forecast is in plain words', () => {
    expect(renderOutlook({ forecast: fresh, role: 'owner', now: NOW })).toContain('Updated 2 hours ago');
    const mins = { ...fresh, fetchedAt: NOW - 5 * 60_000 };
    expect(renderOutlook({ forecast: mins, role: 'owner', now: NOW })).toContain('Updated 5 minutes ago');
    const justNow = { ...fresh, fetchedAt: NOW - 10_000 };
    expect(renderOutlook({ forecast: justNow, role: 'owner', now: NOW })).toContain('Updated just now');
  });
  it('marks a stale forecast and says what to do', () => {
    const stale = { days, fetchedAt: NOW - 40 * 3600_000, stale: true };
    const html = renderOutlook({ forecast: stale, role: 'operator', now: NOW });
    expect(html).toContain('more than a day old');
    expect(html).toContain('Connect to the internet');
    expect(html).not.toMatch(/error|offline|sync/i);
  });
  it('never renders a blank screen when there is no forecast', () => {
    const html = renderOutlook({ forecast: null, role: 'operator', now: NOW });
    expect(html).toContain('No forecast yet');
    expect(html).not.toContain('data-action="flow-spot-on"');
  });
  it('never repeats an element id, even with several glasses', () => {
    const html = renderOutlook({ forecast: fresh, role: 'owner', now: NOW });
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThan(1);
  });
  it('escapes the forecast date', () => {
    const bad = { days: [{ date: '<b>x</b>', lowF: 20, highF: 40 }], fetchedAt: NOW, stale: false };
    const html = renderOutlook({ forecast: bad, role: 'owner', now: NOW });
    expect(html).not.toContain('<b>x</b>');
  });
});

describe('glassSvg ids', () => {
  it('takes an id suffix so many glasses can share a page', () => {
    expect(glassSvg(4, 'a')).toContain('id="glass-clip-a"');
    expect(glassSvg(4, 'a')).toContain('url(#glass-clip-a)');
    expect(glassSvg(4)).toContain('id="glass-clip"');
  });
});

import { freezeNote } from '../../src/ui/field/outlook';
describe('freezeNote', () => {
  it('says the hours, "No hours" for zero, and nothing when unknown', () => {
    expect(freezeNote({ freezeHours: 9 })).toContain('9 h below 32°');
    expect(freezeNote({ freezeHours: 0 })).toContain('No hours below 32°');
    expect(freezeNote({ freezeHours: 0, lowF: 30 })).toContain('May dip below 32°');
    expect(freezeNote({ freezeHours: 0, lowF: 30 })).not.toContain('No hours');
    expect(freezeNote({})).toBe('');
  });
});
