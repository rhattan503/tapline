// Sugarmaker's calculators. Guarantee: pure functions, no storage; a missing or silly input gives null, never NaN text.
// Bigleaf maple (Pacific Northwest) numbers: sap averages 1.0 to 1.5 Brix (Oregon State EM 9163; Washington mean 1.3, range 0.7 to 1.9,
// Braun 2022); 3 to 6 gallons of sap per tree a season in the old USDA Forest Service trials (PNW-RN-181); WSU Extension: trees from
// 7 to 8 inches across, 60 to 90 gallons of sap per gallon of syrup, 88.2 divided by Brix for 66.9 Brix syrup; finish 7°F above boiling water.
// Copyright (c) Brass & Ember.

export const GAL_TO_L = 3.785411784;
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').trim());
  return Number.isFinite(n) && String(v ?? '').trim() !== '' ? n : null;
};
const round = (n: number, d = 1): number => Math.round(n * 10 ** d) / 10 ** d;

/** Gallons of sap it takes to make one gallon of syrup (Rule of 86: 86 divided by the sap's Brix). */
export const WSU_RULE = 88.2;
export function sapPerSyrup(brix: number, rule = 86): number | null {
  return brix > 0 && brix <= 20 ? rule / brix : null;
}

export interface SeasonEstimate { sapGal: number; syrupGal: number; ratio: number; bottles8oz: number }
export function seasonEstimate(taps: unknown, galPerTap: unknown, brix: unknown): SeasonEstimate | null {
  const t = num(taps), g = num(galPerTap), b = num(brix);
  if (t === null || g === null || b === null || t < 0 || g < 0) return null;
  const ratio = sapPerSyrup(b);
  if (ratio === null) return null;
  const sapGal = t * g;
  const syrupGal = sapGal / ratio;
  return { sapGal: round(sapGal), syrupGal: round(syrupGal, 1), ratio: round(ratio, 1), bottles8oz: Math.floor(syrupGal * 16) };
}

export type Health = 'good' | 'fair' | 'poor';
/** How many taps a tree can carry by trunk width (inches at chest height) and health. */
export function tapsForTree(dbh: unknown, health: Health = 'good'): { taps: number; why: string } | null {
  const d = num(dbh);
  if (d === null || d <= 0) return null;
  if (health === 'poor') return { taps: 0, why: 'A tree in poor health is left alone this year.' };
  let taps = d < 7 ? 0 : d < 18 ? 1 : d < 25 ? 2 : 3;
  let why = taps === 0 ? 'Under 7 inches across is too small to tap bigleaf maple yet.' : `${d} inches across holds ${taps} tap${taps === 1 ? '' : 's'}.`;
  if (health === 'fair' && taps > 1) { taps = 1; why = 'A tree in fair health gets one tap at most.'; }
  return { taps, why };
}

export const fToC = (f: number): number => ((f - 32) * 5) / 9;
export const cToF = (c: number): number => (c * 9) / 5 + 32;

/** Syrup is done 7°F above the temperature water boils at today (it moves with the weather). */
export function finishTemp(waterBoilsF: unknown): number | null {
  const w = num(waterBoilsF);
  return w !== null && w > 190 && w < 220 ? round(w + 7, 1) : null;
}

/** Specific gravity from Brix (the standard polynomial), then degrees Baumé. */
export function brixToBaume(brix: unknown): { sg: number; baume: number } | null {
  const b = num(brix);
  if (b === null || b < 0 || b > 85) return null;
  const sg = 1 + b / (258.6 - (b / 258.2) * 227.1);
  return { sg: round(sg, 4), baume: round(145 - 145 / sg, 1) };
}

/** Reverse osmosis: how much sap is left to boil after the membrane takes water out. */
export function reverseOsmosis(sapGal: unknown, sapBrix: unknown, concBrix: unknown): { concentrateGal: number; waterRemovedGal: number; savedPct: number; syrupGal: number } | null {
  const s = num(sapGal), a = num(sapBrix), c = num(concBrix);
  if (s === null || a === null || c === null || s < 0 || a <= 0 || c < a) return null;
  const ratio = sapPerSyrup(a);
  if (ratio === null) return null;
  const conc = (s * a) / c;
  return { concentrateGal: round(conc), waterRemovedGal: round(s - conc), savedPct: s > 0 ? Math.round(((s - conc) / s) * 100) : 0, syrupGal: round(s / ratio, 1) };
}
