// The research report: figures, anonymity, section switches and the page furniture. Made-up points only.
import { describe, expect, it } from 'vitest';
import { ALL_SECTIONS, buildResearchReport, keyPoints, researchStats, REPORT_SECTIONS, wants } from '../../src/report/researchReport';
import { niceStep, textWidth, wrapLines } from '../../src/report/pdfDoc';
import type { ResearchInput } from '../../src/domain/research';
import type { TankEvent, Tree, TreeEvent } from '../../src/domain/types';
import { renderResearchCard } from '../../src/ui/owner/exportCard';
import { buildResearchExport } from '../../src/domain/research';

const dateOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const at = (d: string): number => Date.parse(`${d}T20:00:00Z`);
const tree = (n: number, extra: Partial<Tree> = {}): Tree => ({ id: `t${n}`, kind: 'tree', name: `Secret Name ${n}`, species: 'Bigleaf maple', lat: 44.1 + n * 0.0003, lon: -121.5 - n * 0.0003, eleM: 700 + n * 12, tapPlan: n % 3 ? 'yes' : 'maybe', notes: 'private gate note', ...extra });
const tev = (kind: TreeEvent['kind'], n: number, d: string, extra: Partial<TreeEvent> = {}): TreeEvent => ({ id: `e${kind}${n}${d}`, treeId: `t${n}`, season: '2027', kind, at: at(d), by: 'uid-secret', role: 'operator', note: 'private words', ...extra });
const kev = (kind: TankEvent['kind'], d: string, extra: Partial<TankEvent> = {}): TankEvent => ({ id: `k${kind}${d}${extra.gallons}`, tankId: 'k', season: '2027', kind, at: at(d), by: 'uid-secret', role: 'operator', note: 'private tank words', ...extra });

const days = ['2027-01-10', '2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14', '2027-01-15', '2027-01-16'];
function input(): ResearchInput {
  const trees = Array.from({ length: 12 }, (_, i) => tree(i + 1, i < 8 ? { dbhIn: 8 + i * 2 } : {}));
  return {
    exportedAt: at('2027-02-05'), trees, tanks: [],
    treeEvents: [...trees.slice(0, 8).map((t, i) => tev('tap', i + 1, days[Math.min(i, 3)]!)), tev('pause', 8, '2027-01-15'), tev('measure', 1, '2027-01-12', { brix: 1.2 }), tev('measure', 7, '2027-01-12', { brix: 1.6 })],
    tankEvents: [
      ...days.map((d, i) => kev('collect', d, { gallons: 5 + i * 3, brix: 1 + (i % 3) * 0.2 })),
      kev('boil', '2027-01-17', { gallons: 80, syrup: 1 }), kev('bottle', '2027-01-18', { gallons: 1 }),
    ],
    weatherDays: days.map((d, i) => ({ date: d, lowF: i % 2 ? 36 : 26, highF: i % 2 ? 44 : 41, precipPct: 10 * i })),
    dateOf,
  };
}
const text = (pdf: string): string => pdf;

describe('the figures', () => {
  const s = researchStats(input());
  it('adds up the season from the records', () => {
    expect(s.season).toBe('2027');
    expect(s.sites).toBe(12);
    expect(s.tapped).toBe(8);
    expect(s.days).toHaveLength(7);
    expect(s.totalGallons).toBe(5 + 8 + 11 + 14 + 17 + 20 + 23);
    expect(s.peakTapped).toBe(8);
    expect(s.syrupMade).toBe(1);
    expect(s.bottled).toBe(1);
  });
  it('counts only trees that are on tap that day, and divides the tank by them', () => {
    const d = s.days.find((x) => x.date === '2027-01-10')!;
    expect(d.taps).toBe(1);
    expect(d.perTree).toBe(5);
  });
  it('compares freeze-thaw days only when each side has enough days', () => {
    expect(s.freezeThaw?.ft.n).toBe(4);
    expect(s.freezeThaw?.other.n).toBe(3);
    const none = researchStats({ ...input(), weatherDays: [] });
    expect(none.freezeThaw).toBeNull();
  });
  it('groups tree sugar readings by trunk width', () => {
    expect(s.treeReadings).toBe(2);
    expect(s.treeBrix.find((b) => b.label === 'Under 15 in')?.readings).toBe(1);
    expect(s.treeBrix.find((b) => b.label === '15 in and over')?.mean).toBeCloseTo(1.6);
  });
  it('writes sentences that say what they rest on, and stays quiet with no data', () => {
    expect(keyPoints(s).join(' ')).toContain('7 days');
    expect(keyPoints(researchStats({ ...input(), tankEvents: [], treeEvents: [] }))[0]).toContain('No sap collections');
  });
  it('says Partly until tap details are logged, then Yes, and never claims more than was entered', () => {
    const w = wants(s);
    expect(w.find((x) => x.what === 'Taps per tree and tap height')?.status).toBe('Partly');
    expect(w.find((x) => x.what === 'Gravity or vacuum collection')?.status).toBe('Partly');
    expect(w.find((x) => x.what === 'Sap volume')?.status).toBe('Partly');
    const inp = input();
    const more = researchStats({ ...inp, treeEvents: [...inp.treeEvents, { ...inp.treeEvents[0]!, id: 'd1', kind: 'measure', sapGal: 2, holes: 2, heightIn: 36, system: 'vacuum' }] });
    expect(more.detail).toMatchObject({ sap: 1, holes: 1, height: 1, vacuum: 1, gravity: 0, sapMean: 2 });
    expect(wants(more).find((x) => x.what === 'Taps per tree and tap height')?.status).toBe('Yes');
    expect(buildResearchReport({ ...inp, treeEvents: [...inp.treeEvents, { ...inp.treeEvents[0]!, id: 'd1', kind: 'measure', sapGal: 2, holes: 2 }] })).toContain('(Tap details logged at single trees)');
  });
});

describe('the PDF', () => {
  const pdf = text(buildResearchReport(input()));
  const pages = Number(/\/Count (\d+)/.exec(pdf)?.[1]);
  it('is a whole PDF with several pages, each with the letterhead and footer', () => {
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(pages).toBeGreaterThan(3);
    expect((pdf.match(/\(TAPLINE\) Tj/g) ?? []).length).toBe(pages);
    for (let p = 1; p <= pages; p++) expect(pdf).toContain(`(Page ${p} of ${pages}) Tj`);
    expect((pdf.match(/\(Tapline Research Report\) Tj/g) ?? []).length).toBe(pages);
  });
  it('holds no name, note, id or exact position', () => {
    for (const secret of ['Secret Name', 'private gate note', 'private words', 'private tank words', 'uid-secret', '44.1003', '-121.5003']) expect(pdf).not.toContain(secret);
  });
  it('rounds the region to 0.01 degree', () => expect(pdf).toContain('(44.10, -121.50) Tj'));
  it('turns sections off', () => {
    const lean = buildResearchReport(input(), { sections: ['key'] });
    expect(lean).toContain('KEY POINTS');
    for (const gone of ['THE SUGARBUSH', 'SAP COLLECTION AND WEATHER', 'WHAT OREGON STATE RESEARCHES', 'WHAT TAPLINE RECORDS FOR THEM']) expect(lean).not.toContain(gone);
    expect(Number(/\/Count (\d+)/.exec(lean)?.[1])).toBeLessThan(pages);
    expect(lean).toContain('(1. Key points'.toUpperCase());
  });
  it('numbers the sections that stay in order, without gaps', () => {
    const some = buildResearchReport(input(), { sections: ['sap', 'limits'] });
    expect(some).toContain('(1. SAP COLLECTION AND WEATHER)');
    expect(some).toContain('(2. HOW COMPLETE THE DATA IS)');
  });
  it('still makes the cover with every section off, and says who it is for', () => {
    const bare = buildResearchReport(input(), { sections: [], preparedFor: 'A Research Team' });
    expect(bare).toContain('Prepared for A Research Team.');
    expect(bare).toContain('ABOUT THIS DATA');
  });
  it('names Oregon State research and lists its sources', () => {
    expect(pdf).toContain('OSU Extension');
    expect(pdf).toContain('EM 9163');
    expect(pdf).toContain('Pack Forest');
    for (const person of ['Jones', 'Braun', 'Matzka', 'Underwood']) expect(pdf).not.toContain(person); // sources are named by institution, never by a person
  });
  it('copes with no data at all', () => {
    const empty = buildResearchReport({ ...input(), trees: [], treeEvents: [], tankEvents: [], weatherDays: [] });
    expect(empty).toContain('No sap collections are recorded');
    expect(empty.trimEnd().endsWith('%%EOF')).toBe(true);
  });
  it('keeps pdf-breaking characters out of the page text', () => {
    const odd = buildResearchReport(input(), { preparedFor: 'A (team) \\ back' });
    expect(odd).toContain('A \\(team\\) \\\\ back');
  });
});

describe('the page composer', () => {
  it('measures Helvetica widths and wraps within a width', () => {
    expect(textWidth('Hello', 10)).toBeCloseTo(22.78, 1);
    expect(textWidth('Hello', 10, 'F2')).toBeGreaterThan(textWidth('Hello', 10));
    for (const l of wrapLines('one two three four five six seven eight nine ten', 10, 'F1', 80)) expect(textWidth(l, 10)).toBeLessThanOrEqual(80);
  });
  it('picks round axis steps', () => {
    expect(niceStep(0.7)).toBe(1);
    expect(niceStep(3)).toBe(5);
    expect(niceStep(12)).toBe(20);
    expect(niceStep(0)).toBe(1);
  });
});

describe('the section switches', () => {
  const html = renderResearchCard();
  it('offers every section, all ticked, with plain words beside each', () => {
    for (const x of REPORT_SECTIONS) { expect(html).toContain(`name="sec_${x.id}" checked`); expect(html).toContain(x.title); }
    expect(ALL_SECTIONS).toHaveLength(REPORT_SECTIONS.length);
  });
  it('groups them in labelled sets and keeps the files button', () => {
    expect(html).toContain('<legend>Results</legend>');
    expect(html).toContain('<legend>Background and data quality</legend>');
    expect(html).toContain('data-form="research-report"');
    expect(html).toContain('data-form="research-files"');
    expect(html).toContain('for="research-for"');
  });
});

describe('metric report and files', () => {
  it('keeps the figures and changes only how they are written', () => {
    const s = researchStats(input());
    const us = keyPoints(s).join(' ');
    const mt = keyPoints(researchStats(input(), 'metric'), 'metric').join(' ');
    expect(us).toContain('gallons');
    expect(us).toContain(' F');
    expect(mt).toContain('litres');
    expect(mt).not.toContain('gallons of sap for each gallon');
    expect(mt).toMatch(/\(low -?\d+ C, high -?\d+ C\)/);
    expect(mt).toContain('at or below 0 C');
    // 7 days of 5,8,11,...,23 gallons = 98 gallons = 371.0 litres
    expect(mt).toContain('371.0 litres');
  });
  it('labels the trunk-width groups in centimetres at the same edges', () => {
    const m = researchStats(input(), 'metric');
    expect(m.diameters.map((d) => d.label)).toEqual(['Under 25.4 cm', '25.4 to under 38.1 cm', '38.1 to under 50.8 cm', '50.8 to under 63.5 cm', '63.5 cm and over']);
    expect(m.diameters.map((d) => d.n)).toEqual(researchStats(input()).diameters.map((d) => d.n));
    expect(wants(m, 'metric')[0]!.how).toContain('centimetres');
    expect(wants(m)[0]!.how).toContain('inches');
  });
  it('builds a metric PDF that never says gallons in its own headings, and the US one still does', () => {
    const us = buildResearchReport(input());
    const mt = buildResearchReport(input(), { units: 'metric' });
    expect(us).toContain('Sap \\(gallons\\)');
    expect(mt).toContain('Sap \\(litres\\)');
    expect(mt).toContain('Temperature \\(C\\)');
    expect(mt).not.toContain('Sap \\(gallons\\)');
    expect(mt).not.toContain('Low F');
    expect(mt).toContain('diameter_cm');
    expect(us).toContain('diameter_in');
  });
  it('the files in metric: litres, degrees C and centimetres, converted and rounded', async () => {
    const { buildResearchExport } = await import('../../src/domain/research');
    const i = input();
    i.treeEvents = [...i.treeEvents, tev('measure', 2, '2027-01-12', { sapGal: 2, heightIn: 36 })];
    const m = buildResearchExport(i, 'metric');
    expect(m.csv.trees.split('\r\n')[0]).toContain('diameter_cm');
    expect(m.csv.trees.split('\r\n')[1]).toContain(',20.3,'); // 8 in
    expect(m.csv.readings.split('\r\n')[0]).toBe('season,date,tree,brix,sap_l,tap_holes,tap_height_cm,collection');
    expect(m.csv.readings).toContain('7.57,,91.4');
    expect(m.csv.collections.split('\r\n')[0]).toBe('season,date,litres,brix,low_c,high_c,precip_pct');
    expect(m.csv.collections.split('\r\n')[1]).toBe('2027,2027-01-10,18.93,1,-3.3,5,0'); // 5 gal, 26 F, 41 F
    expect(m.readme).toContain('litres');
    const us = buildResearchExport(i);
    expect(us.csv.collections.split('\r\n')[0]).toBe('season,date,gallons,brix,low_f,high_f,precip_pct');
    expect(us.csv.collections.split('\r\n')[1]).toBe('2027,2027-01-10,5,1,26,41,0');
  });
  it('the card offers the choice for both and remembers it', () => {
    const html = renderResearchCard({ units: 'metric' });
    expect(html.match(/<option value="metric" selected>/g)).toHaveLength(2);
    expect(renderResearchCard()).toContain('<option value="imperial" selected>');
  });
});

describe('odd real-world records', () => {
  // Records out of the database can lack any optional field, hold null, or point at a tree that was deleted: nothing may throw.
  it('never throws, in either unit, whatever fields are missing or empty', () => {
    let seed = 7;
    const rnd = (): number => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
    const mess = <T extends object>(o: T): T => {
      const c = { ...o } as Record<string, unknown>;
      for (const k of Object.keys(c)) { if (['id', 'kind', 'at', 'date', 'treeId', 'tankId', 'season', 'lat', 'lon', 'name'].includes(k)) continue; const r = rnd(); if (r < 0.12) delete c[k]; else if (r < 0.2) c[k] = null; else if (r < 0.24) c[k] = Number.NaN; }
      return c as T;
    };
    for (let n = 0; n < 150; n++) {
      const base = input();
      const i: ResearchInput = {
        ...base,
        trees: base.trees.filter(() => rnd() > 0.2).map((t) => mess(t)),
        treeEvents: base.treeEvents.filter(() => rnd() > 0.2).map((e) => mess(e)),
        tankEvents: base.tankEvents.filter(() => rnd() > 0.2).map((e) => mess(e)),
        weatherDays: base.weatherDays.filter(() => rnd() > 0.2).map((w) => mess(w)),
        lines: [], tanks: rnd() > 0.5 ? [] : [mess({ id: 'k', name: 'Tank', lat: 44.1, lon: -121.5 })],
      } as ResearchInput;
      for (const units of ['imperial', 'metric'] as const) {
        expect(() => buildResearchReport(i, { sections: ALL_SECTIONS, units })).not.toThrow();
        expect(() => buildResearchExport(i, units)).not.toThrow();
      }
    }
  });
  it('makes a report and files from nothing at all', () => {
    const none: ResearchInput = { exportedAt: at('2027-02-05'), trees: [], tanks: [], treeEvents: [], tankEvents: [], weatherDays: [], dateOf } as ResearchInput;
    expect(buildResearchReport(none, { sections: ALL_SECTIONS }).length).toBeGreaterThan(100);
    expect(Object.keys(buildResearchExport(none).csv)).toHaveLength(4);
  });
});
