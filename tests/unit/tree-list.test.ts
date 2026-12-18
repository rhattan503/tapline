import { describe, it, expect } from 'vitest';
import { renderTreeList } from '../../src/ui/field/treeList';
import type { Tree } from '../../src/domain/types';

const mk = (id: string, name: string, species = 'Bigleaf maple', kind: Tree['kind'] = 'tree'): Tree =>
  ({ id, kind, name, species, lat: 44.1, lon: -121.5, tapPlan: 'yes', notes: '' });

describe('tree list', () => {
  it('makes every tree a whole-row link to its sheet', () => {
    const html = renderTreeList({ trees: [mk('a b', 'Bigleaf 30”')], status: {} });
    expect(html).toContain('href="#/tree/a%20b"');
    expect(html).toContain('Bigleaf 30”');
  });
  it('puts trees not yet tapped first, then sorts names with numbers in order', () => {
    const html = renderTreeList({
      trees: [mk('1', 'Tree 10'), mk('2', 'Tree 9'), mk('3', 'Zed'), mk('4', 'Alpha')],
      status: { '4': 'tapped' },
    });
    const order = [...html.matchAll(/tree-row-name">([^<]+)</g)].map((m) => m[1]);
    expect(order).toEqual(['Tree 9', 'Tree 10', 'Zed', 'Alpha']);
  });
  it('says status in words and leaves tasks and the tank out', () => {
    const html = renderTreeList({ trees: [mk('1', 'A'), mk('2', 'Holly removal', '', 'task')], status: { '1': 'paused' } });
    expect(html).toContain('Paused');
    expect(html).not.toContain('Holly removal');
    expect(html).toContain('0 of 1 tapped');
  });
  it('escapes names and searches on name, species and status', () => {
    const html = renderTreeList({ trees: [mk('1', '<b>x</b>', 'Norway maple')], status: {} });
    expect(html).not.toContain('<b>x</b>');
    expect(html).toContain('data-search="&lt;b&gt;x&lt;/b&gt; norway maple not tapped yet"');
  });
  it('tells the owner how to add trees when there are none', () => {
    expect(renderTreeList({ trees: [], status: {} })).toContain('import your Gaia file');
  });
  it('gives each far-apart patch of woods a heading, biggest first, and none when all are close', () => {
    const at = (id: string, lat: number): Tree => ({ ...mk(id, `T${id}`), lat });
    const far = renderTreeList({ trees: [at('1', 44.1), at('2', 44.1001), at('3', 44.11)], status: {} });
    expect(far).toContain('Patch A <span>2 trees</span>');
    expect(far).toContain('Patch B <span>1 tree</span>');
    expect(far.indexOf('Patch A')).toBeLessThan(far.indexOf('TT1'.slice(1)));
    const near = renderTreeList({ trees: [at('1', 44.1), at('2', 44.1001)], status: {} });
    expect(near).not.toContain('Patch A');
  });
});
