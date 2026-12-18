import { describe, it, expect } from 'vitest';
import { metricsModel } from '../../src/ui/field/metricsModel';
import { renderMetrics } from '../../src/ui/field/metrics';
import type { TankEvent, Tree, TreeEvent } from '../../src/domain/types';

const tree = (id: string, tapPlan: Tree['tapPlan'] = 'yes'): Tree =>
  ({ id, kind: 'tree', name: `Tree <${id}>`, species: 'Bigleaf maple', lat: 45, lon: -122, tapPlan, notes: '' });
const T = Date.parse('2027-02-03T20:00:00Z'), D = 86_400_000;
const te = (id: string, treeId: string, kind: TreeEvent['kind'], at: number): TreeEvent =>
  ({ id, treeId, season: '2027', kind, at, by: 'u', role: 'operator' });
const ce = (id: string, at: number, gallons: number): TankEvent =>
  ({ id, tankId: 'k', season: '2027', kind: 'collect', at, by: 'u', role: 'operator', gallons });
const trees = [tree('a'), tree('b'), tree('c', 'no')];
const events = {
  treeEvents: [te('1', 'a', 'tap', T), te('2', 'b', 'tap', T + D), te('3', 'c', 'tap', T)],
  tankEvents: [ce('x', T + D, 4), ce('y', T + D + 3600_000, 2.5), ce('z', T + 2 * D, 6)],
};
const weather = [{ date: '2027-02-04', lowF: 26, highF: 42 }, { date: '2027-02-05', lowF: 40, highF: 55 }];

describe('metricsModel', () => {
  const m = metricsModel(trees, events, '2027', weather, Date.parse('2027-06-01T20:00:00Z'));
  it('adds collections per Pacific day and totals them', () => {
    expect(m.totalGallons).toBe(12.5);
    expect(m.days.find((d) => d.date === '2027-02-04')?.gallons).toBe(6.5);
  });
  it('counts tapped trees as of each day, leaving out trees the plan skips', () => {
    expect(m.days.find((d) => d.date === '2027-02-03')?.tapped).toBe(1);
    expect(m.days[m.days.length - 1]!.tapped).toBe(2);
    expect(m.planned).toBe(2);
  });
  it('joins weather and a forecast score by date', () => {
    const d = m.days.find((x) => x.date === '2027-02-04')!;
    expect(d).toMatchObject({ lowF: 26, highF: 42 });
    expect(typeof d.score).toBe('number');
  });
  it('ignores other seasons and handles an empty season', () => {
    const none = metricsModel(trees, { treeEvents: [], tankEvents: [] }, '2028', []);
    expect(none.days).toEqual([]);
    expect(none.cards[0]!.value).toBe('0');
  });
});

describe('renderMetrics', () => {
  const html = renderMetrics(metricsModel(trees, events, '2027', weather, Date.parse('2027-06-01T20:00:00Z')));
  it('gives every chart a text summary and a table of its numbers', () => {
    expect((html.match(/role="img"/g) ?? []).length).toBe(3);
    expect((html.match(/<details class="numbers">/g) ?? []).length).toBe(3);
    expect(html).toContain('most was 6.5 gallons');
    expect(html).toContain('1 of 2 saved days dropped below freezing');
    expect(html).toContain('2 of 2 planned trees are tapped');
  });
  it('says what is missing instead of drawing an empty chart', () => {
    const empty = renderMetrics(metricsModel(trees, { treeEvents: [], tankEvents: [] }, '2027', []));
    expect(empty).toContain('No collections yet');
    expect(empty).toContain('No weather saved yet');
    expect(empty).not.toContain('<svg');
  });
  it('escapes names and has no scripts', () => {
    expect(html).not.toMatch(/<script|onclick/i);
  });
});

import { renderTabs } from '../../src/ui/field/tabs';
describe('Numbers tab', () => {
  it('is in the bar, marked current on its own screen, and absent from owner pages', () => {
    const bar = renderTabs({ screen: 'metrics' });
    expect(bar).toContain('href="#/metrics"');
    expect(bar).toMatch(/href="#\/metrics" aria-current="page"/);
    expect(renderTabs({ screen: 'dashboard' })).toBe('');
  });
});

describe('Brix on the Numbers screen', () => {
  const brixCollect = (id: string, at: number, gallons: number, brix: number): TankEvent => ({ ...ce(id, at, gallons), brix });
  const measure = (id: string, treeId: string, at: number, brix: number): TreeEvent => ({ ...te(id, treeId, 'measure', at), brix });
  const ev = {
    treeEvents: [measure('m1', 'a', T, 1.0), measure('m2', 'a', T + D, 1.6), measure('m3', 'b', T, 1.2), te('n', 'c', 'note', T)],
    tankEvents: [brixCollect('p', T, 10, 1.0), brixCollect('q', T + D, 30, 2.0), ce('r', T + D, 5)],
  };
  const m = metricsModel(trees, ev, '2027', []);
  it('shows syrup made and the sap-to-syrup ratio from boils, and nothing without them', () => {
    expect(m.cards.find((c) => c.label === 'Syrup made')).toBeUndefined();
    const boil = (id: string, gallons: number, syrup: number): TankEvent => ({ ...ce(id, T, gallons), kind: 'boil', syrup });
    const b = metricsModel(trees, { treeEvents: [], tankEvents: [boil('b1', 40, 1), boil('b2', 44, 1)] }, '2027', []);
    expect(b.cards.find((c) => c.label === 'Syrup made')).toMatchObject({ value: '2 gal', sub: '2 boils, 84 gal of sap' });
    expect(b.cards.find((c) => c.label === 'Sap to syrup')?.value).toBe('42 to 1');
    expect(b.cards.find((c) => c.label === 'Gallons collected')?.value).toBe('0');
  });
  it('weights Brix by gallons and estimates syrup by the Rule of 86 from the readings only', () => {
    expect(m.cards.find((c) => c.label === 'Sap sweetness')).toMatchObject({ value: '1.8 Brix', sub: '2 readings' });
    expect(m.cards.find((c) => c.label === 'Syrup estimate')?.value).toBe('0.8 gal');
  });
  it('ranks each tree by its latest reading and escapes names', () => {
    expect(m.sweetest.map((t) => [t.name, t.brix])).toEqual([['Tree <a>', 1.6], ['Tree <b>', 1.2]]);
    const html = renderMetrics(m);
    expect(html).toContain('Tree &lt;a&gt;');
    expect(html).not.toContain('Tree <a>');
  });
  it('shows no sweetness cards or ranking when nothing was read', () => {
    const none = metricsModel(trees, events, '2027', []);
    expect(none.cards.map((c) => c.label)).not.toContain('Sap sweetness');
    expect(renderMetrics(none)).not.toContain('Sweetest trees');
  });
});

describe('numbers page tools', () => {
  it('has no empty Calculators card (calculators live in the app bar)', () => {
    const html = renderMetrics(metricsModel([tree('a')], { treeEvents: [], tankEvents: [] }, '2027', []));
    expect(html).not.toContain('tool-row');
    expect(html).not.toContain('href="#/calc"');
  });
});
