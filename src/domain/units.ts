// Imperial or metric. Guarantee: pure; one setting for the whole app, defaulting to imperial; every stored number stays in the
// unit it was always kept in (metres, degrees F, gallons), only what is shown and typed changes. Copyright (c) Brass & Ember.
export type UnitSystem = 'imperial' | 'metric';
export const UNITS_KEY = 'tapline.units';
export const parseUnits = (v: string | null | undefined): UnitSystem => (v === 'metric' ? 'metric' : 'imperial');

let current: UnitSystem = 'imperial';
export const setUnits = (u: UnitSystem): void => { current = u; };
export const getUnits = (): UnitSystem => current;
export const isMetric = (): boolean => current === 'metric';

export const FT = 3.28084;
const n0 = (n: number): string => Math.round(n).toLocaleString('en-US');

/** A walking distance: "40 ft" or "0.3 mi", or "12 m" or "1.4 km". */
export function lengthWords(m: number): string {
  if (isMetric()) {
    if (m >= 1000) return `${(m / 1000).toFixed(1)} km`;
    return `${Math.max(1, m < 50 ? Math.round(m) : Math.round(m / 5) * 5)} m`;
  }
  const ft = m * FT;
  if (ft >= 1320) return `${(ft / 5280).toFixed(1)} mi`;
  return `${Math.max(1, ft < 100 ? Math.round(ft) : Math.round(ft / 5) * 5)} ft`;
}
const SQFT_PER_M2 = FT * FT;
/** A ground area kept in square metres: "9.2 acres" or "3.7 ha"; small ones as square feet or metres. */
export function areaWords(m2: number): string {
  if (isMetric()) return m2 >= 10000 ? `${round(m2 / 10000, 1)} ha` : `${n0(m2)} m²`;
  const acres = (m2 * SQFT_PER_M2) / 43560;
  return acres >= 0.1 ? `${round(acres, 1)} ${round(acres, 1) === 1 ? 'acre' : 'acres'}` : `${n0(m2 * SQFT_PER_M2)} sq ft`;
}
/** A height or a drop, to the whole foot or metre. */
export const heightWords = (m: number): string => (isMetric() ? `${n0(m)} m` : `${n0(m * FT)} ft`);
export const heightUnit = (): string => (isMetric() ? 'metres' : 'feet');
/** A height someone typed, in the unit in use, as metres. Undefined for anything that is not a number. */
export function typedHeightToMetres(text: string): number | undefined {
  const t = text.trim();
  if (!/^-?\d+(\.\d+)?$/.test(t)) return undefined;
  return isMetric() ? Number(t) : Number(t) / FT;
}
/** A trunk width typed in the unit in use, as inches (how it is kept). */
export const typedWidthToInches = (n: number): number => (isMetric() ? n / 2.54 : n);
export const widthUnit = (): string => (isMetric() ? 'centimetres' : 'inches');
export const widthWords = (inches: number): string => (isMetric() ? `${Math.round(inches * 2.54)} cm` : `${inches} in`);

/** A temperature kept in degrees F, shown as 28° F or -2° C. `bare` leaves the letter off. */
export function tempWords(f: number, bare = false): string {
  const v = isMetric() ? Math.round(((f - 32) * 5) / 9) : Math.round(f);
  return bare ? `${v}°` : `${v}°${isMetric() ? 'C' : 'F'}`;
}
export const freezeWords = (): string => (isMetric() ? '0°' : '32°');

export const UNIT_CHOICES: { id: UnitSystem; label: string }[] = [
  { id: 'imperial', label: 'Imperial (ft, mi, °F)' }, { id: 'metric', label: 'Metric (m, km, °C)' },
];

export const GAL = 3.78541;
const round = (n: number, d: number): number => Math.round(n * 10 ** d) / 10 ** d;
/** Sap or syrup volume kept in gallons, shown as "2.5 gal" or "9.5 L". */
export const volWords = (gal: number, digits = 1): string => (isMetric() ? `${round(gal * GAL, digits)} L` : `${round(gal, digits)} gal`);
/** The number alone, in the unit in use. */
export const volNum = (gal: number, digits = 1): number => (isMetric() ? round(gal * GAL, digits) : round(gal, digits));
export const volUnit = (): string => (isMetric() ? 'litres' : 'gallons');
export const volUnitCap = (): string => (isMetric() ? 'Litres' : 'Gallons');
