import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { filterRows, sortRows, type TreeRow } from '../../src/ui/owner/treeTable';
import type { Tree } from '../../src/domain/types';

const t = (id: string, name: string, plan: Tree['tapPlan'], ele?: number): Tree => ({
  id, kind: 'tree', name, species: 'Big leaf maple', lat: 45, lon: -122, eleM: ele, tapPlan: plan, notes: '',
});
const rows: TreeRow[] = [
  { tree: t('a', 'Maple 10', 'yes', 200), status: 'tapped' },
  { tree: t('b', 'Maple 2', 'maybe', 150), status: 'untapped' },
  { tree: t('c', 'Cedar <x>', 'no'), status: 'paused' },
];

describe('tree table', () => {
  it('filters by name text, ignoring case', () => {
    expect(filterRows(rows, { query: 'MAPLE' }).map((r) => r.tree.id)).toEqual(['a', 'b']);
  });
  it('filters by plan and by status together', () => {
    expect(filterRows(rows, { plan: 'yes', status: 'tapped' }).map((r) => r.tree.id)).toEqual(['a']);
    expect(filterRows(rows, { plan: 'yes', status: 'paused' })).toEqual([]);
  });
  it('sorts names in natural order so Maple 2 comes before Maple 10', () => {
    expect(sortRows(rows, 'name', 'asc').map((r) => r.tree.id)).toEqual(['c', 'b', 'a']);
  });
  it('sorts by elevation, trees with no elevation last in both directions', () => {
    expect(sortRows(rows, 'ele', 'asc').map((r) => r.tree.id)).toEqual(['b', 'a', 'c']);
    expect(sortRows(rows, 'ele', 'desc').map((r) => r.tree.id)).toEqual(['a', 'b', 'c']);
  });
  it('does not change the list it was given', () => {
    const copy = [...rows];
    sortRows(rows, 'name', 'desc');
    expect(rows).toEqual(copy);
  });
});

import { renderTreeGrid } from '../../src/ui/owner/treeTable';
describe('desktop grid', () => {
  const trees = [t('a', 'Maple 10', 'yes', 200), t('b', 'Maple 2', 'maybe', 150), t('x', 'Gate <b>', 'no')];
  const base = { trees, status: { a: 'tapped' as const }, lastVisit: { a: Date.UTC(2026, 11, 14) }, now: Date.UTC(2026, 11, 16), sort: 'name' as const, dir: 'asc' as const };
  it('puts sort state, plan and filter hooks on each row', () => {
    const html = renderTreeGrid(base);
    expect(html).toContain('aria-sort="ascending"');
    expect(html).toContain('data-plan="maybe"');
    expect(html).toContain('2 days ago');
    expect(html).toContain('No visits yet');
    expect(html.indexOf('Maple 2')).toBeLessThan(html.indexOf('Maple 10'));
  });
  it('escapes names and shows the picked tree in the panel with a way to open it', () => {
    const html = renderTreeGrid({ ...base, peek: 'x' });
    expect(html).toContain('Gate &lt;b&gt;');
    expect(html).not.toContain('<b>');
    expect(html).toContain('href="#/tree/x"');
    expect(html).not.toContain('Pick a tree');
  });
  it('says to pick a tree when none is chosen, and flips the arrow when descending', () => {
    expect(renderTreeGrid(base)).toContain('Pick a tree');
    expect(renderTreeGrid({ ...base, dir: 'desc', sort: 'ele' })).toContain('aria-sort="descending"');
  });
});

import { renderTreeList } from '../../src/ui/field/treeList';
describe('list hiding', () => {
  const st = { trees: [t('a', 'Maple 1', 'yes')], status: {} };
  it('only the Trees page marks itself as having a table, so Home keeps its list', () => {
    expect(renderTreeList({ ...st, desk: { lastVisit: {}, now: 0, sort: 'name', dir: 'asc' } })).toContain('tree-list has-desk');
    expect(renderTreeList(st)).not.toContain('has-desk');
  });
});

describe('one line each (Robert, Dec 17)', () => {
  const css = readFileSync('src/ui/theme.css', 'utf8');
  it('table cells and the Today numbers never wrap', () => {
    expect(css).toMatch(/\.tree-grid th, \.tree-grid td, \.tree-table th, \.tree-table td \{ white-space: nowrap; \}/);
    expect(css).toMatch(/\.hero-stats \.eyebrow, \.hero-stats b \{ white-space: nowrap; \}/);
  });
  it('the filters are one row: what is done as buttons, the tap plan as one list with its counts', () => {
    const trees = [{ id: 'a', kind: 'tree', name: 'A', species: '', lat: 0, lon: 0, tapPlan: 'maybe', notes: '' }, { id: 'b', kind: 'tree', name: 'B', species: '', lat: 0, lon: 0, tapPlan: 'yes', notes: '' }] as Tree[];
    const html = renderTreeList({ trees, status: {}, desk: { lastVisit: {}, now: 0, sort: 'name', dir: 'asc' } });
    expect(html).toMatch(/data-status-filter="tapped"[\s\S]*?<select data-plan-filter><option value="all">Any \(2\)<\/option><option value="yes">Yes \(1\)<\/option><option value="maybe">Maybe \(1\)/);
    expect(html.match(/data-plan-filter/g)).toHaveLength(1);
  });
  it('the side menu gives the open page\'s picture the same box as the others', () => {
    expect(css).toMatch(/\.tab svg, html\[data-layout="wide"\] \.tab\[aria-current="page"\] svg \{ flex: none; width: 24px; height: 24px; padding: 0;/);
  });
});
