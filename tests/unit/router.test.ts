import { describe, it, expect } from 'vitest';
import { resolveRoute } from '../../src/app/router';

describe('resolveRoute', () => {
  it('sends an empty hash to home', () => {
    expect(resolveRoute('', 'operator')).toEqual({ screen: 'home' });
    expect(resolveRoute('#/', 'expert')).toEqual({ screen: 'home' });
  });
  it('opens field screens for every role', () => {
    for (const role of ['owner', 'operator', 'expert'] as const) {
      expect(resolveRoute('#/tank', role)).toEqual({ screen: 'tank' });
      expect(resolveRoute('#/trees', role)).toEqual({ screen: 'trees' });
      expect(resolveRoute('#/map', role)).toEqual({ screen: 'map' });
      expect(resolveRoute('#/outlook', role)).toEqual({ screen: 'outlook' });
      expect(resolveRoute('#/metrics', role)).toEqual({ screen: 'metrics' });
      expect(resolveRoute('#/settings', role)).toEqual({ screen: 'settings' });
      expect(resolveRoute('#/updates', role)).toEqual({ screen: 'updates' });
    }
  });
  it('reads a tree id and decodes it', () => {
    expect(resolveRoute('#/tree/maple-1%20a', 'operator')).toEqual({ screen: 'tree', treeId: 'maple-1 a' });
  });
  it('keeps owner screens for the owner only', () => {
    expect(resolveRoute('#/owner', 'owner')).toEqual({ screen: 'dashboard' });
    expect(resolveRoute('#/gaia', 'operator')).toEqual({ screen: 'gaia' });
    expect(resolveRoute('#/gaia', 'expert')).toEqual({ screen: 'home' });
    expect(resolveRoute('#/owner/report', 'owner')).toEqual({ screen: 'report' });
    expect(resolveRoute('#/owner', 'operator')).toEqual({ screen: 'home' });
    expect(resolveRoute('#/owner/report', 'expert')).toEqual({ screen: 'home' });
  });
  it('falls back to home for anything unknown', () => {
    expect(resolveRoute('#/nope', 'owner')).toEqual({ screen: 'home' });
    expect(resolveRoute('#/tree/', 'owner')).toEqual({ screen: 'home' });
  });
});

describe('compass route', () => {
  it('opens for everyone, with or without a point', () => {
    expect(resolveRoute('#/compass', 'expert')).toEqual({ screen: 'compass' });
    expect(resolveRoute('#/compass/t%201', 'operator')).toEqual({ screen: 'compass', targetId: 't 1' });
  });
});
