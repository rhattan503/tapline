import { describe, it, expect } from 'vitest';
import { buildResearchExport } from '../../src/domain/research';
import type { Tree, TreeEvent, TankEvent } from '../../src/domain/types';

const tree = (id: string, name: string, extra: Partial<Tree> = {}): Tree =>
  ({ id, kind: 'tree', name, species: 'Bigleaf maple', lat: 44.12349, lon: -121.49876, eleM: 347, tapPlan: 'yes', notes: 'The owner said this one is by the gate', ...extra });
const base = {
  exportedAt: 1_700_000_000_000, tanks: [], weatherDays: [{ date: '2026-01-05', lowF: 28, highF: 41, precipPct: 10 }],
  dateOf: (ms: number) => new Date(ms).toISOString().slice(0, 10),
};
const tev = (kind: TreeEvent['kind'], treeId: string, at: number): TreeEvent =>
  ({ id: `e${at}`, treeId, season: '2026', kind, at, by: 'uid-secret', role: 'operator', note: 'private words' });
const kev = (gallons: number, at: number): TankEvent =>
  ({ id: `k${at}`, tankId: 'k', season: '2026', kind: 'collect', at, by: 'uid-secret', role: 'operator', gallons, note: 'private' });

describe('research export', () => {
  const day = Date.parse('2026-01-05T20:00:00Z');
  const out = buildResearchExport({ ...base, trees: [tree('a', 'Bigleaf 30”'), tree('b', '3 trees 10”'), { ...tree('c', 'tank'), kind: 'task' }],
    treeEvents: [tev('tap', 'a', day), tev('note', 'a', day)], tankEvents: [kev(4.5, day)] });

  it('codes the trees, skips tasks, and reads the diameter from the name', () => {
    const rows = out.csv.trees.split('\r\n');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toContain('T001,Bigleaf maple,,yes'); // the group pin is flagged and gives no diameter
    expect(rows[2]).toContain('T002,Bigleaf maple,30,no');
  });
  it('rounds the position to about a kilometre and the elevation to 10 m', () => {
    expect(out.csv.trees).toContain('44.12,-121.5,350');
    expect(out.csv.trees).not.toContain('44.1234');
  });
  it('carries no names, ids, notes or photos anywhere', () => {
    const all = Object.values(out.csv).join('\n') + out.readme;
    for (const secret of ['uid-secret', 'private', 'Sam Example', 'gate', 'Bigleaf 30']) expect(all).not.toContain(secret);
  });
  it('keeps only tap-type tree events and joins weather by date', () => {
    expect(out.csv.taps.split('\r\n')).toEqual(['season,date,tree,event', '2026,2026-01-05,T002,tap']);
    expect(out.csv.collections.split('\r\n')[1]).toBe('2026,2026-01-05,4.5,,28,41,10');
  });
  it('prefers the width typed for the tree, and lists each tree sugar reading by code', () => {
    const o = buildResearchExport({ ...base, trees: [tree('a', 'Bigleaf 30”', { dbhIn: 22 }), tree('b', 'Plain')],
      treeEvents: [{ ...tev('measure', 'a', day), brix: 1.4 }, { ...tev('measure', 'b', day + 1000), brix: 1.1 }, tev('measure', 'b', day + 2000)], tankEvents: [] });
    expect(o.csv.trees.split('\r\n')[1]).toContain('T001,Bigleaf maple,22,no');
    expect(o.csv.readings.split('\r\n')).toEqual(['season,date,tree,brix,sap_gal,tap_holes,tap_height_in,collection', '2026,2026-01-05,T001,1.4,,,,', '2026,2026-01-05,T002,1.1,,,,']);
    expect(o.csv.readings).not.toContain('private');
  });
  it('carries sap, holes, height and collection from a tree measurement', () => {
    const o = buildResearchExport({ ...base, trees: [tree('a', 'Plain')], tankEvents: [],
      treeEvents: [{ ...tev('measure', 'a', day), sapGal: 1.5, holes: 2, heightIn: 36, system: 'vacuum' }] });
    expect(o.csv.readings.split('\r\n')[1]).toBe('2026,2026-01-05,T001,,1.5,2,36,vacuum');
  });
  it('says what is not in it yet', () => {
    expect(out.readme).toContain('Brix');
    expect(out.readme).toContain('not per tree');
  });
});
