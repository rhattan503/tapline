import { describe, expect, it } from 'vitest';
import { calcAnswer, renderCalc } from '../../src/ui/field/calc';
import { forecastChart } from '../../src/ui/field/outlook';
import { resolveRoute } from '../../src/app/router';
import { setUnits } from '../../src/domain/units';
import { afterEach } from 'vitest';
afterEach(() => setUnits('imperial'));

describe('calculators screen', () => {
  it('renders every calculator with a first answer and no inline handlers', () => {
    const h = renderCalc();
    for (const k of ['season', 'ratio', 'taps', 'finish', 'convert', 'ro']) expect(h).toContain(`data-calc="${k}"`);
    expect(h).toContain('bigleaf'); expect(h).not.toMatch(/\son[a-z]+=/);
  });
  it('answers in words, and asks for numbers when something is missing', () => {
    expect(calcAnswer('finish', { water: '211' })).toContain('218°F');
    expect(calcAnswer('season', { taps: '', gpt: '5', brix: '1.3' })).toContain('Fill in every box');
    expect(calcAnswer('taps', { dbh: '30', health: 'poor' })).toContain('poor health');
    expect(calcAnswer('ro', { sap: '100', sapBrix: '8', concBrix: '2' })).toContain('sweeter');
  });
  it('offers fluid ounces and converts them both ways', () => {
    const a = calcAnswer('convert', { vol: '1', floz: '8', f: '', brix: '' });
    expect(a).toContain('128 fl oz'); // a gallon
    expect(a).toContain('237 mL, 0.063 gal'); // 8 fl oz
    expect(renderCalc()).toContain('Fluid ounces (US)');
  });
  it('types and answers in litres and Celsius when the setting is metric', () => {
    setUnits('metric');
    expect(calcAnswer('finish', { water: '100' })).toContain('103.9°C'); // 7°F above boiling is about 3.9°C
    expect(calcAnswer('ro', { sap: '380', sapBrix: '1.3', concBrix: '8' })).toContain(' L');
    expect(calcAnswer('ro', { sap: '380', sapBrix: '1.3', concBrix: '8' })).not.toContain(' gal');
    expect(calcAnswer('season', { taps: '100', gpt: '19', brix: '1.3' })).toContain('one litre');
    expect(calcAnswer('taps', { dbh: '36', health: 'good' })).not.toContain('Fill in');
    const h = renderCalc();
    expect(h).toContain('Litres'); expect(h).toContain('°C'); expect(h).not.toMatch(/<small>gal<\/small>/);
    expect(calcAnswer('convert', { vol: '3.785', floz: '', f: '', brix: '' })).toContain('1 gal, 128 fl oz');
  });
  it('routes', () => { expect(resolveRoute('#/calc', 'expert')).toEqual({ screen: 'calc' }); });
});
describe('forecast chart', () => {
  const day = (date: string, lowF: number, highF: number) => ({ date, lowF, highF } as never);
  it('says in words how many days freeze and thaw', () => {
    const h = forecastChart([day('2026-12-18', 28, 40), day('2026-12-19', 35, 45), day('2026-12-20', 30, 38)]);
    expect(h).toContain('2 of them drop below 32°'); expect(h).toContain('class="freeze"');
    expect(forecastChart([day('2026-12-18', 28, 40)])).toBe('');
  });
});

import { renderGuide, GUIDE_IDS } from '../../src/ui/guide';
import { renderCompass } from '../../src/ui/field/compass';
import { renderOutlook } from '../../src/ui/field/outlook';
describe('tidy screens', () => {
  it('guide has pictures and the tools page', () => {
    const g = renderGuide();
    expect(g).toContain('guide-fig'); expect(g).toContain('The five tabs at the bottom'); expect(GUIDE_IDS).toContain('tools');
  });
  it('compass list can be searched by name', () => {
    const h = renderCompass({ on: false, trueNorth: true, points: [{ id: 'a', name: 'Big Bigleaf', kind: 'tree', lat: 44.1, lon: -121.5 }], now: 0 } as never);
    expect(h).toContain('data-filter'); expect(h).toContain('data-search="big bigleaf"');
  });
  it('outlook puts the weather calendar link at the top', () => {
    const h = renderOutlook({ forecast: { days: [{ date: '2026-12-18', lowF: 28, highF: 40 } as never], fetchedAt: 1, stale: false }, role: 'owner', now: Date.parse('2026-12-18T20:00:00Z') });
    expect(h.indexOf('href="#/calendar"')).toBeLessThan(h.indexOf('outlook-today'));
  });
});

import { patchInfo } from '../../src/domain/geo';
import { renderTreeRows } from '../../src/ui/field/treeList';
describe('properties', () => {
  const tree = (id: string, lat: number) => ({ id, name: id, kind: 'tree', species: 'Bigleaf', lat, lon: -121.5, tapPlan: 'yes' }) as never;
  const trees = [tree('a1', 44.1), tree('a2', 44.1001), tree('b1', 44.2)];
  it('names a patch from any of its trees and groups the list by it', () => {
    const info = patchInfo(trees, [{ id: 'a2', name: 'House' }]);
    expect(info.map((p) => p.name)).toEqual(['House', '']);
    const html = renderTreeRows({ trees, status: {}, properties: [{ id: 'a2', name: 'House' }] });
    expect(html).toContain('House <span>'); expect(html).toContain('Patch B');
  });
});
