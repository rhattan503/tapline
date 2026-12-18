// Tests for the owner's "Export all data" builder (pure).
import { describe, expect, it } from 'vitest';
import { buildExport, type ExportInput } from '../../src/domain/export';

const input: ExportInput = {
  exportedAt: Date.UTC(2027, 1, 10, 20),
  trees: [{ id: 't1', kind: 'tree', name: 'Bigleaf, "big"', species: 'Bigleaf maple', lat: 44.1, lon: -121.4, tapPlan: 'yes', notes: '=HYPERLINK("x")' }],
  lines: [{ id: 'l1', name: 'Line A', tankId: 'k1', route: [{ lat: 44.1, lon: -121.4 }] }],
  tanks: [{ id: 'k1', name: 'Driveway tank', lat: 44.0, lon: -121.5 }],
  treeEvents: [{ id: 'e1', treeId: 't1', season: '2027', kind: 'tap', at: 1, by: 'u1', role: 'operator' }],
  tankEvents: [{ id: 'e2', tankId: 'k1', season: '2027', kind: 'collect', at: 2, by: 'u1', role: 'operator', gallons: 12 }],
  weatherDays: [{ date: '2027-02-05', lowF: 28, highF: 44, precipPct: 10 }],
  auditLog: [{ id: 'a1', at: 3, by: 'u0', role: 'owner', action: 'invite expert' }],
  photos: [{ id: 'p1', at: 4, by: 'u1', role: 'operator', data: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' }],
};

describe('buildExport', () => {
  it('puts every site, event, weather day and audit entry in the JSON', () => {
    const j = JSON.parse(buildExport(input).json);
    expect(j.trees).toHaveLength(1);
    expect(j.lines).toHaveLength(1);
    expect(j.tanks).toHaveLength(1);
    expect(j.treeEvents).toHaveLength(1);
    expect(j.tankEvents).toHaveLength(1);
    expect(j.weatherDays).toHaveLength(1);
    expect(j.auditLog).toHaveLength(1);
    expect(j.photos).toHaveLength(1);
    expect(j.photos[0].data).toBe('data:image/jpeg;base64,/9j/4AAQSkZJRg==');
    expect(j.exportedAt).toBe('2027-02-10T20:00:00.000Z');
  });
  it('gives one CSV per kind with a header row and one row per record', () => {
    const { csv } = buildExport(input);
    expect(Object.keys(csv).sort()).toEqual(['auditLog', 'lines', 'photos', 'tankEvents', 'tanks', 'treeEvents', 'trees', 'weatherDays']);
    expect(csv.tankEvents!.split('\r\n')).toHaveLength(2);
    expect(csv.tankEvents!.split('\r\n')[0]).toContain('gallons');
  });
  it('quotes commas and quotes so a cell never splits', () => {
    expect(buildExport(input).csv.trees).toContain('"Bigleaf, ""big"""');
  });
  it('neutralizes cells a spreadsheet would run as a formula', () => {
    expect(buildExport(input).csv.trees).toContain("'=HYPERLINK");
  });
  it('still writes a header for an empty kind', () => {
    const e = buildExport({ ...input, auditLog: [] });
    expect(e.csv.auditLog).toBe('id,at,by,role,action,target');
  });
});

describe('buildExport photos', () => {
  it('lists each photo in the CSV by size only, never the picture itself', () => {
    const { csv } = buildExport(input);
    const [head, row] = csv.photos!.split('\r\n');
    expect(head).toBe('id,at,serverAt,by,role,bytes');
    expect(row).toBe('p1,4,,u1,operator,10');
    expect(csv.photos).not.toContain('base64');
  });
  it('still writes the photos header when there are none', () => {
    expect(buildExport({ ...input, photos: [] }).csv.photos).toBe('id,at,serverAt,by,role,bytes');
  });
});
