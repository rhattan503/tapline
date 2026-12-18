// Behavior the app wiring depends on: expert measure and check, gallons precision, export numbers,
// a stale forecast, and who sees the season total.
import { describe, expect, it } from 'vitest';
import { resolveAction } from '../../src/app/actions';
import { renderScreen } from '../../src/app/shell';
import { buildTreeEvent } from '../../src/domain/events';
import { buildExport } from '../../src/domain/export';
import { renderOutlook } from '../../src/ui/field/outlook';
import { renderTreeSheet } from '../../src/ui/field/tree';
import { validateTankLog } from '../../src/ui/field/logform';

const stamp = { id: 'e1', season: '2026-27', at: 1, by: 'u', treeId: 't' };
const tree = { id: 't', kind: 'tree' as const, name: 'M', species: 's', lat: 44.1, lon: -121.6, tapPlan: 'yes' as const, notes: '' };

describe('expert tree entries', () => {
  it('builds note, problem, measure and check, and nothing that changes a tap', () => {
    for (const action of ['note', 'problem', 'measure', 'check']) {
      expect(buildTreeEvent({ ...stamp, role: 'expert', action })?.kind).toBe(action);
    }
    for (const action of ['tap', 'pause', 'resume', 'remove']) {
      expect(buildTreeEvent({ ...stamp, role: 'expert', action })).toBeNull();
    }
  });
  it('offers experts those four on the tree sheet', () => {
    const html = renderTreeSheet({ tree, status: 'tapped', role: 'expert', now: 1 });
    expect([...html.matchAll(/data-action="([^"]+)"/g)].map((m) => m[1])).toEqual(
      ['tree-check', 'tree-note', 'tree-problem', 'tree-measure']);
  });
  it('resolves the measure button', () => {
    expect(resolveAction('tree-measure', { treeId: 't' })).toEqual({ kind: 'log', target: 'tree', treeId: 't', action: 'measure' });
  });
});

describe('gallons', () => {
  const v = (gallons: string) => validateTankLog({ kind: 'collect', gallons, role: 'operator' });
  it('takes up to two decimals, which is what the server accepts', () => {
    expect(v('2.25')).toEqual({ ok: true, gallons: 2.25 });
    expect(v('.5')).toEqual({ ok: true, gallons: 0.5 });
    expect(v('2.125').ok).toBe(false);
  });
});

describe('CSV export', () => {
  it('keeps a negative number a number and still defuses a formula in text', () => {
    const { csv } = buildExport({
      exportedAt: 0, lines: [], tanks: [], treeEvents: [], tankEvents: [], auditLog: [], photos: [],
      trees: [{ ...tree, notes: '-2+3' }],
      weatherDays: [{ date: '2027-01-01', lowF: -4, highF: 40 }],
    });
    expect(csv.trees).toContain(',-121.6,');
    expect(csv.trees).toContain("'-2+3");
    expect(csv.weatherDays).toContain('2027-01-01,-4,40,');
  });
});

describe('an old forecast', () => {
  const days = [{ date: '2027-02-01', lowF: 20, highF: 44 }, { date: '2027-02-05', lowF: 28, highF: 44 }];
  const at = Date.parse('2027-02-05T20:00:00Z');
  it('drops days that have passed, so today is today', () => {
    const html = renderOutlook({ forecast: { days, fetchedAt: at, stale: true }, role: 'operator', now: at });
    expect(html).not.toContain('data-day="2027-02-01"');
    expect(html).toContain('Today');
  });
  it('says it is out of date when every day has passed', () => {
    const html = renderOutlook({ forecast: { days, fetchedAt: at, stale: true }, role: 'operator', now: at + 9 * 86_400_000 });
    expect(html).toContain('out of date');
    expect(html).not.toContain('data-action=');
  });
});

describe('season total and report', () => {
  const data = { now: 1, trees: [], tank: { id: 'tank', name: 'T', lat: 0, lon: 0 }, status: {}, totalGallons: 12,
    lastVisit: {}, forecast: null, outlookScore: 0 };
  it('shows the total to owners only', () => {
    expect(renderScreen({ screen: 'tank' }, { ...data, role: 'owner' })).toContain('12 gal this season');
    for (const role of ['operator', 'expert'] as const) {
      expect(renderScreen({ screen: 'tank' }, { ...data, role })).not.toContain('gal this season');
    }
  });
  it('puts the report in a sealed frame, not into the page', () => {
    const html = renderScreen({ screen: 'report' }, { ...data, role: 'owner', reportHtml: '<style>body{}</style><p>"R"</p>' });
    expect(html).toContain('<iframe'); // keel:allow-rule asserts the frame is present
    expect(html).toContain('sandbox=""');
    expect(html).not.toContain('<style>');
  });
});
