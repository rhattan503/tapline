// The research report: a season of one bigleaf maple sugarbush, set out for a university team. Guarantee: pure; built only from the
// same anonymous records as the research files (no names, emails, notes or photos; location rounded to 0.01 degree, elevation
// to 10 m); every figure is computed from the records and says how many records it rests on; gaps are shown, never filled.
// Copyright (c) Brass & Ember.
import type { TreeEvent } from '../domain/types';
import { diameterIn, fileCols, treeCodes, type ResearchInput } from '../domain/research';
import { C, M, ReportDoc, W, type Column } from './pdfDoc';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2027-02-05" as "Feb 5, 2027". */
export const longDate = (d: string): string => { const [y, m, day] = d.split('-').map(Number); return y && m && day ? `${MONTHS[m - 1]} ${day}, ${y}` : d; };
const shortDate = (d: string): string => { const [, m, day] = d.split('-').map(Number); return m && day ? `${MONTHS[m - 1]} ${day}` : d; };
const gal = (n: number): string => (Math.round(n * 10) / 10).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const int = (n: number): string => Math.round(n).toLocaleString('en-US');
const one = (n: number): string => (Math.round(n * 10) / 10).toFixed(1);
const mean = (a: number[]): number => a.reduce((t, v) => t + v, 0) / a.length;
const plural = (n: number, w: string, ws = `${w}s`): string => `${int(n)} ${n === 1 ? w : ws}`;

/** The units a report is written in. Every figure is kept in gallons, degrees F and inches; this only changes how it is shown. */
export type ReportUnits = 'imperial' | 'metric';
const GALL = 3.78541, CM = 2.54;
export interface U {
  m: boolean;
  /** Sap volume, one decimal, in the unit. */ vol: (g: number) => string; volNum: (g: number) => number; volW: string; volS: string; volOne: string;
  /** A temperature kept in degrees F. */ t: (f: number) => string; tNum: (f: number) => number; tS: string; freeze: string;
  /** A width or height kept in inches, one decimal. */ len: (inch: number) => string; lenW: string; lenS: string;
}
export function unitsFor(u: ReportUnits | undefined): U {
  const m = u === 'metric';
  return {
    m, vol: (g) => gal(m ? g * GALL : g), volNum: (g) => (m ? g * GALL : g), volW: m ? 'litres' : 'gallons', volS: m ? 'L' : 'gal', volOne: m ? 'litre' : 'gallon',
    t: (f) => int(m ? ((f - 32) * 5) / 9 : f), tNum: (f) => (m ? ((f - 32) * 5) / 9 : f), tS: m ? 'C' : 'F', freeze: m ? '0 C' : '32 F',
    len: (i) => one(m ? i * CM : i), lenW: m ? 'centimetres' : 'inches', lenS: m ? 'cm' : 'in',
  };
}

export interface DayRow { date: string; gallons: number; collections: number; brix: number | null; lowF: number | null; highF: number | null; precip: number | null; taps: number; perTree: number | null }
export interface ResearchStats {
  season: string; seasons: string[]; sites: number; byPlan: Record<'yes' | 'maybe' | 'no', number>; grouped: number;
  diameters: { label: string; n: number }[]; withDiameter: number; elevations: { label: string; n: number }[]; withElevation: number; eleRange?: [number, number];
  centre?: [number, number];
  tapped: number; peakTapped: number; peakDate?: string; firstTap?: string; lastTap?: string; tapEvents: Record<'tap' | 'pause' | 'resume' | 'remove', number>;
  timeline: { date: string; active: number }[];
  days: DayRow[]; totalGallons: number; collections: number; bestDay?: DayRow;
  brix: { n: number; mean: number; min: number; max: number } | null;
  freezeThaw: { ft: { n: number; mean: number }; other: { n: number; mean: number } } | null;
  boils: { date: string; sap: number; syrup: number; ratio: number | null }[]; sapBoiled: number; syrupMade: number; bottled: number;
  bySeason: { season: string; first: string; last: string; days: number; gallons: number; brix: number | null; syrup: number }[];
  detail: { sap: number; holes: number; height: number; system: number; gravity: number; vacuum: number; sapMean: number | null; holesMean: number | null; heightMean: number | null };
  treeBrix: { label: string; trees: number; readings: number; mean: number | null }[]; treesWithBrix: number; treeReadings: number;
  weatherDays: number; collectionsWithWeather: number; collectionsWithBrix: number;
}

export function researchStats(i: ResearchInput, units?: ReportUnits): ResearchStats {
  const u = unitsFor(units);
  const w = (inch: number): string => (u.m ? one(inch * CM) : String(inch)); // a bin edge in the unit shown
  const { sites } = treeCodes(i.trees);
  const seasons = [...new Set([...i.treeEvents.map((e) => e.season), ...i.tankEvents.map((e) => e.season)])].sort();
  const season = seasons[seasons.length - 1] ?? '';
  const ids = new Set(sites.map((t) => t.id));
  const weather = new Map(i.weatherDays.map((d) => [d.date, d]));

  const byPlan = { yes: 0, maybe: 0, no: 0 };
  for (const t of sites) byPlan[t.tapPlan] += 1;
  const grouped = sites.filter((t) => /\bx\s?\d/i.test(t.name) || /\b\d+\s*trees\b/i.test(t.name)).length;
  const bins: [string, (n: number) => boolean][] = [[u.m ? `Under ${w(10)} cm` : 'Under 10 in', (n) => n < 10], [u.m ? `${w(10)} to under ${w(15)} cm` : '10 to 14 in', (n) => n < 15], [u.m ? `${w(15)} to under ${w(20)} cm` : '15 to 19 in', (n) => n < 20], [u.m ? `${w(20)} to under ${w(25)} cm` : '20 to 24 in', (n) => n < 25], [u.m ? `${w(25)} cm and over` : '25 in and over', () => true]];
  const diam = sites.map(diameterIn).filter((n): n is number => n !== undefined);
  const diameters = bins.map(([label, ok], k) => ({ label, n: diam.filter((d) => ok(d) && (k === 0 || !bins[k - 1]![1](d))).length }));
  const eles = sites.map((t) => (t.eleM === undefined ? undefined : Math.round(t.eleM / 10) * 10)).filter((e): e is number => e !== undefined);
  const eleRange: [number, number] | undefined = eles.length ? [Math.min(...eles), Math.max(...eles)] : undefined;
  const elevations: { label: string; n: number }[] = [];
  if (eleRange) {
    const lo = Math.floor(eleRange[0] / 50) * 50;
    for (let b = lo; b <= eleRange[1]; b += 50) elevations.push({ label: `${int(b)} to ${int(b + 49)} m`, n: eles.filter((e) => e >= b && e < b + 50).length });
  }
  const centre: [number, number] | undefined = sites.length ? [Math.round(mean(sites.map((t) => t.lat)) * 100) / 100, Math.round(mean(sites.map((t) => t.lon)) * 100) / 100] : undefined;

  // The season's tapping, replayed in order: a tap or resume puts a tree on, a pause or remove takes it off.
  const ev = i.treeEvents.filter((e) => e.season === season && ids.has(e.treeId) && ['tap', 'pause', 'resume', 'remove'].includes(e.kind)).sort((a, b) => a.at - b.at);
  const on = new Set<string>(), ever = new Set<string>();
  const timeline: { date: string; active: number }[] = [];
  const tapEvents = { tap: 0, pause: 0, resume: 0, remove: 0 };
  let peak = 0, peakDate: string | undefined;
  for (const e of ev) {
    tapEvents[e.kind as keyof typeof tapEvents] += 1;
    if (e.kind === 'tap' || e.kind === 'resume') { on.add(e.treeId); ever.add(e.treeId); } else on.delete(e.treeId);
    const date = i.dateOf(e.at);
    const last = timeline[timeline.length - 1];
    if (last && last.date === date) last.active = on.size; else timeline.push({ date, active: on.size });
    if (on.size > peak) { peak = on.size; peakDate = date; }
  }
  const activeOn = (date: string): number => { let n = 0; for (const t of timeline) { if (t.date <= date) n = t.active; else break; } return n; };

  const collect = (s: string) => i.tankEvents.filter((e) => e.season === s && e.kind === 'collect' && e.gallons !== undefined);
  const dayRows = (s: string): DayRow[] => {
    const map = new Map<string, { g: number; n: number; brix: number[] }>();
    for (const e of collect(s)) {
      const date = i.dateOf(e.at), cur = map.get(date) ?? { g: 0, n: 0, brix: [] };
      cur.g += e.gallons!; cur.n += 1; if (e.brix !== undefined) cur.brix.push(e.brix);
      map.set(date, cur);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => {
      const w = weather.get(date), taps = s === season ? activeOn(date) : 0;
      return { date, gallons: v.g, collections: v.n, brix: v.brix.length ? mean(v.brix) : null, lowF: w?.lowF ?? null, highF: w?.highF ?? null, precip: w?.precipPct ?? null, taps, perTree: taps > 0 ? v.g / taps : null };
    });
  };
  const days = dayRows(season);
  const brixes = collect(season).map((e) => e.brix).filter((b): b is number => b !== undefined);
  const ftDays = days.filter((d) => d.lowF !== null && d.highF !== null);
  const isFt = (d: DayRow): boolean => d.lowF! <= 32 && d.highF! > 32;
  const ft = ftDays.filter(isFt), other = ftDays.filter((d) => !isFt(d));
  const freezeThaw = ft.length >= 3 && other.length >= 3 ? { ft: { n: ft.length, mean: mean(ft.map((d) => d.gallons)) }, other: { n: other.length, mean: mean(other.map((d) => d.gallons)) } } : null;

  const boilEv = i.tankEvents.filter((e) => e.season === season && e.kind === 'boil' && e.gallons !== undefined && e.syrup !== undefined).sort((a, b) => a.at - b.at);
  const boils = boilEv.map((e) => ({ date: i.dateOf(e.at), sap: e.gallons!, syrup: e.syrup!, ratio: e.syrup! > 0 ? e.gallons! / e.syrup! : null }));
  const bottled = i.tankEvents.filter((e) => e.season === season && e.kind === 'bottle' && e.gallons !== undefined).reduce((t, e) => t + e.gallons!, 0);

  const bySeason = seasons.map((s) => {
    const d = dayRows(s), b = collect(s).map((e) => e.brix).filter((x): x is number => x !== undefined);
    return { season: s, first: d[0]?.date ?? '', last: d[d.length - 1]?.date ?? '', days: d.length, gallons: d.reduce((t, r) => t + r.gallons, 0), brix: b.length ? mean(b) : null,
      syrup: i.tankEvents.filter((e) => e.season === s && e.kind === 'boil' && e.syrup !== undefined).reduce((t, e) => t + e.syrup!, 0) };
  });
  const sc = collect(season);
  const byTree = new Map<string, number[]>();
  for (const e of i.treeEvents) if (e.season === season && e.kind === 'measure' && e.brix !== undefined && ids.has(e.treeId)) byTree.set(e.treeId, [...(byTree.get(e.treeId) ?? []), e.brix]);
  const byId = new Map(sites.map((t) => [t.id, t]));
  const sizeBins: [string, (n: number | undefined) => boolean][] = [[`Under ${w(15)} ${u.lenS}`, (n) => n !== undefined && n < 15], [`${w(15)} ${u.lenS} and over`, (n) => n !== undefined && n >= 15], ['Width not recorded', (n) => n === undefined]];
  const treeBrix = sizeBins.map(([label, ok]) => {
    const rows = [...byTree.entries()].filter(([id]) => ok(diameterIn(byId.get(id)!)));
    const all = rows.flatMap(([, v]) => v);
    return { label, trees: rows.length, readings: all.length, mean: all.length ? mean(all) : null };
  });
  const dev = i.treeEvents.filter((e) => e.season === season && e.kind === 'measure' && ids.has(e.treeId));
  const pick = (f: (e: TreeEvent) => number | undefined): number[] => dev.map(f).filter((v): v is number => v !== undefined);
  const sapV = pick((e) => e.sapGal), holeV = pick((e) => e.holes), heightV = pick((e) => e.heightIn);
  const detail = { sap: sapV.length, holes: holeV.length, height: heightV.length, system: dev.filter((e) => e.system).length, gravity: dev.filter((e) => e.system === 'gravity').length, vacuum: dev.filter((e) => e.system === 'vacuum').length,
    sapMean: sapV.length ? mean(sapV) : null, holesMean: holeV.length ? mean(holeV) : null, heightMean: heightV.length ? mean(heightV) : null };
  return {
    detail, treeBrix, treesWithBrix: byTree.size, treeReadings: [...byTree.values()].reduce((t, v) => t + v.length, 0),
    season, seasons, sites: sites.length, byPlan, grouped, diameters, withDiameter: diam.length, elevations, withElevation: eles.length, eleRange, centre,
    tapped: ever.size, peakTapped: peak, peakDate, firstTap: timeline[0]?.date, lastTap: timeline[timeline.length - 1]?.date, tapEvents, timeline,
    days, totalGallons: days.reduce((t, d) => t + d.gallons, 0), collections: sc.length, bestDay: days.length ? days.reduce((a, b) => (b.gallons > a.gallons ? b : a)) : undefined,
    brix: brixes.length ? { n: brixes.length, mean: mean(brixes), min: Math.min(...brixes), max: Math.max(...brixes) } : null, freezeThaw,
    boils, sapBoiled: boils.reduce((t, b) => t + b.sap, 0), syrupMade: boils.reduce((t, b) => t + b.syrup, 0), bottled, bySeason,
    weatherDays: i.weatherDays.length, collectionsWithWeather: days.filter((d) => d.lowF !== null).length, collectionsWithBrix: sc.filter((e) => e.brix !== undefined).length,
  };
}

/** The sentences under Key points: each one states what it rests on and claims nothing the numbers do not show. */
export function keyPoints(s: ResearchStats, units?: ReportUnits): string[] {
  const u = unitsFor(units);
  const out: string[] = [];
  if (s.days.length) {
    out.push(`Sap was collected on ${plural(s.days.length, 'day')} between ${longDate(s.days[0]!.date)} and ${longDate(s.days[s.days.length - 1]!.date)}: ${u.vol(s.totalGallons)} ${u.volW} in all, read at the tank.`);
    if (s.bestDay) out.push(`The largest day was ${longDate(s.bestDay.date)}, with ${u.vol(s.bestDay.gallons)} ${u.volW}${s.bestDay.lowF !== null ? ` (low ${u.t(s.bestDay.lowF)} ${u.tS}, high ${u.t(s.bestDay.highF!)} ${u.tS})` : ''}.`);
  } else out.push('No sap collections are recorded for this season yet.');
  if (s.tapped) out.push(`${plural(s.tapped, 'tree')} ${s.tapped === 1 ? 'was' : 'were'} tapped this season, ${s.peakTapped} at the busiest time${s.peakDate ? ` (${longDate(s.peakDate)})` : ''}.`);
  if (s.brix) out.push(`Sap sugar averaged ${one(s.brix.mean)} degrees Brix across ${plural(s.brix.n, 'reading')}, from ${one(s.brix.min)} to ${one(s.brix.max)}.`);
  if (s.freezeThaw) {
    const { ft, other } = s.freezeThaw;
    out.push(`On ${plural(ft.n, 'freeze-thaw day')} (low at or below ${u.freeze}, high above it) the tank averaged ${u.vol(ft.mean)} ${u.volW}; on ${plural(other.n, 'other day')} it averaged ${u.vol(other.mean)}. This compares the logged days only. It is not a test of cause.`);
  }
  if (s.syrupMade > 0 && s.sapBoiled > 0) out.push(`${u.vol(s.sapBoiled)} ${u.volW} of sap made ${u.vol(s.syrupMade)} ${u.volW} of syrup, about ${one(s.sapBoiled / s.syrupMade)} ${u.volW} of sap for each ${u.volOne} of syrup.`);
  return out;
}

export interface ReportSection { id: string; title: string; blurb: string; group: 'results' | 'background' }
/** The sections an owner can switch on or off, in the order they print. The cover (title, figures, about this data) is always there. */
export const REPORT_SECTIONS: ReportSection[] = [
  { id: 'key', title: 'Key points', blurb: 'The season in a few sentences.', group: 'results' },
  { id: 'bush', title: 'The sugarbush', blurb: 'Tap plan, trunk width and elevation of the trees.', group: 'results' },
  { id: 'taps', title: 'Tapping through the season', blurb: 'How many trees were on tap, day by day.', group: 'results' },
  { id: 'sap', title: 'Sap collection and weather', blurb: 'Sap volume by day, with the temperatures, and freeze-thaw days compared.', group: 'results' },
  { id: 'sugar', title: 'Sap sugar and syrup', blurb: 'Brix readings, sugar by trunk size, and each boil.', group: 'results' },
  { id: 'seasons', title: 'Every season on record', blurb: 'One line for each season.', group: 'results' },
  { id: 'context', title: 'What Oregon State researches', blurb: 'What the research teams measure on bigleaf maple, and the published figures to compare with.', group: 'background' },
  { id: 'coverage', title: 'What Tapline records for them', blurb: 'Each thing researchers look for, and whether this app records it.', group: 'background' },
  { id: 'limits', title: 'How complete the data is', blurb: 'Counts of what is filled in, and what to keep in mind.', group: 'background' },
  { id: 'files', title: 'The data files', blurb: 'What each spreadsheet file holds.', group: 'background' },
];
export const ALL_SECTIONS: string[] = REPORT_SECTIONS.map((x) => x.id);

export interface ReportOptions { sections?: string[]; preparedFor?: string; units?: ReportUnits }

/** What researchers look for in bigleaf maple sap, set against what the app records. `have` is computed from the data where it can be. */
export interface Want { what: string; why: string; status: 'Yes' | 'Partly' | 'Not yet'; how: string }
export function wants(s: ResearchStats, units?: ReportUnits): Want[] {
  const u = unitsFor(units);
  return [
    { what: 'Trunk width at chest height', why: 'Sap volume and sugar both change with tree size; a minimum size guards the tree.', status: s.withDiameter >= s.sites && s.sites > 0 ? 'Yes' : s.withDiameter ? 'Partly' : 'Not yet', how: `Typed for each tree, in ${u.lenW} (${int(s.withDiameter)} of ${int(s.sites)} pins have one).` },
    { what: 'Single tree or clump of stems', why: 'A clump gives more sap per tap, and its stems share a similar sugar level.', status: 'Partly', how: 'Marked yes or no for each pin. The number of stems is not recorded.' },
    { what: 'Where each tree stands, and its elevation', why: 'Sap timing differs with site, slope and height above sea level.', status: s.withElevation ? 'Yes' : 'Partly', how: 'GPS point, averaged over many readings, with its accuracy kept; elevation from GPS or the mapping app.' },
    { what: 'Sap volume', why: 'The main measure of yield, best taken at each tap.', status: 'Partly', how: `Read at the collection tank for the whole line. Sap from a single tree can be logged too (${int(s.detail.sap)} such ${s.detail.sap === 1 ? 'reading' : 'readings'} so far).` },
    { what: 'Sap sugar (Brix)', why: 'Sets how much sap makes a gallon of syrup. Varies between trees and seasons.', status: s.collectionsWithBrix || s.treeReadings ? 'Yes' : 'Partly', how: 'A reading at the tank, or at one tree, when someone takes it.' },
    { what: 'Freeze-thaw weather', why: 'Sap runs on nights below freezing followed by days above it.', status: 'Partly', how: 'The forecast saved for each date (low, high, chance of precipitation). Not measured at the trees.' },
    { what: 'Dates of tapping, pausing and removing', why: 'Season length and timing against weather.', status: 'Yes', how: 'Every tap, pause, resume and removal, with the date.' },
    { what: 'Taps per tree and tap height', why: 'Each hole is a wound, and yield depends on how many and where.', status: s.detail.holes && s.detail.height ? 'Yes' : 'Partly', how: `Logged on a tree's Record a measurement form (${int(s.detail.holes)} readings of holes, ${int(s.detail.height)} of height so far). Tap depth is not recorded.` },
    { what: 'Gravity or vacuum collection', why: 'Vacuum raises sap volume, so results from the two cannot be mixed.', status: s.detail.system ? 'Yes' : 'Partly', how: `Marked on a tree's measurement form (${int(s.detail.gravity)} gravity, ${int(s.detail.vacuum)} vacuum so far). Not yet kept for the whole sugarbush.` },
    { what: 'How long sap waited before boiling', why: 'Sap spoils within a day or so when warm, which changes the syrup.', status: 'Partly', how: 'The time of each collection is kept. The time of each boil start is the time it was logged.' },
    { what: 'Boil results and syrup made', why: 'Gallons of sap per gallon of syrup, to compare with the sugar reading.', status: s.boils.length ? 'Yes' : 'Partly', how: 'Sap boiled and syrup made at each boil, with the bottled total.' },
    { what: 'Tree health and problems', why: 'Dieback and decline in bigleaf maple are studied; tapping must not add to them.', status: 'Partly', how: 'Problems and notes are logged for each tree. Notes stay private and are not in this report.' },
  ];
}

const CONTEXT: { head: string; text: string }[] = [
  { head: 'Oregon State University', text: 'A College of Forestry team studies how bigleaf maple can become a sustainable sap and syrup crop in Oregon. It works with food safety, extension, economics, soil and tree physiology researchers, and is building a database of the quantitative and qualitative records it gathers. The team notes that bigleaf maple sap holds about a third to a half the sugar of sugar maple sap, so it takes roughly 80 to 90 gallons of sap to make a gallon of syrup, against about 40 for sugar maple. Reverse osmosis and vacuum tubing are what make this practical.' },
  { head: 'OSU Extension, publication EM 9163 (2025)', text: 'The hobbyist guide gives bigleaf maple sap an average of 1.0 to 1.5 Brix, against 1.25 to 2.5 for sugar maple, and about 80 gallons of 1 Brix sap for a gallon of syrup. The season runs from a hard freeze after the leaves fall until the buds burst. Sap flows after freezing nights and above-freezing days, and in the Pacific Northwest it comes in a more broken pattern than in the Northeast. Refrigerated sap should not wait more than 24 hours. Finished syrup is 66.8 Brix, which is 7 F above the boiling point of water where the boiling is done.' },
  { head: 'University of Washington, Pack Forest thesis (2022)', text: 'A thesis on three tapping seasons under vacuum measured sap volume at each tap and sugar content at each tapped stem. Sugar averaged 1.3 percent, from 0.7 to 1.9. Sap volume rose with trunk width, and sugar also varied with width, but not with canopy position, canopy health or growth form. Clumps wider than 30 cm gave two to three times the sap per tap of single trees that wide, with more spread. Freeze-thaw events went with high sap volume, and sugar differed between seasons.' },
  { head: 'USDA Forest Service Pacific Northwest station (1972)', text: 'The first exploratory study of bigleaf maple syrup. Sap flow in the 1970-71 season ranged from none to 16.9 gallons per tap hole, with sugar from 1.0 to 2.6 percent, and the sweetest sap came in late January.' },
];
const SOURCES = [
  'Oregon State University College of Forestry, "A College of Forestry team is on a mission to grow the maple industry in the PNW" (2022).',
  'OSU Extension, "Making bigleaf maple syrup: A hobbyist\'s guide," EM 9163 (2025).',
  '"Bigleaf Maple Sap Flow in Western Washington," MS thesis, University of Washington (2022).',
  '"Maple sirup production from bigleaf maple," USDA Forest Service Research Note PNW-181 (1972).',
];

export function buildResearchReport(i: ResearchInput, o: ReportOptions = {}): string {
  const on = new Set(o.sections ?? ALL_SECTIONS);
  const u = unitsFor(o.units);
  const s = researchStats(i, o.units);
  const made = longDate(i.dateOf(i.exportedAt));
  const doc = new ReportDoc({
    name: 'Tapline', subline: 'Research Report  ·  Bigleaf maple sap', rightTop: made, rightSub: s.season ? `Season ${s.season}` : undefined,
    date: made, title: 'Tapline Research Report',
  });
  const forWho = (o.preparedFor ?? '').trim().slice(0, 80);
  doc.title('Bigleaf maple sap: a season in the sugarbush', `A report for research teams. Season ${s.season || 'not yet recorded'}. Dates are Pacific time.${u.m ? ' Volumes are in litres and temperatures in degrees C.' : ''}${forWho ? ` Prepared for ${forWho}.` : ''}`);
  doc.tiles([
    { label: 'Trees on the map', value: int(s.sites) },
    { label: 'Trees tapped', value: int(s.tapped) },
    { label: `Sap (${u.volW})`, value: s.days.length ? u.vol(s.totalGallons) : 'None yet' },
    { label: 'Average Brix', value: s.brix ? one(s.brix.mean) : 'Not logged' },
  ]);
  doc.kv([
    ['Region (rounded to about 1 km)', s.centre ? `${s.centre[0].toFixed(2)}, ${s.centre[1].toFixed(2)}` : '-'],
    ['Species', 'Bigleaf maple (Acer macrophyllum)'],
    ['Elevation of the trees', s.eleRange ? `${int(s.eleRange[0])} to ${int(s.eleRange[1])} m (rounded to 10 m)` : 'Not recorded'],
    ['Collection days this season', s.days.length ? plural(s.days.length, 'day') : 'None yet'],
  ]);
  doc.section('About this data');
  doc.para('The records come from the logging app the sugarbush crew uses in the field: taps are logged at the tree, and sap is logged at the collection tank. The report holds no names, emails, notes or photos. Locations are rounded to 0.01 degree (about 1 km) and elevations to 10 m, so the sugarbush is a region and not an address.');
  doc.para(`Sap volume is read at the tank, not at each tree, so it cannot be tied to one tree. Where this report gives ${u.volW} per tapped tree, it is the tank total divided by the number of trees on tap that day, an average across the sugarbush.`);

  let n = 0;
  const head = (id: string, title: string, page = false): void => { n += 1; doc.section(`${n}. ${title}`, { page }); void id; };

  if (on.has('key')) { head('key', 'Key points'); for (const k of keyPoints(s, o.units)) doc.para(k, { bullet: true, gap: 3 }); doc.y += 4; }

  if (on.has('bush')) {
    head('bush', 'The sugarbush');
    doc.table([{ head: 'Tap plan', w: 0.5 }, { head: 'Pins', w: 0.25, align: 'r' }, { head: 'Share', w: 0.25, align: 'r' }],
      ([['Plan to tap', s.byPlan.yes], ['Maybe', s.byPlan.maybe], ['Not tapping', s.byPlan.no]] as [string, number][]).map(([k, c]) => [k, int(c), s.sites ? `${int((100 * c) / s.sites)}%` : '-']),
      { total: ['All pins', int(s.sites), s.sites ? '100%' : '-'], caption: 'Tap plan' });
    if (s.grouped) doc.note(`${plural(s.grouped, 'pin')} stand for a small group of trees, so the count of pins can be a little lower than the count of trees.`);
    doc.sub('Trunk width');
    if (s.withDiameter) {
      doc.bars(s.diameters.map((d) => ({ label: d.label, value: d.n, text: int(d.n) })));
      doc.note(`Width is known for ${int(s.withDiameter)} of ${int(s.sites)} pins: the width typed for the tree, or else the largest size written in its label. Oregon State guidance for bigleaf maple is to tap at about ${u.m ? '18 to 20 centimetres' : '7 to 8 inches'} and larger.`);
    } else doc.empty('No tree has a trunk width recorded yet.');
    doc.sub('Elevation');
    if (s.withElevation) {
      doc.bars(s.elevations.map((e) => ({ label: e.label, value: e.n, text: int(e.n) })));
      doc.note(`Elevation is known for ${int(s.withElevation)} of ${int(s.sites)} pins, rounded to 10 m. It comes from the phone's GPS or the mapping app, and absolute height can be off by tens of metres, so compare nearby trees with more confidence than distant ones.`);
    } else doc.empty('No elevations are recorded yet.');
  }

  if (on.has('taps')) {
    head('taps', 'Tapping through the season');
    if (s.timeline.length) {
      doc.para(`The first tap was logged ${longDate(s.firstTap!)} and the last event ${longDate(s.lastTap!)}. The line shows how many trees were on tap after each day's events.`);
      doc.chart({ height: 130, labels: s.timeline.map((t) => shortDate(t.date)), ytitle: 'Trees on tap', lines: [{ v: s.timeline.map((t) => t.active), color: C.ember, name: 'Trees on tap', step: true }], ticks: 4, fmt: (x) => String(Math.round(x)) });
      doc.table([{ head: 'Event this season', w: 0.6 }, { head: 'Logged', w: 0.4, align: 'r' }],
        [['Taps', int(s.tapEvents.tap)], ['Pauses', int(s.tapEvents.pause)], ['Resumes', int(s.tapEvents.resume)], ['Removals', int(s.tapEvents.remove)]], { caption: 'Tap events' });
    } else doc.empty('No taps are recorded for this season yet.');
  }

  if (on.has('sap')) {
    head('sap', 'Sap collection and weather');
    if (s.days.length) {
      doc.para("Each bar is one day's sap, read at the tank. Below it, the day's logged low and high temperature, with the freezing line. A run needs a freeze at night and a thaw by day.");
      const labels = s.days.map((d) => shortDate(d.date));
      doc.chart({ height: 120, labels, ytitle: `Sap (${u.volW})`, bars: s.days.map((d) => u.volNum(d.gallons)), ticks: 4, fmt: (x) => String(Math.round(x * 10) / 10) });
      if (s.days.some((d) => d.lowF !== null)) doc.chart({ height: 110, labels, ytitle: `Temperature (${u.tS})`, lines: [{ v: s.days.map((d) => (d.highF === null ? null : u.tNum(d.highF))), color: C.ember, name: 'High' }, { v: s.days.map((d) => (d.lowF === null ? null : u.tNum(d.lowF))), color: C.blue, name: 'Low' }], refLine: { v: u.m ? 0 : 32, label: u.freeze }, ticks: 4, fmt: (x) => String(Math.round(x)) });
      else doc.note('No weather was logged for these days, so no temperature chart is shown.');
      const cols: Column[] = [{ head: 'Date', w: 0.16 }, { head: 'Trees on tap', w: 0.13, align: 'r' }, { head: `Sap (${u.volS})`, w: 0.13, align: 'r' }, { head: `Per tree (${u.volS})`, w: 0.14, align: 'r' }, { head: 'Brix', w: 0.1, align: 'r' }, { head: `Low ${u.tS}`, w: 0.1, align: 'r' }, { head: `High ${u.tS}`, w: 0.1, align: 'r' }, { head: 'Precip', w: 0.14, align: 'r' }];
      doc.sub('Day by day');
      doc.table(cols, s.days.map((d) => [longDate(d.date), d.taps ? int(d.taps) : '-', u.vol(d.gallons), d.perTree !== null ? (Math.round(u.volNum(d.perTree) * 100) / 100).toFixed(2) : '-', d.brix !== null ? one(d.brix) : '-', d.lowF !== null ? u.t(d.lowF) : '-', d.highF !== null ? u.t(d.highF) : '-', d.precip !== null ? `${int(d.precip)}%` : '-']),
        { total: ['Season', '', u.vol(s.totalGallons), '', s.brix ? one(s.brix.mean) : '-', '', '', ''], caption: 'Sap collection by day' });
      doc.note("A dash means nothing was logged for that day. When sap was collected more than once in a day, the volumes are added together and the Brix is the average of that day's readings.");
      if (s.freezeThaw) {
        doc.sub('Freeze-thaw days compared');
        doc.table([{ head: 'Kind of day', w: 0.5 }, { head: 'Days', w: 0.2, align: 'r' }, { head: `Average sap (${u.volS})`, w: 0.3, align: 'r' }],
          [[`Low at or below ${u.freeze}, high above it`, int(s.freezeThaw.ft.n), u.vol(s.freezeThaw.ft.mean)], ['Any other day', int(s.freezeThaw.other.n), u.vol(s.freezeThaw.other.mean)]], { caption: 'Freeze-thaw comparison' });
        doc.note('Only days with a logged temperature are counted. Collection days are the days someone went to the tank, so this describes the days logged and is not a measure of how sap runs.');
      }
    } else doc.empty('No sap collections are recorded for this season yet.');
  }

  if (on.has('sugar')) {
    head('sugar', 'Sap sugar and syrup');
    if (s.brix) {
      doc.tiles([{ label: 'Tank readings', value: int(s.brix.n) }, { label: 'Average Brix', value: one(s.brix.mean) }, { label: 'Lowest', value: one(s.brix.min) }, { label: 'Highest', value: one(s.brix.max) }]);
      doc.para(`By the common Rule of 86, sap at ${one(s.brix.mean)} degrees Brix needs about ${one(86 / s.brix.mean)} ${u.volW} of sap for a ${u.volOne} of syrup. This is an estimate to compare with the boils below.`);
    } else doc.empty('No sap sugar (Brix) readings are logged at the tank for this season.');
    doc.sub('Sugar by trunk size, from readings at single trees');
    if (s.treeReadings) {
      doc.table([{ head: 'Trunk width', w: 0.4 }, { head: 'Trees', w: 0.2, align: 'r' }, { head: 'Readings', w: 0.2, align: 'r' }, { head: 'Average Brix', w: 0.2, align: 'r' }],
        s.treeBrix.map((b) => [b.label, int(b.trees), int(b.readings), b.mean !== null ? one(b.mean) : '-']), { total: ['All trees', int(s.treesWithBrix), int(s.treeReadings), s.treeBrix.some((b) => b.mean !== null) ? one(mean(s.treeBrix.flatMap((b) => (b.mean === null ? [] : Array(b.readings).fill(b.mean) as number[])))) : '-'], caption: 'Sugar by trunk size' });
      doc.note('Researchers have found sugar varies with trunk width and between seasons. A few readings cannot show that; this table is here so the pattern can be checked as readings build up.');
    } else doc.empty('No sugar readings have been taken at single trees yet.');
    if (s.detail.sap || s.detail.holes || s.detail.height || s.detail.system) {
      doc.sub('Tap details logged at single trees');
      doc.table([{ head: 'Measure', w: 0.5 }, { head: 'Readings', w: 0.25, align: 'r' }, { head: 'Average', w: 0.25, align: 'r' }], [
        [`Sap from the tree (${u.volS})`, int(s.detail.sap), s.detail.sapMean !== null ? u.vol(s.detail.sapMean) : '-'],
        ['Tap holes in the tree', int(s.detail.holes), s.detail.holesMean !== null ? one(s.detail.holesMean) : '-'],
        [`Tap height above ground (${u.lenS})`, int(s.detail.height), s.detail.heightMean !== null ? u.len(s.detail.heightMean) : '-'],
        ['Collected by gravity', int(s.detail.gravity), '-'], ['Collected by vacuum', int(s.detail.vacuum), '-'],
      ], { caption: 'Tap details' });
    }
    if (s.boils.length) {
      doc.sub('Boils');
      doc.table([{ head: 'Date', w: 0.28 }, { head: `Sap boiled (${u.volS})`, w: 0.25, align: 'r' }, { head: `Syrup (${u.volS})`, w: 0.22, align: 'r' }, { head: 'Sap per syrup', w: 0.25, align: 'r' }],
        s.boils.map((b) => [longDate(b.date), u.vol(b.sap), u.vol(b.syrup), b.ratio !== null ? `${one(b.ratio)} : 1` : '-']),
        { total: ['Season', u.vol(s.sapBoiled), u.vol(s.syrupMade), s.syrupMade > 0 ? `${one(s.sapBoiled / s.syrupMade)} : 1` : '-'], caption: 'Boils' });
      if (s.bottled > 0) doc.note(`${u.vol(s.bottled)} ${u.volW} of syrup were bottled this season.`);
    } else doc.empty('No boils are recorded for this season.');
  }

  if (on.has('seasons')) {
    head('seasons', 'Every season on record');
    doc.table([{ head: 'Season', w: 0.14 }, { head: 'First collection', w: 0.22 }, { head: 'Last collection', w: 0.22 }, { head: 'Days', w: 0.1, align: 'r' }, { head: `Sap (${u.volS})`, w: 0.12, align: 'r' }, { head: 'Brix', w: 0.08, align: 'r' }, { head: `Syrup (${u.volS})`, w: 0.12, align: 'r' }],
      s.bySeason.map((r) => [r.season, r.first ? longDate(r.first) : '-', r.last ? longDate(r.last) : '-', int(r.days), u.vol(r.gallons), r.brix !== null ? one(r.brix) : '-', u.vol(r.syrup)]), { caption: 'Seasons' });
  }

  if (on.has('context')) {
    head('context', 'What Oregon State researches');
    doc.para('Researchers at Oregon State University and elsewhere in the Pacific Northwest are studying bigleaf maple (Acer macrophyllum) as a sap crop. These are the questions the published work asks, and the figures this sugarbush can be set beside. They are summarized from the sources listed at the end of this section.');
    if (u.m) doc.note('The summaries below keep the units the sources use (US gallons, degrees F, inches).');
    for (const c of CONTEXT) { doc.sub(c.head); doc.para(c.text, { gap: 6 }); }
    if (s.brix) doc.para(`For this sugarbush: tank readings averaged ${one(s.brix.mean)} Brix, ${s.brix.mean >= 1 && s.brix.mean <= 1.5 ? 'inside' : 'outside'} the 1.0 to 1.5 range OSU Extension gives as typical for bigleaf maple.`, { gap: 6 });
    doc.sub('Sources');
    for (const x of SOURCES) doc.para(x, { size: 8.5, color: C.ink2, bullet: true, gap: 2 });
    doc.y += 4;
  }

  if (on.has('coverage')) {
    head('coverage', 'What Tapline records for them');
    doc.para('Each row is something the published research measures, and whether this app records it today. "Not yet" rows are limits on what this data can show, listed so no one reads more into the figures than is there.');
    const w = wants(s, o.units);
    doc.table([{ head: 'Researchers look for', w: 0.27, wrap: true }, { head: 'Recorded', w: 0.11 }, { head: 'How Tapline records it', w: 0.62, wrap: true }], w.map((x) => [x.what, x.status, x.how]), { caption: 'Coverage' });
    doc.note(`${int(w.filter((x) => x.status === 'Yes').length)} recorded, ${int(w.filter((x) => x.status === 'Partly').length)} in part, ${int(w.filter((x) => x.status === 'Not yet').length)} not yet.`);
    doc.sub('Why each matters');
    for (const x of w) doc.para(`${x.what}: ${x.why}`, { size: 9, bullet: true, gap: 2 });
    doc.y += 4;
  }

  if (on.has('limits')) {
    head('limits', 'How complete the data is');
    doc.table([{ head: 'What', w: 0.5 }, { head: 'Have it', w: 0.25, align: 'r' }, { head: 'Out of', w: 0.25, align: 'r' }],
      [['Tree pins with an elevation', int(s.withElevation), int(s.sites)], ['Tree pins with a trunk width', int(s.withDiameter), int(s.sites)], ['Collections with a Brix reading', int(s.collectionsWithBrix), int(s.collections)], ['Collection days with logged weather', int(s.collectionsWithWeather), int(s.days.length)]], { caption: 'Coverage' });
    doc.sub('What to keep in mind');
    for (const t of [
      'Most sap is measured at the tank, not at each tree. Sap from a single tree is logged only where someone entered it, so tree-level yield can be worked out only for those trees.',
      'Tap holes and tap height are logged only where someone entered them, so a tree with none is counted as one tap.',
      'Collection days are the days someone went to the tank. A day with no entry may be a day with no run, or a day nobody checked.',
      'Weather is the forecast the app saved for that date, not a reading taken at the trees.',
      'Positions are rounded to about 1 km, and elevations to 10 m, on purpose. The GPS height behind them can be off by tens of metres.',
      'One sugarbush and few seasons cannot show a general pattern. Treat the figures as a starting point.',
    ]) doc.para(t, { bullet: true, gap: 3 });
  }

  if (on.has('files')) {
    head('files', 'The data files');
    doc.para('The same records come as spreadsheet files and a short note. Every file uses the same tree codes (T001 and up).');
    doc.table([{ head: 'File', w: 0.2 }, { head: 'One row for', w: 0.28, wrap: true }, { head: 'Columns', w: 0.52, wrap: true }], [
      ['trees.csv', 'each tree pin', fileCols(o.units).trees],
      ['taps.csv', 'each tap event', 'season, date, tree, event (tap, pause, resume, remove)'],
      ['readings.csv', 'each measurement at a tree', fileCols(o.units).readings],
      ['collections.csv', 'each sap collection', fileCols(o.units).collections],
      ['README.txt', 'the whole export', 'what each file holds and what is left out'],
    ], { caption: 'Files' });
  }
  doc.note(`Made ${made} by the sugarbush's owner, who decides who receives it. Questions about the data go to the owner.`);
  void W; void M;
  return doc.finish();
}
