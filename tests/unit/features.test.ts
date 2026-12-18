import { describe, expect, it } from 'vitest';
import { seasonCsv, seasonTotals } from '../../src/domain/seasonLog';
import { validateTankLog } from '../../src/ui/field/logform';
import { renderEntry } from '../../src/ui/field/entry';
import { renderTreeSheet } from '../../src/ui/field/tree';
import type { TankEvent } from '../../src/domain/types';

const ev = (o: Partial<TankEvent> & { id: string }): TankEvent => ({ tankId: 't', season: '2026-27', kind: 'collect', at: 1_800_000_000_000, by: 'u', role: 'owner', ...o });

describe('season log', () => {
  const events = [ev({ id: 'a', gallons: 40 }), ev({ id: 'a', gallons: 40 }), ev({ id: 'b', kind: 'boil', gallons: 40, syrup: 1 }), ev({ id: 'c', kind: 'bottle', gallons: 1 }), ev({ id: 'd', season: '2025-26', gallons: 10 })];
  it('totals each season once per event, newest first', () => {
    const t = seasonTotals(events);
    expect(t.map((x) => x.season)).toEqual(['2026-27', '2025-26']);
    expect(t[0]).toMatchObject({ collected: 40, sapBoiled: 40, syrupMade: 1, bottled: 1, boils: 1 });
  });
  it('writes a CSV with numbers as numbers and text guarded', () => {
    const csv = seasonCsv([ev({ id: 'x', gallons: 5, note: '=HYPERLINK("x")' }), ev({ id: 'y', kind: 'bottle', gallons: 1, note: 'a, b' })], () => '2026-12-17').split('\r\n');
    expect(csv[0]).toBe('season,date,event,gallons,syrup_gallons,brix,note');
    expect(csv[1]).toContain(',Collected,5,,,"\'=HYPERLINK(""x"")"');
    expect(csv[2]).toContain(',Bottled,1,,,"a, b"');
  });
});

describe('bottling and trunk width', () => {
  it('bottling needs gallons', () => {
    expect(validateTankLog({ kind: 'bottle', gallons: '', role: 'owner' }).ok).toBe(false);
    expect(validateTankLog({ kind: 'bottle', gallons: '2.5', role: 'operator' }).ok).toBe(true);
    expect(renderEntry({ target: 'tank', action: 'bottle', tankId: 't' })).toContain('Syrup bottled, gallons');
  });
  const tree = { id: 't1', kind: 'tree', name: 'Oak', species: 'Bigleaf', lat: 44.1, lon: -121.5, tapPlan: 'yes', notes: '', dbhIn: 20 } as never;
  it('the tree sheet shows the trunk width and what it holds; experts only read', () => {
    const owner = renderTreeSheet({ tree, status: 'untapped', role: 'owner', now: 0 } as never);
    expect(owner).toContain('name="dbh"'); expect(owner).toContain('2 taps');
    const expert = renderTreeSheet({ tree, status: 'untapped', role: 'expert', now: 0 } as never);
    expect(expert).not.toContain('name="dbh"'); expect(expert).toContain('Trunk 20 in');
  });
});

import { propertyRollup } from '../../src/domain/geo';
import { renderRollup } from '../../src/ui/owner/rollup';
describe('project rollup', () => {
  const t = (id: string, lat: number) => ({ id, name: id, kind: 'tree', species: 'Bigleaf', lat, lon: -121.5, tapPlan: 'yes', notes: '' }) as never;
  const trees = [t('a1', 44.1), t('a2', 44.1001), t('b1', 44.2)];
  it('counts trees by property and rolls them up under the project name', () => {
    const rows = propertyRollup(trees, { a1: 'tapped', b1: 'paused' }, [{ id: 'a1', name: 'House' }]);
    expect(rows).toEqual([{ name: 'House', trees: 2, tapped: 1, untapped: 1, paused: 0 }, { name: 'Patch B', trees: 1, tapped: 0, untapped: 0, paused: 1 }]);
    const html = renderRollup('Sample Ridge', rows, { season: '2026-27', collected: 40, sapBoiled: 40, syrupMade: 1, bottled: 1, boils: 1 });
    expect(html).toContain('Sample Ridge rollup'); expect(html).toContain('<td>3</td>'); expect(html).toContain('not split by property');
  });
});

import { soonList, SOON_MARK } from '../../src/app/updates';
describe('fixes', () => {
  it('an emptied Coming soon list stays empty once the owner has changed it', () => {
    expect(soonList([]).length).toBeGreaterThan(0);
    expect(soonList([{ id: SOON_MARK, title: 'custom', about: '', at: 0 }])).toEqual([]);
    expect(soonList([{ id: SOON_MARK, title: 'custom', about: '', at: 0 }, { id: 'a', title: 'A', about: '', at: 2 }]).map((r) => r.id)).toEqual(['a']);
  });
  it('metrics ignore forecast days that have not happened', async () => {
    const { metricsModel } = await import('../../src/ui/field/metricsModel');
    const m = metricsModel([], { treeEvents: [], tankEvents: [] }, '2026-27', [{ date: '2026-12-16', lowF: 20, highF: 40 } as never, { date: '2026-12-25', lowF: 20, highF: 40 } as never], Date.parse('2026-12-17T20:00:00Z'));
    expect(m.days.map((d) => d.date)).toEqual(['2026-12-16']);
  });
});

describe('rollup with removed trees', () => {
  it('keeps patch letters from the full tree list and counts only live trees', () => {
    const t = (id: string, lat: number) => ({ id, kind: 'tree', name: id, species: '', lat, lon: -121.5, tapPlan: 'maybe', notes: '' }) as never;
    const rows = propertyRollup([t('a', 44.1), t('b', 44.1001), t('c', 44.3)], { a: 'removed', b: 'tapped', c: 'untapped' });
    expect(rows.map((r) => r.name)).toEqual(['Patch A', 'Patch B']);
    expect(rows[0]).toMatchObject({ trees: 1, tapped: 1 });
  });
});
