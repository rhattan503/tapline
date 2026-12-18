// Field log validation. Guarantee: pure, no DOM; messages are plain words for the person at the tank.
// Copyright (c) Brass & Ember.
import type { Role, TankEventKind } from '../../domain/types';
import { GAL, isMetric, typedWidthToInches, volUnit, volUnitCap, widthUnit } from '../../domain/units';

// Volumes are typed in the unit in use (gallons or litres) and checked in it, so every message speaks that unit.
// What they return is gallons, how volumes are kept. Limits are the same real amount in either unit.
const VOL = /^(\d+(\.\d{1,2})?|\.\d{1,2})$/;
const toGal = (typed: number): number => (isMetric() ? Math.round((typed / GAL) * 100) / 100 : typed);
const limit = (gal: number): number => (isMetric() ? Math.floor(gal * GAL) : gal);

export const MAX_GALLONS = 2000;

export type TankLogResult = { ok: true; gallons?: number } | { ok: false; message: string };

export function validateTankLog(input: { kind: TankEventKind; gallons?: string; role: Role }): TankLogResult {
  if (input.role === 'expert') {
    return { ok: false, message: "Experts can't log at the tank. Add a note on a tree instead." };
  }
  if (input.kind !== 'collect' && input.kind !== 'boil' && input.kind !== 'bottle') return { ok: true };
  const raw = (input.gallons ?? '').trim();
  if (!VOL.test(raw)) {
    return { ok: false, message: `Enter the ${volUnit()} as a number with up to two decimals, like ${isMetric() ? '9.5' : '2.5'}.` };
  }
  const typed = Number(raw);
  if (typed <= 0) return { ok: false, message: `${volUnitCap()} must be more than 0.` };
  if (typed > limit(MAX_GALLONS)) return { ok: false, message: `${volUnitCap()} can't be more than ${limit(MAX_GALLONS)}.` };
  const gallons = toGal(typed);
  if (gallons <= 0) return { ok: false, message: `${volUnitCap()} must be more than 0.` };
  return { ok: true, gallons };
}

export const MAX_BRIX = 15;
export type BrixResult = { ok: true; brix?: number } | { ok: false; message: string };

/** The sugar reading is optional: blank is fine; otherwise a number above 0, up to 15, with one decimal. */
export function validateBrix(raw: string | undefined): BrixResult {
  const text = (raw ?? '').trim();
  if (!text) return { ok: true };
  if (!/^(\d+(\.\d)?|\.\d)$/.test(text)) return { ok: false, message: 'Enter the Brix as a number with one decimal, like 1.4, or leave it blank.' };
  const brix = Number(text);
  if (brix <= 0) return { ok: false, message: 'Brix must be more than 0, or leave it blank.' };
  if (brix > MAX_BRIX) return { ok: false, message: `Brix can't be more than ${MAX_BRIX}.` };
  return { ok: true, brix };
}

export type DetailResult = { ok: true; detail: import('../../domain/events').TapDetail } | { ok: false; message: string };
const num = (raw: string | undefined): string => (raw ?? '').trim();
/** The optional tap details on a measurement: sap from this tree, holes, tap height, gravity or vacuum. Blank is fine; anything typed must make sense. */
export function validateTapDetail(f: { sapGal?: string; holes?: string; heightIn?: string; system?: string }): DetailResult {
  const detail: import('../../domain/events').TapDetail = {};
  const sap = num(f.sapGal);
  if (sap) {
    if (!VOL.test(sap) || Number(sap) <= 0 || Number(sap) > limit(100) || toGal(Number(sap)) <= 0) return { ok: false, message: `Sap from this tree: enter ${volUnit()} above 0 and up to ${limit(100)}, with up to two decimals, or leave it blank.` };
    detail.sapGal = toGal(Number(sap));
  }
  const holes = num(f.holes);
  if (holes) {
    if (!/^\d$/.test(holes) || Number(holes) < 1 || Number(holes) > 6) return { ok: false, message: 'Tap holes: enter a whole number from 1 to 6, or leave it blank.' };
    detail.holes = Number(holes);
  }
  const h = num(f.heightIn);
  if (h) {
    const top = isMetric() ? 300 : 120;
    if (!/^(\d+(\.\d)?|\.\d)$/.test(h) || Number(h) <= 0 || Number(h) > top) return { ok: false, message: `Tap height: enter ${widthUnit()} above the ground, more than 0 and up to ${top}, or leave it blank.` };
    detail.heightIn = Math.round(typedWidthToInches(Number(h)) * 10) / 10;
    if (detail.heightIn <= 0) return { ok: false, message: `Tap height: that is too small to measure. Enter at least ${isMetric() ? 1 : 0.1} ${widthUnit()}, or leave it blank.` };
  }
  if (f.system === 'gravity' || f.system === 'vacuum') detail.system = f.system;
  return { ok: true, detail };
}

export const MAX_SYRUP = 200;
export type SyrupResult = { ok: true; syrup: number } | { ok: false; message: string };

/** Syrup made in a boil: required, a number up to two decimals, above 0, and less than the sap boiled. */
export function validateSyrup(raw: string | undefined, sapGallons: number): SyrupResult {
  const text = (raw ?? '').trim();
  if (!VOL.test(text)) return { ok: false, message: `Enter the syrup made as ${volUnit()} with up to two decimals, like ${isMetric() ? '1.9' : '0.5'}.` };
  const typed = Number(text);
  if (typed <= 0) return { ok: false, message: 'Syrup made must be more than 0.' };
  if (typed > limit(MAX_SYRUP)) return { ok: false, message: `Syrup made can't be more than ${limit(MAX_SYRUP)}.` };
  const syrup = toGal(typed);
  if (syrup <= 0) return { ok: false, message: 'Syrup made must be more than 0.' };
  if (syrup >= sapGallons) return { ok: false, message: 'Syrup made must be less than the sap boiled. Check the two numbers.' };
  return { ok: true, syrup };
}
