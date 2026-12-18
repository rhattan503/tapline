import { describe, it, expect } from 'vitest';
import { tankTap, treeTap } from '../../src/map/tapAction';

describe('what a tap on a tree or the tank does', () => {
  const drawn = { lat: 44.1, lon: -121.5 };
  it('opens the tree or the tank when not measuring', () => {
    expect(treeTap(false, 't1', drawn, [])).toEqual({ kind: 'open' });
    expect(treeTap(undefined, 't1', drawn, undefined)).toEqual({ kind: 'open' });
    expect(tankTap(false, drawn)).toEqual({ kind: 'open' });
  });
  it('measures from the tree where it is now, not where it was drawn', () => {
    expect(treeTap(true, 't1', drawn, [{ id: 't1', lat: 44.2, lon: -121.6 }, { id: 't2', lat: 1, lon: 1 }])).toEqual({ kind: 'point', lat: 44.2, lon: -121.6 });
  });
  it('falls back to the drawn spot when the tree has gone from the list', () => {
    expect(treeTap(true, 't1', drawn, [{ id: 't2', lat: 1, lon: 1 }])).toEqual({ kind: 'point', lat: 44.1, lon: -121.5 });
    expect(treeTap(true, 't1', drawn, undefined)).toEqual({ kind: 'point', lat: 44.1, lon: -121.5 });
  });
  it('measures from the tank, and does nothing when there is no tank', () => {
    expect(tankTap(true, { lat: 44.09, lon: -121.51 })).toEqual({ kind: 'point', lat: 44.09, lon: -121.51 });
    expect(tankTap(true, undefined)).toEqual({ kind: 'none' });
  });
});
