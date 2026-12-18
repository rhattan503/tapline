// Tests for the owner dashboard markup (pure string output).
import { describe, expect, it } from 'vitest';
import { renderDashboard } from '../../src/ui/owner/dashboard';
import type { DashboardModel } from '../../src/ui/owner/dashboardModel';

const model: DashboardModel = {
  statCards: [
    { label: 'Planned trees tapped', value: '12 of 26', sub: 'Season 2027' },
    { label: 'Gallons collected', value: '40', sub: 'All tanks' },
  ],
  bars: [{ label: 'Line A', gallons: 30 }, { label: 'Line B', gallons: 10 }],
  rows: [
    { tree: { id: 't1', kind: 'tree', name: 'Bigleaf <1>', species: 'Bigleaf maple', lat: 0, lon: 0, tapPlan: 'yes', notes: '' }, status: 'tapped', lastAt: Date.UTC(2027, 1, 3, 20) },
    { tree: { id: 't2', kind: 'tree', name: 'Bigleaf 2', species: 'Bigleaf maple', lat: 0, lon: 0, tapPlan: 'maybe', notes: '' }, status: 'untapped' },
  ],
  flags: [{ id: 'e1', treeId: 't1', season: '2027', kind: 'problem', at: Date.UTC(2027, 1, 5, 20), by: 'u', role: 'operator', note: 'Leak at <spout>' }],
  calibration: [{ date: '2027-02-05', gallons: 12, lowF: 28, highF: 44, score: 7, flow: 6, match: 'spot' }],
};

describe('renderDashboard', () => {
  it('shows each stat card with its label and value', () => {
    const html = renderDashboard(model);
    expect(html).toContain('Planned trees tapped');
    expect(html).toContain('12 of 26');
    expect((html.match(/class="stat-card"/g) ?? []).length).toBe(2);
  });
  it('writes gallons beside every bar so meaning is never the bar alone', () => {
    const html = renderDashboard(model);
    expect(html).toContain('Line A');
    expect(html).toContain('30 gal');
    expect(html).toContain('10 gal');
  });
  it('lists trees with their status in words and escapes names', () => {
    const html = renderDashboard(model);
    expect(html).toContain('Tapped');
    expect(html).toContain('Not tapped yet');
    expect(html).toContain('Bigleaf &lt;1&gt;');
    expect(html).not.toContain('<1>');
  });
  it('lists open problems, escaped', () => {
    const html = renderDashboard(model);
    expect(html).toContain('Leak at &lt;spout&gt;');
    expect(html).not.toContain('<spout>');
  });
  it('shows the forecast check with words for the match', () => {
    const html = renderDashboard(model);
    expect(html).toContain('2027-02-05');
    expect(html).toContain('Spot on');
    expect(html).toContain('7 of 10');
  });
  it('says so plainly when there is nothing yet', () => {
    const empty: DashboardModel = { statCards: [], bars: [], rows: [], flags: [], calibration: [] };
    const html = renderDashboard(empty);
    expect(html).toContain('No gallons yet');
    expect(html).toContain('No open problems');
    expect(html).not.toContain('<table><thead></thead>');
  });
  it('has no scripts', () => {
    expect(renderDashboard(model)).not.toMatch(/<script/i);
  });
});
