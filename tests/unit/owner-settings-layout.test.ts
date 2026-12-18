import { describe, expect, it } from 'vitest';
import { renderLandGroup, renderPeopleGroup, ownerGroup } from '../../src/ui/owner/admin';
import { renderExportCard } from '../../src/ui/owner/exportCard';
import { renderSettings } from '../../src/ui/settings';
import { UPDATES } from '../../src/app/updates';

const folds = (html: string): string[] => [...html.matchAll(/<summary><h2>(?:<svg.*?<\/svg>|<span.*?<\/span>)?([^<]*)<\/h2>/g)].map((m) => m[1]!);
const me = { email: 'a@example.org', role: 'owner' } as never;

describe('Owner dashboard groups', () => {
  it('lists folds alphabetically inside a group', () => {
    const html = renderLandGroup({ selfUid: 'u', formKey: 0, patches: [{ anchor: 'a', name: '', letter: 'A', count: 2, sample: 'x' }], tidy: { pairs: [], orphanEvents: 0, noPlace: 0 } } as never);
    const t = folds(html);
    expect(t).toEqual([...t].sort((x, y) => x.localeCompare(y)));
    expect(t).toEqual(['Properties', 'Tidy', 'Trees from Gaia']);
  });
  it('sharing folds are alphabetical and collapsed unless a copy is due', () => {
    const html = renderExportCard(Date.now(), Date.now());
    const t = folds(html);
    expect(t).toEqual([...t].sort((x, y) => x.localeCompare(y)));
    expect(html).not.toContain('<details class="dash-fold" open>');
  });
  it('a group has a labelled region and vanishes when empty', () => {
    expect(ownerGroup('x', 'Title', '')).toBe('');
    const html = renderPeopleGroup({ selfUid: 'u', formKey: 0 } as never);
    expect(html).toContain('aria-labelledby="og-people"');
    expect(html).toContain('id="og-people"');
  });
});

describe('Settings folds', () => {
  const html = renderSettings(me, { theme: 'light', view: 'tablet', units: 'imperial' });
  it('keeps every setting, grouped in folds, with this device open', () => {
    expect(folds(html)).toEqual(['On this device', 'Account', 'Oregon State University']);
    expect(html).toMatch(/<details class="dash-fold settings-fold" open><summary><h2>On this device/);
    expect((html.match(/<details/g) ?? []).length).toBe(3);
    for (const a of ['theme-light', 'view-tablet', 'units-imperial', 'sign-out']) expect(html).toContain(`data-action="${a}`);
    expect(html).toContain('href="/accessibility.html"');
  });
});

describe('Latest updates entry', () => {
  it('has the entry, with a unique id', () => {
    expect(UPDATES.some((u) => u.id === 'owner-settings-tidy')).toBe(true);
    expect(new Set(UPDATES.map((u) => u.id)).size).toBe(UPDATES.length);
  });
});
