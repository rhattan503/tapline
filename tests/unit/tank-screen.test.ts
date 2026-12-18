// Tests for the tank screen markup (pure string output).
import { describe, expect, it } from 'vitest';
import { renderTankScreen } from '../../src/ui/field/tank';
import type { Tank } from '../../src/domain/types';

const tank: Tank = { id: 'tk1', name: 'Driveway tank', lat: 44.1, lon: -121.6 };
const base = { tank, role: 'operator' as const, totalGallons: 12.5, lastCollectAt: Date.parse('2026-12-15T18:00:00Z'), now: Date.parse('2026-12-15T20:00:00Z') };

describe('renderTankScreen', () => {
  it('shows tank name, total gallons and last collection in words', () => {
    const html = renderTankScreen({ ...base, role: 'owner' as const });
    expect(html).toContain('Driveway tank');
    expect(html).toContain('12.5 gal');
    expect(html).toContain('Last collected 2 hours ago');
  });
  it('says so when nothing has been collected', () => {
    const html = renderTankScreen({ ...base, totalGallons: 0, lastCollectAt: undefined });
    expect(html).toContain('Nothing collected yet');
  });
  it('gives owner and operator the big log buttons', () => {
    for (const role of ['owner', 'operator'] as const) {
      const html = renderTankScreen({ ...base, role });
      for (const a of ['log-collect', 'log-boil', 'log-check', 'log-problem']) expect(html).toContain(`data-action="${a}"`);
      expect(html).toContain('btn-field');
    }
  });
  it('gives experts no write buttons and a plain reason', () => {
    const html = renderTankScreen({ ...base, role: 'expert' });
    expect(html).not.toContain('data-action=');
    expect(html).toContain('view only');
  });
  it('escapes the tank name', () => {
    const html = renderTankScreen({ ...base, tank: { ...tank, name: '<b>x</b>' } });
    expect(html).not.toContain('<b>x</b>');
    expect(html).toContain('&lt;b&gt;');
  });
});

describe('season timeline', () => {
  const days = [
    { date: '2026-02-01', gallons: 0, tapped: 4 },
    { date: '2026-02-02', gallons: 6, tapped: 9 },
    { date: '2026-02-03', gallons: 14.5, tapped: 9 },
    { date: '2026-02-04', gallons: 3, tapped: 9 },
  ];
  it('owners see first taps, most tapped, best day and last collection', () => {
    const html = renderTankScreen({ ...base, role: 'owner' as const, days });
    expect(html).toContain('First taps');
    expect(html).toContain('Sun, Feb 1, 4 trees');
    expect(html).toContain('Most tapped');
    expect(html).toContain('Tue, Feb 3, 14.5 gal');
    expect(html).toContain('Wed, Feb 4, 3 gal');
    expect(html).toContain('tank-strip');
  });
  it('operators and experts get no timeline, and an empty season draws none', () => {
    expect(renderTankScreen({ ...base, days })).not.toContain('This season');
    expect(renderTankScreen({ ...base, role: 'owner' as const, days: [{ date: '2026-02-01', gallons: 0, tapped: 0 }] })).not.toContain('This season');
  });
});
