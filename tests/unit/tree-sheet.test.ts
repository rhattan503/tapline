// Tests for the tree sheet markup (pure string output).
import { describe, expect, it } from 'vitest';
import { renderTreeSheet } from '../../src/ui/field/tree';
import type { Tree } from '../../src/domain/types';

const tree: Tree = { id: 't1', kind: 'tree', name: 'Maple 12', species: 'Big leaf maple', lat: 44.1, lon: -121.6, tapPlan: 'yes', notes: 'Near the gate' };
const base = { tree, status: 'untapped' as const, role: 'operator' as const, lastAt: undefined as number | undefined, now: Date.parse('2026-12-15T20:00:00Z') };
const actions = (html: string): string[] => [...html.matchAll(/data-action="([^"]+)"/g)].map((m) => m[1]!);

describe('renderTreeSheet', () => {
  it('shows name, species, status in words and notes', () => {
    const html = renderTreeSheet(base);
    expect(html).toContain('Maple 12');
    expect(html).toContain('Big leaf maple');
    expect(html).toContain('Not tapped yet');
    expect(html).toContain('Near the gate');
    expect(html).toContain('No visits yet');
  });
  it('offers only the actions that fit the status', () => {
    expect(actions(renderTreeSheet(base))).toEqual(['tree-tap', 'tree-note', 'tree-problem']);
    expect(actions(renderTreeSheet({ ...base, status: 'tapped' }))).toEqual(['tree-check', 'tree-pause', 'tree-remove', 'tree-note', 'tree-problem']);
    expect(actions(renderTreeSheet({ ...base, status: 'paused' }))).toEqual(['tree-resume', 'tree-remove', 'tree-note', 'tree-problem']);
    expect(actions(renderTreeSheet({ ...base, status: 'removed' }))).toEqual(['tree-note']);
  });
  it('lets experts check, note, flag and measure, never change a tap', () => {
    expect(actions(renderTreeSheet({ ...base, status: 'tapped', role: 'expert' }))).toEqual(['tree-check', 'tree-note', 'tree-problem', 'tree-measure']);
  });
  it('shows last visit in words', () => {
    const html = renderTreeSheet({ ...base, lastAt: Date.parse('2026-12-14T20:00:00Z') });
    expect(html).toContain('Last visit 24 hours ago');
  });
  it('escapes names and notes', () => {
    const html = renderTreeSheet({ ...base, tree: { ...tree, name: '<i>x</i>', notes: '"q" & <s>' } });
    expect(html).not.toContain('<i>x</i>');
    expect(html).not.toContain('<s>');
  });
});
