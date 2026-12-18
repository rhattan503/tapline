import { describe, it, expect, afterEach } from 'vitest';
import { setUnits, tempWords } from '../../src/domain/units';
import { renderFieldHome } from '../../src/ui/field/home';

const base = { role: 'operator' as const, outlookScore: 7, treesTapped: 12, treesTotal: 46, firstRun: false };

describe('field home', () => {
  it('shows the quick actions with data-action hooks, and the outlook chip', () => {
    const html = renderFieldHome(base);
    for (const a of ['add-point-quick', 'find-tree', 'open-tank', 'open-map', 'open-outlook']) expect(html).toContain(`data-action="${a}"`);
    expect((html.match(/class="tile /g) ?? []).length).toBe(4);
    expect(renderFieldHome({ ...base, role: 'expert' })).not.toContain('add-point-quick'); // experts do not add points
  });
  it('says how many trees are tapped in words', () => {
    expect(renderFieldHome(base)).toMatch(/12 of 46\s*<span class="stat-unit">trees tapped<\/span>/);
  });
  it('shows the outlook score on the outlook chip', () => {
    expect(renderFieldHome(base)).toMatch(/Sap outlook <b>7 of 10<\/b>/);
  });
  it('shows a first-run hint only on first run', () => {
    expect(renderFieldHome({ ...base, firstRun: true })).toContain('class="hint"');
    expect(renderFieldHome(base)).not.toContain('class="hint"');
  });
  it('gives experts the same three actions for looking, with a view-only note', () => {
    const html = renderFieldHome({ ...base, role: 'expert' });
    expect(html).toContain('data-action="open-map"');
    expect(html).toContain('view only');
  });
  it('clamps a bad score into 0 to 10', () => {
    expect(renderFieldHome({ ...base, outlookScore: 99 })).toContain('10 of 10');
    expect(renderFieldHome({ ...base, outlookScore: -3 })).toContain('0 of 10');
  });
});

import { nextJob } from '../../src/ui/field/home';

describe('next job on the home screen', () => {
  const day = 86_400_000;
  const s = { ...base, treesTapped: 0, treesTotal: 31, treesLeft: 31, hasTank: true, now: 10 * day };
  it('says how many trees are left to tap and makes that the big button', () => {
    expect(nextJob(s)).toMatchObject({ action: 'find-tree', label: 'Tap the 31 trees left', headline: '31 trees left to tap' });
    const html = renderFieldHome(s);
    expect(html).toContain('tile-primary');
    expect(html).toContain('31 trees left to tap');
    expect(html).not.toContain('>Find a tree<'); // the same job, so no second button for it
    expect(html).toContain('data-action="open-tank"');
    expect((html.match(/class="tile /g) ?? []).length).toBe(4);
  });
  it('says "1 tree" for one tree', () => {
    expect(nextJob({ ...s, treesLeft: 1 })!.label).toBe('Tap the 1 tree left');
  });
  it('moves on to collecting once everything is tapped and nothing has been collected today', () => {
    const done = { ...s, treesTapped: 31, treesLeft: 0 };
    expect(nextJob(done)).toMatchObject({ action: 'open-tank', label: 'Collect sap' });
    expect(nextJob({ ...done, lastCollectAt: 10 * day - 3_600_000 })).toBeNull(); // collected an hour ago
    expect(nextJob({ ...done, lastCollectAt: 8 * day })).not.toBeNull(); // two days ago
    expect(nextJob({ ...done, hasTank: false })).toBeNull();
  });
  it('gives experts and empty sugarbushes no job', () => {
    expect(nextJob({ ...s, role: 'expert' })).toBeNull();
    expect(nextJob({ ...s, treesTotal: 0, treesLeft: 0 })).toBeNull();
  });
  it('shows progress as a bar a screen reader can read', () => {
    const html = renderFieldHome({ ...base, treesTapped: 12, treesTotal: 48 });
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="25"');
    expect(html).toContain('style="width:25%"');
  });
});

describe('today weather line', () => {
  it('says the outlook in words with the night and day temperatures', () => {
    const html = renderFieldHome({ ...base, weather: { label: 'Good run', lowF: 25.6, highF: 44 } });
    expect(html).toContain('Good run today: low 26°F, high 44°F');
  });
  it('shows no line when there is no forecast', () => {
    expect(renderFieldHome(base)).not.toContain('hero-weather');
  });
});

import { renderSapDays, sapDayTip } from '../../src/ui/field/home';
describe('sap days ahead', () => {
  const days = [
    { date: '2026-12-16', label: 'Good run', lowF: 25, highF: 44 },
    { date: '2026-12-17', label: 'No freeze', lowF: 38, highF: 50 },
    { date: '2026-12-18', label: 'Weak', lowF: 30, highF: 36 },
  ];
  it('counts the good days and says each day in words', () => {
    const html = renderSapDays(days, '2026-12-16');
    expect(html).toContain('1 good sap day in the next 3');
    expect(html).toContain('Today');
    expect(html).toContain('No freeze');
    expect(html).toContain('Fri 18');
  });
  it('draws one bar a day, tallest for a good run, as a labelled group', () => {
    const html = renderSapDays(days, '2026-12-16');
    expect((html.match(/class="sapbar /g) ?? []).length).toBe(3);
    expect(html).toContain('class="sapbars" role="group"');
    expect(html).not.toContain('aria-hidden="true"><span class="sapbar');
    expect(html).toContain('<i style="height:100%"');
    expect(html).toContain('<em>Wed</em>');
    expect(html).not.toContain('<em>Tod</em>');
    expect(html).toContain('<i style="height:55%"');
    expect(html).toContain('<i style="height:18%"');
  });
  it('says so when no day is good, and shows nothing with no forecast', () => {
    expect(renderSapDays(days.slice(1), '2026-12-16')).toContain('No good sap days in the next 2');
    expect(renderSapDays([], '2026-12-16')).toBe('');
  });
  it('appears on Today only when a forecast is passed in', () => {
    expect(renderFieldHome({ ...base, ahead: days, todayDate: '2026-12-16' })).toContain('Sap days ahead');
    expect(renderFieldHome(base)).not.toContain('Sap days ahead');
  });
});

describe('sap days: the night decides the day', () => {
  const d = (date: string, label: string, lowF: number, highF: number, lowIsTonight?: boolean) => ({ date, label, lowF, highF, lowIsTonight });
  it('says tonight\'s low and what it means for tomorrow', () => {
    const html = renderSapDays([d('2026-12-16', 'Weak', 33, 41), d('2026-12-17', 'Good run', 27, 44)], '2026-12-16');
    expect(html).toContain("Tonight's low is 27°F, so tomorrow looks <b>good run</b>");
    expect(html).toContain('Night 27° → day 44°F');
  });
  it('is honest when today\'s own night has already passed', () => {
    const html = renderSapDays([d('2026-12-16', 'Weak', 30, 41, true), d('2026-12-17', 'Good run', 30, 44, true)], '2026-12-16');
    expect(html).toContain("uses tonight's low 30°F");
    expect(html).not.toContain("Tonight's low is");
  });
  it('says it is a rule of thumb', () => {
    expect(renderSapDays([d('2026-12-16', 'Weak', 33, 41)], '2026-12-16')).toContain('rule of thumb, not a promise');
  });
});

describe('sap days: named by date', () => {
  it('in the evening the forecast starts tomorrow, and the list says so', () => {
    const html = renderSapDays([{ date: '2026-12-17', label: 'Good run', lowF: 27, highF: 44 }, { date: '2026-12-18', label: 'Weak', lowF: 33, highF: 41 }], '2026-12-16');
    expect(html).not.toContain('>Today<');
    expect(html).toContain('Tomorrow');
    expect(html).toContain("Tonight's low is 27°F");
  });
  it('makes no tonight claim when tomorrow is not in the forecast', () => {
    expect(renderSapDays([{ date: '2026-12-19', label: 'Weak', lowF: 33, highF: 41 }], '2026-12-16')).not.toContain("Tonight's low is");
  });
});

import { greeting, needsYou, statusLine } from '../../src/ui/field/home';
import { daysOut } from '../../src/domain/outlook';

describe('greeting, status line and Needs you', () => {
  const noon = Date.parse('2026-12-17T20:00:00Z'); // noon Pacific
  const s = { role: 'operator' as const, outlookScore: 7, treesTapped: 12, treesTotal: 46, treesLeft: 34, firstRun: false, now: noon, todayDate: '2026-12-17' };
  it('greets by the Pacific hour', () => {
    expect(greeting(Date.parse('2026-12-17T16:00:00Z'))).toBe('Good morning'); // 8am
    expect(greeting(noon)).toBe('Good afternoon');
    expect(greeting(Date.parse('2026-12-18T03:00:00Z'))).toBe('Good evening'); // 7pm
    expect(greeting(undefined)).toBe('');
  });
  it('lists trees left, and a good day tomorrow, in that order', () => {
    const items = needsYou({ ...s, ahead: [{ date: '2026-12-18', label: 'Good run', lowF: 28, highF: 41 }] });
    expect(items.map((i) => i.action)).toEqual(['find-tree', 'open-outlook']);
    expect(statusLine({ ...s, ahead: [{ date: '2026-12-18', label: 'Good run', lowF: 28, highF: 41 }] })).toBe('2 things need you');
  });
  it('puts overdue collection first', () => {
    const items = needsYou({ ...s, treesLeft: 0, hasTank: true, lastCollectAt: noon - 3 * 86_400_000 });
    expect(items[0]).toMatchObject({ action: 'open-tank', label: 'Collect sap' });
  });
  it('says nothing needs you when all is done, and gives experts none', () => {
    expect(statusLine({ ...s, treesLeft: 0 })).toBe('Nothing needs you right now');
    expect(needsYou({ ...s, role: 'expert' })).toEqual([]);
  });
  it('renders the card with a count and row hooks, and no card when empty', () => {
    const html = renderFieldHome(s);
    expect(html).toContain('Needs you (1)');
    expect(html).toContain('class="needs-row" data-action="find-tree"');
    expect(renderFieldHome({ ...s, treesLeft: 0 })).not.toContain('class="needs"');
  });
  it('counts days out by the calendar, so a late-starting forecast is not trusted as near', () => {
    expect(daysOut('2026-12-17', '2026-12-17')).toBe(0);
    expect(daysOut('2026-12-17', '2026-12-21')).toBe(4);
    expect(daysOut('2026-12-30', '2027-01-02')).toBe(3);
  });
});

import { parseMode, resolveMode } from '../../src/app/mode';
describe('season mode', () => {
  it('ignores a stored mode for experts', () => {
    const html = renderFieldHome({ ...base, role: 'expert', mode: 'boiling', hasTank: true, treesTotal: 4 });
    expect(html).not.toContain('log-boil');
  });
  it('parses anything unreadable as auto and follows the trees on auto', () => {
    expect(parseMode('boiling')).toBe('boiling');
    expect(parseMode('nonsense')).toBe('auto');
    expect(parseMode(null)).toBe('auto');
    expect(resolveMode('auto', 3)).toBe('tapping');
    expect(resolveMode('auto', 0)).toBe('collecting');
    expect(resolveMode('boiling', 3)).toBe('boiling');
  });
  it('shows the switch with the picked mode pressed, none for experts or no trees', () => {
    const html = renderFieldHome({ ...base, mode: 'collecting', hasTank: true, treesLeft: 5 });
    expect(html).toMatch(/data-action="mode-collecting" aria-pressed="true"/);
    expect(html).toMatch(/data-action="mode-auto" aria-pressed="false"/);
    expect(renderFieldHome({ ...base, role: 'expert' })).not.toContain('mode-switch');
    expect(renderFieldHome({ ...base, treesTotal: 0 })).not.toContain('mode-switch');
  });
  it('colours the job of the moment but keeps the tiles in one alphabetical order', () => {
    const boil = renderFieldHome({ ...base, mode: 'boiling', hasTank: true, treesLeft: 5 });
    const bt = boil.slice(boil.indexOf('class="tiles"'));
    expect(bt.indexOf('data-action="log-boil"')).toBeLessThan(bt.indexOf('data-action="open-tank"'));
    expect(bt).toMatch(/tile btn-field tile-primary" data-action="log-boil"/);
    expect(boil).toContain('Boil day');
    const col = renderFieldHome({ ...base, mode: 'collecting', hasTank: true, treesLeft: 5 });
    const tiles = col.slice(col.indexOf('class="tiles"'));
    const order = ['add-point-quick', 'find-tree', 'open-map', 'open-tank'].map((a) => tiles.indexOf(`data-action="${a}"`));
    expect(order).toEqual([...order].sort((a, b) => a - b)); // Add a point, Find a tree, Map, Tank
    expect(order.every((i) => i > -1)).toBe(true);
    expect(tiles).toMatch(/tile btn-field tile-primary" data-action="open-tank"/);
    expect(col).not.toContain('log-boil');
  });
  it('offers no boil button without a tank', () => {
    expect(renderFieldHome({ ...base, mode: 'boiling', hasTank: false, treesLeft: 5 })).not.toContain('log-boil');
  });
});

import { renderNeedsBar } from '../../src/ui/field/tabs';
import { weekLine } from '../../src/ui/field/tank';
import { renderInstallBanner } from '../../src/domain/install';
import { renderTreeRows } from '../../src/ui/field/treeList';
describe('field polish', () => {
  it('shows the needs bar off Today only, with the count in words', () => {
    expect(renderNeedsBar({ screen: 'map' }, 2)).toContain('2 need you');
    expect(renderNeedsBar({ screen: 'map' }, 1)).toContain('1 needs you');
    expect(renderNeedsBar({ screen: 'home' }, 2)).toBe('');
    expect(renderNeedsBar({ screen: 'map' }, 0)).toBe('');
  });
  it('sums the last seven days on the tank screen', () => {
    const days = Array.from({ length: 9 }, (_, i) => ({ date: `2026-12-${10 + i}`, tapped: 0, gallons: i === 0 ? 50 : 2 }));
    expect(weekLine(days)).toContain('14 gallons in the last 7 days');
    expect(weekLine([])).toBe('');
  });
  it('puts the logo left of the install text', () => {
    const h = renderInstallBanner('prompt');
    expect(h.indexOf('install-logo')).toBeLessThan(h.indexOf('Install Tapline.'));
  });
  it('spells every tree status next to its dot', () => {
    const t = { id: 'a', name: 'Maple', kind: 'tree', species: 'bigleaf', tapPlan: 'yes', lat: 1, lon: 1 } as never;
    expect(renderTreeRows({ trees: [t], status: {} })).toContain('tree-row-state-untapped">Not tapped yet');
  });
});
describe('week line counts back from today', () => {
  it('ignores forecast days still to come', () => {
    const days = [{ date: '2026-12-16', tapped: 0, gallons: 5 }, { date: '2026-12-17', tapped: 0, gallons: 3 }, { date: '2026-12-18', tapped: 0, gallons: 0 }, { date: '2026-12-19', tapped: 0, gallons: 0 }];
    expect(weekLine(days, '2026-12-17')).toContain('8 gallons');
  });
});

describe('sap day tooltips', () => {
  const days = [
    { date: '2026-12-16', label: 'Good run', lowF: 25, highF: 44, trust: 'High' as const, daysOut: 0 },
    { date: '2026-12-20', label: 'Weak', lowF: 30, highF: 36, trust: 'Low' as const, daysOut: 4 },
  ];
  afterEach(() => setUnits('imperial'));
  it('gives each bar a title, spoken label and focus tip with date, temps, verdict and confidence', () => {
    const html = renderSapDays(days, '2026-12-16');
    const bars = html.match(/<span class="sapbar [^>]*>/g) ?? [];
    expect(bars.length).toBe(2);
    for (const b of bars) { expect(b).toContain('tabindex="0"'); expect(b).toContain('role="img"'); expect(b).toContain('title="'); expect(b).toContain('aria-label="'); expect(b).toContain('data-tip="'); }
    expect(bars[0]).toContain('title="Today. Night 25° to day 44°F. Good run. High confidence"');
    expect(bars[1]).toContain('Maybe weak');
    expect(bars[1]).toContain('Low confidence');
  });
  it('follows the units and says tonight\'s low when the night is already past', () => {
    setUnits('metric');
    expect(sapDayTip(days[0]!, '2026-12-16').join(' ')).toContain('°');
    expect(sapDayTip(days[0]!, '2026-12-16')[1]).toBe(`Night ${tempWords(25, true)} to day ${tempWords(44)}`);
    expect(sapDayTip(days[0]!, '2026-12-16')[1]).not.toContain('25°F');
    expect(sapDayTip({ ...days[0]!, lowIsTonight: true }, '2026-12-16')[1]).toContain("uses tonight's low");
  });
});
