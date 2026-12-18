import { describe, it, expect } from 'vitest';
import { sizeNote, sizeWords } from '../../src/domain/taps';
import { renderTreeSheet } from '../../src/ui/field/tree';
import type { Tree } from '../../src/domain/types';

describe('size note from a Gaia name', () => {
  it('reads inches and rates them for bigleaf maple', () => {
    expect(sizeNote('Bigleaf 4”')).toEqual({ inches: [4], level: 'small' });
    expect(sizeNote('Bigleaf 7"')!.level).toBe('good');
    expect(sizeNote('Bigleaf 17”')!.level).toBe('good');
    expect(sizeNote('Bigleaf 18”')!.level).toBe('good');
    expect(sizeNote('Bigleaf 19”')!.level).toBe('large');
    expect(sizeNote('Bigleaf massive 60” plus')).toEqual({ inches: [60], level: 'large' });
  });
  it('rates a pin with two stems by the bigger one and lists both', () => {
    expect(sizeNote('2 stem Bigleaf 40” and 18”')).toEqual({ inches: [40, 18], level: 'large' });
  });
  it('says nothing when the name does not give one clear tree', () => {
    expect(sizeNote('4 Stem Bigleaf 20” x3')).toBeNull();
    expect(sizeNote('Bigleaf 4 trees 10” +')).toBeNull();
    expect(sizeNote('#4 BL')).toBeNull();
    expect(sizeNote('Bigleaf 900”')).toBeNull();
  });
  it('never suggests a number of taps', () => {
    for (const n of ['Bigleaf 4”', 'Bigleaf 12”', 'Bigleaf 44”']) expect(sizeWords(sizeNote(n)!)).not.toMatch(/\btaps? (is|are) /i);
    expect(sizeWords(sizeNote('Bigleaf 44”')!)).toContain('You decide the taps');
  });
});

const tree = (name: string, tapPlan: Tree['tapPlan'] = 'yes'): Tree =>
  ({ id: 't', kind: 'tree', name, species: 'Bigleaf maple', lat: 44.1, lon: -121.5, tapPlan, notes: '' });
describe('size note on the tree sheet', () => {
  it('shows for a tree that has a size in its name', () => {
    expect(renderTreeSheet({ tree: tree('Bigleaf 12”'), status: 'untapped', role: 'operator', now: 1 })).toContain('A good size to tap');
  });
  it('is left out for trees marked no, and for names with no size', () => {
    expect(renderTreeSheet({ tree: tree('Cherry 39”', 'no'), status: 'untapped', role: 'operator', now: 1 })).not.toContain('tree-size');
    expect(renderTreeSheet({ tree: tree('#4 BL'), status: 'untapped', role: 'operator', now: 1 })).not.toContain('tree-size');
  });
});
