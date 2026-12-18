// Ground height and slope from free elevation tiles (Terrarium PNGs). Guarantee: pure maths, no I/O; every answer says where it came
// from. Heights are metres above sea level from a 10 m class model, so they are smooth and agree with each other, which is what a hose
// run needs, but are not survey grade. Copyright (c) Brass & Ember.
export const TERRAIN_URL = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png';
export const TERRAIN_ZOOM = 14;
export const TILE = 256;
export interface LL { lat: number; lon: number }

const rad = (d: number): number => (d * Math.PI) / 180;
export const terrainUrl = (z: number, x: number, y: number): string => TERRAIN_URL.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));

/** The tile holding a point, and the point's position inside it in pixels (fractions allowed). */
export function tilePixel(lat: number, lon: number, z: number): { x: number; y: number; px: number; py: number } {
  const n = 2 ** z;
  const fx = ((lon + 180) / 360) * n, fy = ((1 - Math.asinh(Math.tan(rad(lat))) / Math.PI) / 2) * n;
  const x = Math.floor(fx), y = Math.floor(fy);
  return { x, y, px: (fx - x) * TILE, py: (fy - y) * TILE };
}
/** Metres on the ground that one pixel of a tile covers at this latitude. */
export const metresPerPixel = (lat: number, z: number): number => (156543.03392 * Math.cos(rad(lat))) / 2 ** z;

/** Terrarium: height in metres = red * 256 + green + blue / 256 - 32768. `rgba` is a tile's pixels, four bytes each. */
export function decodeTerrarium(rgba: ArrayLike<number>): Float32Array {
  const out = new Float32Array(TILE * TILE);
  for (let i = 0; i < out.length; i++) out[i] = rgba[i * 4]! * 256 + rgba[i * 4 + 1]! + rgba[i * 4 + 2]! / 256 - 32768;
  return out;
}
/** Height at a fractional pixel, blended between the four around it. */
export function bilinear(h: Float32Array, px: number, py: number): number {
  const x = Math.max(0, Math.min(TILE - 1.001, px - 0.5)), y = Math.max(0, Math.min(TILE - 1.001, py - 0.5));
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const a = h[y0 * TILE + x0]!, b = h[y0 * TILE + x0 + 1]!, c = h[(y0 + 1) * TILE + x0]!, d = h[(y0 + 1) * TILE + x0 + 1]!;
  return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
}
/** Slope of the ground in degrees at every pixel, from the height of the pixels either side. */
export function slopeDegrees(h: Float32Array, mpp: number): Float32Array {
  const out = new Float32Array(TILE * TILE);
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const xl = Math.max(0, x - 1), xr = Math.min(TILE - 1, x + 1), yu = Math.max(0, y - 1), yd = Math.min(TILE - 1, y + 1);
    const dx = (h[y * TILE + xr]! - h[y * TILE + xl]!) / ((xr - xl) * mpp), dy = (h[yd * TILE + x]! - h[yu * TILE + x]!) / ((yd - yu) * mpp);
    out[y * TILE + x] = (Math.atan(Math.hypot(dx, dy)) * 180) / Math.PI;
  }
  return out;
}

/** How steep, for hose lines: each band has a plain name, so colour is never the only signal. */
export const SLOPE_BANDS: { upTo: number; label: string; rgb: [number, number, number] }[] = [
  { upTo: 3, label: 'Under 3°: nearly flat, sap may not run', rgb: [64, 137, 214] },
  { upTo: 8, label: '3 to 8°: gentle, good for gravity lines', rgb: [76, 175, 80] },
  { upTo: 15, label: '8 to 15°: moderate', rgb: [230, 200, 60] },
  { upTo: 25, label: '15 to 25°: steep', rgb: [240, 140, 40] },
  { upTo: 90, label: 'Over 25°: very steep', rgb: [200, 50, 50] },
];
export const slopeBand = (deg: number): number => { const i = SLOPE_BANDS.findIndex((b) => deg < b.upTo); return i < 0 ? SLOPE_BANDS.length - 1 : i; };

/** A tile of slope shading as RGBA bytes: a translucent colour for each band. */
export function shadeTile(slope: Float32Array): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(new ArrayBuffer(TILE * TILE * 4));
  for (let i = 0; i < slope.length; i++) { const [r, g, b] = SLOPE_BANDS[slopeBand(slope[i]!)]!.rgb; out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b; out[i * 4 + 3] = 150; }
  return out;
}

const R = 6371008.8;
export function metres(a: LL, b: LL): number {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
export const pathLength = (pts: LL[]): number => pts.slice(1).reduce((t, p, i) => t + metres(pts[i]!, p), 0);

/** Points along a route every stepM metres (and its two ends), each with the distance walked to reach it. */
export function sampleRoute(route: LL[], stepM: number): { lat: number; lon: number; d: number }[] {
  if (route.length < 2) return route.map((p) => ({ ...p, d: 0 }));
  const out = [{ ...route[0]!, d: 0 }];
  let walked = 0, next = stepM;
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1]!, b = route[i]!, len = metres(a, b);
    while (len > 0 && next <= walked + len) { const t = (next - walked) / len; out.push({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t, d: next }); next += stepM; }
    walked += len;
  }
  const end = route[route.length - 1]!;
  if (out[out.length - 1]!.d < walked - 0.01) out.push({ ...end, d: walked });
  return out;
}

export interface ProfileStats {
  lengthM: number; dropM: number; /** start minus end, positive when the sap end is lower */
  climbM: number; /** metres the line climbs on the way to the sap end, after ignoring ground noise */
  worst?: { fromM: number; toM: number; gainM: number };
  steepestPct: number; verdict: 'downhill' | 'climbs' | 'flat';
}
const NOISE_M = 1.5;
/** Walks the profile toward its sap end (`h` ordered from the far end to the tank) and counts uphill stretches bigger than the ground noise. */
export function analyzeProfile(h: { d: number; ele: number }[]): ProfileStats {
  if (h.length < 2) return { lengthM: 0, dropM: 0, climbM: 0, steepestPct: 0, verdict: 'flat' };
  const lengthM = h[h.length - 1]!.d, dropM = h[0]!.ele - h[h.length - 1]!.ele;
  let climb = 0, worst: ProfileStats['worst'];
  let low = h[0]!.ele, lowAt = h[0]!.d;
  for (let i = 1; i < h.length; i++) {
    const p = h[i]!;
    if (p.ele < low) { low = p.ele; lowAt = p.d; }
    else if (p.ele - low > NOISE_M) { // went up by more than noise since the lowest point so far
      const gain = p.ele - low;
      if (!worst || gain > worst.gainM) worst = { fromM: lowAt, toM: p.d, gainM: gain };
    }
  }
  // total climb: sum of rises after smoothing by NOISE_M
  let ref = h[0]!.ele;
  for (let i = 1; i < h.length; i++) { const e = h[i]!.ele; if (e < ref) ref = e; else if (e - ref > NOISE_M) { climb += e - ref; ref = e; } }
  let steepest = 0;
  for (let i = 1; i < h.length; i++) { const run = h[i]!.d - h[i - 1]!.d; if (run > 0) steepest = Math.max(steepest, (Math.abs(h[i]!.ele - h[i - 1]!.ele) / run) * 100); }
  const verdict = climb > 0 ? 'climbs' : Math.abs(dropM) < NOISE_M ? 'flat' : 'downhill';
  return { lengthM, dropM, climbM: climb, worst, steepestPct: steepest, verdict };
}
/** Which way a line runs: from its far end toward the tank. Returns the route ordered so the last point is the end nearer the tank. */
export function towardTank(route: LL[], tank: LL | undefined): LL[] {
  if (!tank || route.length < 2) return route;
  return metres(route[0]!, tank) < metres(route[route.length - 1]!, tank) ? [...route].reverse() : route;
}
