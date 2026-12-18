// A new point added from where a person stands. Guarantee: pure; a point is built only from a real GPS fix and checked
// input, with the same fields as a point imported from Gaia. Copyright (c) Brass & Ember.
import { heightUnit, heightWords, lengthWords } from './units';
import { distanceM, type Here } from './geo';
import type { TapPlan, Tree } from './types';

export interface NewPointInput { name?: string; species?: string; tapPlan?: string; notes?: string; dbh?: string; /** Elevation in feet typed by the person; used instead of the GPS height. */ eleFt?: string }

const PLANS: TapPlan[] = ['yes', 'maybe', 'no'];
export const DEFAULT_SPECIES = 'Big leaf maple';

/** A name for the next point that no other point has: "Point 1", "Point 2" and so on. */
export function nextPointName(trees: Pick<Tree, 'name'>[]): string {
  const used = new Set(trees.map((t) => t.name.trim().toLowerCase()));
  for (let n = 1; ; n++) if (!used.has(`point ${n}`)) return `Point ${n}`;
}

export function buildPoint(input: NewPointInput, here: Here | undefined, id: string, trees: Pick<Tree, 'name'>[]): { tree: Tree } | { error: string } {
  if (!here || !Number.isFinite(here.lat) || !Number.isFinite(here.lon)) return { error: 'Tapline has not found where you are yet. Wait for the GPS, then save.' };
  if (here.accuracyM > MAX_ACCURACY_M) return { error: `The GPS is only good to about ${Math.round(here.accuracyM)} m here. Move into the open, wait for the bar to fill, then save.` };
  const name = (input.name ?? '').trim() || nextPointName(trees);
  if (name.length > 60) return { error: 'Keep the name to 60 letters or fewer.' };
  const species = (input.species ?? '').trim() || DEFAULT_SPECIES;
  if (species.length > 60) return { error: 'Keep the species to 60 letters or fewer.' };
  const tapPlan = (input.tapPlan ?? 'maybe') as TapPlan;
  if (!PLANS.includes(tapPlan)) return { error: 'Pick yes, maybe or no for tapping.' };
  const notes = (input.notes ?? '').trim();
  if (notes.length > 500) return { error: 'Keep the notes to 500 letters or fewer.' };
  const raw = (input.dbh ?? '').trim();
  let dbhIn: number | undefined;
  if (raw !== '') {
    dbhIn = Number(raw);
    if (!/^\d{1,3}(\.\d)?$/.test(raw) || dbhIn < 1 || dbhIn > 120) return { error: 'Enter the trunk width in inches, like 14 or 14.5.' };
  }
  const eleRaw = (input.eleFt ?? '').trim();
  let eleM: number | undefined;
  if (eleRaw !== '') {
    if (!/^\d{1,5}(\.\d)?$/.test(eleRaw) || Number(eleRaw) > 15000) return { error: 'Enter the elevation in feet, like 2600.' };
    eleM = Math.round(Number(eleRaw) / 3.28084);
  } else if (here.altM !== undefined && Number.isFinite(here.altM)) eleM = Math.round(here.altM);
  const tree: Tree = {
    id, kind: 'tree', name, species, lat: Math.round(here.lat * 1e6) / 1e6, lon: Math.round(here.lon * 1e6) / 1e6,
    tapPlan, notes,
    ...(eleM !== undefined ? { eleM } : {}),
    accM: Math.round(here.accuracyM * 10) / 10,
    ...(eleRaw === '' && here.altAccM !== undefined ? { altAccM: Math.round(here.altAccM * 10) / 10 } : {}),
    ...(dbhIn !== undefined ? { dbhIn } : {}),
  };
  return { tree };
}

/**
 * One steadier reading from many. A single GPS fix wanders by metres, and height wanders more, so the best half of the
 * readings (smallest error first) are averaged, each weighted by how sure it was. Same input, same answer.
 */
export function averageFixes(samples: Here[]): Here | undefined {
  const good = samples.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon) && Number.isFinite(s.accuracyM) && s.accuracyM > 0);
  if (!good.length) return undefined;
  const kept = [...good].sort((a, b) => a.accuracyM - b.accuracyM).slice(0, Math.max(1, Math.ceil(good.length / 2)));
  const w = (a: number): number => 1 / (a * a);
  const wSum = kept.reduce((t, s) => t + w(s.accuracyM), 0);
  const lat = kept.reduce((t, s) => t + s.lat * w(s.accuracyM), 0) / wSum;
  const lon = kept.reduce((t, s) => t + s.lon * w(s.accuracyM), 0) / wSum;
  const accuracyM = kept.reduce((t, s) => t + s.accuracyM, 0) / kept.length;
  const withAlt = kept.filter((s) => s.altM !== undefined && Number.isFinite(s.altM));
  const aw = (s: Here): number => w(s.altAccM && s.altAccM > 0 ? s.altAccM : s.accuracyM * 2);
  const aSum = withAlt.reduce((t, s) => t + aw(s), 0);
  const out: Here = { lat, lon, accuracyM };
  if (withAlt.length) {
    out.altM = withAlt.reduce((t, s) => t + s.altM! * aw(s), 0) / aSum;
    out.altAccM = withAlt.reduce((t, s) => t + (s.altAccM ?? s.accuracyM * 2), 0) / withAlt.length;
  }
  return out;
}

/** Seconds of readings that make a steady point: long enough for the GPS to settle, short enough to stand through. */
export const CAPTURE_SECS = 20;

/** A reading older than this is from where the person may no longer be. */
export const SAMPLE_MAX_AGE_MS = 45_000;
/** A spot no better than this is not worth saving as a tree. */
export const MAX_ACCURACY_M = 50;

const HEIGHT_NEAR_M = 80;
const HEIGHT_BASE_M = 15; // a phone's GPS height is often this far off on its own
const HEIGHT_SLOPE = 0.5; // and the ground itself may rise this much for each metre across

/**
 * Does a captured height fit the trees around it? Each neighbour with a known elevation allows a difference of
 * 15 m plus half the distance (a steep slope); the point is flagged only when the nearest few all disagree, so one
 * odd neighbour does not raise it. It can say a height looks off, not why.
 */
export function heightCheck(spot: { lat: number; lon: number; eleM?: number }, trees: Pick<Tree, 'lat' | 'lon' | 'eleM' | 'kind'>[]): string | undefined {
  if (spot.eleM === undefined) return undefined;
  const near = trees
    .filter((t) => t.kind === 'tree' && t.eleM !== undefined)
    .map((t) => ({ d: distanceM(spot, t), diff: spot.eleM! - t.eleM! }))
    .filter((n) => n.d <= HEIGHT_NEAR_M)
    .sort((a, b) => a.d - b.d)
    .slice(0, 3);
  if (!near.length) return undefined;
  if (!near.every((n) => Math.abs(n.diff) > HEIGHT_BASE_M + HEIGHT_SLOPE * n.d)) return undefined;
  const diffs = near.map((n) => n.diff).sort((a, b) => a - b);
  const mid = diffs[Math.floor(diffs.length / 2)]!;
  return `This height is about ${heightWords(Math.abs(mid))} ${mid < 0 ? 'lower' : 'higher'} than the ${near.length === 1 ? 'tree' : near.length + ' trees'} next to it (${lengthWords(near[0]!.d)} away). The phone's GPS height may be off. Press Save again to keep it, or type the elevation in ${heightUnit()}.`;
}
