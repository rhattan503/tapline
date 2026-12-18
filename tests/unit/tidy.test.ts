import { describe, expect, it } from 'vitest';
import { findTidy } from '../../src/domain/tidy';
import { renderTidyCard } from '../../src/ui/owner/admin';
import type { Tree, TreeEvent } from '../../src/domain/types';

const tree = (id: string, lat: number, lon: number, name = id): Tree => ({ id, kind: 'tree', name, species: '', lat, lon, tapPlan: 'maybe', notes: '' } as Tree);
const ev = (id: string, treeId: string): TreeEvent => ({ id, treeId, season: '2026-27', kind: 'tap', at: 1, by: 'u', role: 'operator' } as TreeEvent);

describe('tidy finders', () => {
  it('pairs sites on the same spot and keeps the one with more events', () => {
    const r = findTidy([tree('a', 44.1, -121.5), tree('b', 44.1, -121.5), tree('far', 44.2, -121.5)], [ev('1', 'b'), ev('2', 'b'), ev('3', 'a')]);
    expect(r.pairs).toHaveLength(1);
    expect(r.pairs[0]?.keep.id).toBe('b'); expect(r.pairs[0]?.drop.id).toBe('a');
  });
  it('leaves trees a few metres apart and counts orphans without touching them', () => {
    const r = findTidy([tree('a', 44.1, -121.5), tree('b', 44.1, -121.49990)], [ev('1', 'gone')]);
    expect(r.pairs).toHaveLength(0); expect(r.orphanEvents).toBe(1);
  });
  it('counts sites with no place', () => {
    expect(findTidy([tree('x', NaN, NaN)], []).noPlace).toBe(1);
  });
  it('asks before removing, names no coordinates, and says when there is nothing', () => {
    const t = findTidy([tree('a', 44.1, -121.5, 'Big <b>'), tree('b', 44.1, -121.5)], []);
    const ask = renderTidyCard({ selfUid: 'o', formKey: 0, tidy: t, tidyConfirm: t.pairs[0]!.drop.id });
    expect(ask).toContain('tidy-remove-yes'); expect(ask).not.toContain('44.1'); expect(ask).not.toContain('<b>Big <b>');
    expect(renderTidyCard({ selfUid: 'o', formKey: 0, tidy: t })).toContain('data-action="tidy-remove"');
    expect(renderTidyCard({ selfUid: 'o', formKey: 0, tidy: { pairs: [], orphanEvents: 0, noPlace: 0 } })).toContain('Nothing to tidy');
  });
});
