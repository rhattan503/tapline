import { describe, it, expect } from 'vitest';
import { renderScreen, type AppData } from '../../src/app/shell';
import type { Tree, Tank } from '../../src/domain/types';

const tree = (id: string, name: string): Tree => ({
  id, kind: 'tree', name, species: 'Bigleaf maple', lat: 44.1, lon: -121.5, tapPlan: 'yes', notes: '',
});
const tank: Tank = { id: 'tank', name: 'Driveway tank', lat: 44.09, lon: -121.51 };
const data = (over: Partial<AppData> = {}): AppData => ({
  role: 'operator', now: 1_700_000_000_000, trees: [tree('a', 'Maple <1>'), tree('b', 'Maple 2')], tank,
  status: { a: 'tapped' }, totalGallons: 12, lastVisit: {}, forecast: null, outlookScore: 6,
  ...over,
});

describe('renderScreen', () => {
  it('home shows the tapped count from the data', () => {
    const html = renderScreen({ screen: 'home' }, data());
    expect(html).toContain('field-home');
    expect(html).toMatch(/1 of 2\s*<span class="stat-unit">trees tapped<\/span>/);
  });
  it('tree route shows that tree, escaped', () => {
    const html = renderScreen({ screen: 'tree', treeId: 'a' }, data());
    expect(html).toContain('Maple &lt;1&gt;');
    expect(html).not.toContain('Maple <1>');
  });
  it('an unknown tree says so in words and offers the way home', () => {
    const html = renderScreen({ screen: 'tree', treeId: 'zzz' }, data());
    expect(html).toContain('That tree is not on your list');
    expect(html).toContain('href="#/"');
  });
  it('tank route without a tank explains how to get one', () => {
    const html = renderScreen({ screen: 'tank' }, data({ tank: undefined }));
    expect(html).toContain('No tank yet');
  });
  it('tank route shows the season total', () => {
    expect(renderScreen({ screen: 'tank' }, data({ role: 'owner' }))).toContain('12 gal this season');
  });
  it('map route draws the trees', () => {
    expect(renderScreen({ screen: 'map' }, data())).toContain('data-map-slot');
  });
  it('outlook route renders without a forecast', () => {
    expect(renderScreen({ screen: 'outlook' }, data()).length).toBeGreaterThan(0);
  });
  it('dashboard route without a model asks the owner to wait, not crash', () => {
    expect(renderScreen({ screen: 'dashboard' }, data({ role: 'owner' }))).toContain('Dashboard is still loading');
  });
  it('report route passes the prepared report through', () => {
    const html = renderScreen({ screen: 'report' }, data({ role: 'owner', reportHtml: '<article>R</article>' }));
    expect(html).toContain('srcdoc="&lt;article&gt;R&lt;/article&gt;"');
  });
  it('every screen except home links back home', () => {
    expect(renderScreen({ screen: 'trees' }, data())).toContain('href="#/"');
    expect(renderScreen({ screen: 'map' }, data())).toContain('class="back" href="#/"');
    expect(renderScreen({ screen: 'home' }, data())).not.toContain('class="back"');
  });
  it('every field screen has the bottom tabs with the current one marked; the dashboard has none', () => {
    const map = renderScreen({ screen: 'map' }, data());
    expect(map).toContain('class="tabs"');
    expect(map).toMatch(/href="#\/map" aria-current="page"/);
    expect(renderScreen({ screen: 'home' }, data())).toMatch(/href="#\/" aria-current="page"/);
    expect(renderScreen({ screen: 'dashboard' }, data({ role: 'owner' }))).not.toContain('class="tabs"');
  });
  it('tabs carry counts, rail headings, and a spoken count; experts get none', () => {
    const html = renderScreen({ screen: 'home' }, data());
    // One tree is untapped, so the Map says 1 and Today has at least that job.
    expect(html).toMatch(/href="#\/map"[^>]*>.*?<b class="tab-badge" aria-hidden="true">1<\/b><span class="visually-hidden">, 1 open<\/span>/);
    expect(html).toMatch(/href="#\/"[^>]*>.*?<b class="tab-badge"/);
    expect(html).toContain('<span class="tab-group" aria-hidden="true">Field</span>');
    expect(html).toContain('<span class="tab-group" aria-hidden="true">Season</span>');
    expect((html.match(/class="tab"/g) ?? []).length).toBe(5);
    expect(renderScreen({ screen: 'home' }, data({ role: 'expert' }))).not.toContain('tab-badge');
    expect(renderScreen({ screen: 'home' }, data({ status: { a: 'tapped', b: 'tapped' } }))).not.toMatch(/href="#\/map"[^>]*>[^<]*<svg.*?tab-badge/s);
  });
  it('home carries the tree list and its search on the same page', () => {
    const html = renderScreen({ screen: 'home' }, data());
    expect(html).toContain('data-filter');
    expect(html).toContain('href="#/tree/a"');
  });
});
