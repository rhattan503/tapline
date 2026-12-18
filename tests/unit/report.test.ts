// Tests for the season report generator.
import { describe, expect, it } from 'vitest';
import { renderSeasonReport } from '../../src/report/season';
import type { Tank, TankEvent, Tree, TreeEvent } from '../../src/domain/types';

const day = (d: number) => Date.UTC(2027, 1, d, 20, 0);
const trees: Tree[] = [
  { id: 't1', kind: 'tree', name: 'Bigleaf 24”', species: 'Bigleaf maple', lat: 44.1, lon: -121.5, tapPlan: 'yes', notes: '<img src=x onerror=alert(1)> & wet' },
  { id: 't2', kind: 'tree', name: '#5 Bigleaf', species: 'Bigleaf maple', lat: 44.1, lon: -121.5, tapPlan: 'yes', notes: '' },
];
const tanks: Tank[] = [{ id: 'k1', name: 'Driveway <tank>', lat: 44.1, lon: -121.5 }];
const sites = { trees, lines: [], tanks };
let n = 0;
const te = (kind: TreeEvent['kind'], season: string, at: number, extra: Partial<TreeEvent> = {}): TreeEvent =>
  ({ id: `e${n++}`, treeId: 't1', season, kind, at, by: 'u', role: 'operator', ...extra });
const ke = (season: string, gallons: number, at: number, kind: TankEvent['kind'] = 'collect', extra: Partial<TankEvent> = {}): TankEvent =>
  ({ id: `k${n++}`, tankId: 'k1', season, kind, at, by: 'u', role: 'operator', gallons, ...extra });

const one = { treeEvents: [te('tap', '2027', day(1)), te('problem', '2027', day(4), { note: 'bag <b>torn</b>' })], tankEvents: [ke('2027', 12.5, day(2)), ke('2027', 5, day(3))] };

describe('renderSeasonReport', () => {
  const html = renderSeasonReport(sites, one, '2027');
  it('is a self-contained page with the season, total gallons and tank name', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('2027');
    expect(html).toContain('17.5');
    expect(html).toContain('Driveway &lt;tank&gt;');
  });
  it('has no scripts or external resources', () => {
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/(src|href)=["']https?:/i);
    expect(html).not.toMatch(/@import|url\(/i);
  });
  it('escapes tree notes, names and problem notes', () => {
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; wet');
    expect(html).toContain('bag &lt;b&gt;torn&lt;/b&gt;');
  });
  it('lists each tree with its status', () => {
    expect(html).toContain('Bigleaf 24”');
    expect(html).toMatch(/tapped/);
    expect(html).toMatch(/untapped/);
  });
  it('has no season comparison for a single season', () => {
    expect(html).not.toContain('Season comparison');
  });
  it('adds a season comparison when more than one season has data', () => {
    const two = {
      treeEvents: [...one.treeEvents, te('tap', '2028', day(1))],
      tankEvents: [...one.tankEvents, ke('2028', 40, day(2))],
    };
    const h = renderSeasonReport(sites, two, '2028');
    expect(h).toContain('Season comparison');
    expect(h).toContain('2027');
    expect(h).toContain('40');
    expect(h).toContain('17.5');
  });
  it('an empty season still renders with zeros', () => {
    const h = renderSeasonReport(sites, { treeEvents: [], tankEvents: [] }, '2099');
    expect(h).toContain('2099');
    expect(h).toContain('0 of 2');
  });
  it('escapes a hostile season id', () => {
    expect(renderSeasonReport(sites, one, '<x>')).not.toContain('<x>');
  });
});
