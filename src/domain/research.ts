// Research export. Guarantee: pure; turns the season's records into a small, anonymous data set a university team can use,
// with no names, emails, notes, photos or exact positions in it. Location is rounded to 0.01 degree (about 1 km) and
// elevation to 10 m, so the sugarbush is a region, not an address. Tree codes are numbers, in order of tree name.
// Gallons are read at the tank, not per tree: the data dictionary says so. Copyright (c) Brass & Ember.
import type { Tank, TankEvent, Tree, TreeEvent } from './types';
import type { DayForecast } from './outlook';
import { sizeNote } from './taps';

export interface ResearchInput {
  exportedAt: number; trees: Tree[]; tanks: Tank[]; treeEvents: TreeEvent[]; tankEvents: TankEvent[]; weatherDays: DayForecast[];
  /** Pacific calendar date of a time, as YYYY-MM-DD. */
  dateOf: (ms: number) => string;
}
export interface ResearchResult { csv: { trees: string; collections: string; taps: string; readings: string }; readme: string }

const r2 = (n: number): number => Math.round(n * 100) / 100;
const cell = (v: unknown): string => (v === undefined || v === null ? '' : String(v));
const toCsv = (cols: string[], rows: Record<string, unknown>[]): string =>
  [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');

/** The tree pins in code order (by name), and each one's anonymous code: T001, T002 and so on. Shared by the files and the report. */
export function treeCodes(trees: Tree[]): { sites: Tree[]; code: Map<string, string> } {
  const sites = trees.filter((t) => t.kind === 'tree').sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', undefined, { numeric: true }));
  return { sites, code: new Map(sites.map((t, n) => [t.id, `T${String(n + 1).padStart(3, '0')}`])) };
}
/** Trunk width in inches: the width typed for the tree, else the largest size written in its name. */
export function diameterIn(t: Tree): number | undefined {
  if (t.dbhIn !== undefined && t.dbhIn > 0) return t.dbhIn;
  const size = sizeNote(t.name);
  return size ? Math.max(...size.inches) : undefined;
}

/** The files' column names, in imperial (as they have always been) or metric. */
export function fileCols(units?: 'imperial' | 'metric'): { trees: string; readings: string; collections: string; taps: string } {
  const m = units === 'metric';
  return {
    trees: `tree, species, ${m ? 'diameter_cm' : 'diameter_in'}, several_trees_one_pin, tap_plan, lat_0_01deg, lon_0_01deg, elevation_m_10`,
    taps: 'season, date, tree, event',
    readings: `season, date, tree, brix, ${m ? 'sap_l' : 'sap_gal'}, tap_holes, ${m ? 'tap_height_cm' : 'tap_height_in'}, collection`,
    collections: `season, date, ${m ? 'litres' : 'gallons'}, brix, ${m ? 'low_c, high_c' : 'low_f, high_f'}, precip_pct`,
  };
}
const GAL = 3.78541, CM = 2.54;
const r1 = (n: number): number => Math.round(n * 10) / 10;

export function buildResearchExport(i: ResearchInput, units?: 'imperial' | 'metric'): ResearchResult {
  const m = units === 'metric';
  const cols = fileCols(units);
  const { sites, code } = treeCodes(i.trees);
  const weather = new Map(i.weatherDays.map((d) => [d.date, d]));

  const trees = sites.map((t) => {
    const dia = diameterIn(t);
    const grouped = /\bx\s?\d/i.test(t.name) || /\b\d+\s*trees\b/i.test(t.name);
    return {
      tree: code.get(t.id), species: t.species, [m ? 'diameter_cm' : 'diameter_in']: dia === undefined ? '' : m ? r1(dia * CM) : dia, several_trees_one_pin: grouped ? 'yes' : 'no',
      tap_plan: t.tapPlan, lat_0_01deg: r2(t.lat), lon_0_01deg: r2(t.lon), elevation_m_10: t.eleM === undefined ? '' : Math.round(t.eleM / 10) * 10,
    };
  });

  const taps = i.treeEvents.filter((e) => code.has(e.treeId) && ['tap', 'pause', 'resume', 'remove'].includes(e.kind))
    .sort((a, b) => a.at - b.at)
    .map((e) => ({ season: e.season, date: i.dateOf(e.at), tree: code.get(e.treeId), event: e.kind }));

  const readings = i.treeEvents.filter((e) => code.has(e.treeId) && e.kind === 'measure' && (e.brix !== undefined || e.sapGal !== undefined || e.holes !== undefined || e.heightIn !== undefined || e.system !== undefined)).sort((a, b) => a.at - b.at)
    .map((e) => ({ season: e.season, date: i.dateOf(e.at), tree: code.get(e.treeId), brix: e.brix, [m ? 'sap_l' : 'sap_gal']: e.sapGal === undefined ? undefined : m ? r2(e.sapGal * GAL) : e.sapGal, tap_holes: e.holes, [m ? 'tap_height_cm' : 'tap_height_in']: e.heightIn === undefined ? undefined : m ? r1(e.heightIn * CM) : e.heightIn, collection: e.system }));

  const collections = i.tankEvents.filter((e) => e.kind === 'collect' && e.gallons !== undefined).sort((a, b) => a.at - b.at)
    .map((e) => {
      const date = i.dateOf(e.at); const w = weather.get(date);
      return { season: e.season, date, [m ? 'litres' : 'gallons']: m ? r2(e.gallons! * GAL) : e.gallons, brix: e.brix ?? '', ...(m ? { low_c: w ? r1(((w.lowF - 32) * 5) / 9) : '', high_c: w ? r1(((w.highF - 32) * 5) / 9) : '' } : { low_f: w?.lowF ?? '', high_f: w?.highF ?? '' }), precip_pct: w?.precipPct ?? '' };
    });

  const readme = [
    'Tapline research export: bigleaf maple (Acer macrophyllum) sugarbush, Oregon.',
    `Made ${i.dateOf(i.exportedAt)} by the owner, who decides who gets it. It holds no names, emails, notes or photos.`,
    '',
    `trees.csv: one row per tree pin. tree = code; ${m ? 'diameter_cm' : 'diameter_in'} = trunk width at chest height as typed for the tree, else the largest size written in its name (blank if neither);`,
    '  several_trees_one_pin = yes when one pin stands for a group; lat/lon rounded to 0.01 degree (about 1 km); elevation rounded to 10 m.',
    'taps.csv: dated tap, pause, resume and remove events per tree code, in Pacific time.',
    `readings.csv: each measurement taken at one tree, by tree code and date: sap sugar (brix), sap from that tree (${m ? 'sap_l, in litres' : 'sap_gal, in US gallons'}), tap holes, tap height above the ground in ${m ? 'centimetres' : 'inches'}, and collection (gravity or vacuum). Blank when not recorded.`,
    `collections.csv: each sap collection from the tank. ${m ? 'litres' : 'gallons'} = total read at the tank, not per tree, so it cannot be tied to one tree.`,
    `  ${m ? 'low_c / high_c (degrees Celsius)' : 'low_f / high_f (degrees Fahrenheit)'} / precip_pct = the logged weather for that date, when one was saved (blank if none).`,
    '',
    'collections.csv also carries the Brix read at the tank (brix) when one was logged.',
    'Per-tree sap, tap holes and tap height are only as complete as the readings in readings.csv; many trees may have none.',
  ].join('\n');

  return {
    csv: {
      trees: toCsv(cols.trees.split(', '), trees),
      taps: toCsv(cols.taps.split(', '), taps),
      readings: toCsv(cols.readings.split(', '), readings),
      collections: toCsv(cols.collections.split(', '), collections),
    },
    readme,
  };
}
