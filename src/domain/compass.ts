// Compass maths. Guarantee: pure. A phone's compass reads magnetic north; maps, GPS and the bearing to a point are true
// north, so the heading is corrected with the magnetic declination where you are (NOAA World Magnetic Model 2025, public
// domain, degree 12, valid to late 2029). Copyright (c) Brass & Ember.
type LL = { lat: number; lon: number };
const rad = (d: number): number => (d * Math.PI) / 180;

export const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const normDeg = (h: number): number => ((h % 360) + 360) % 360;
export const dirWord = (h: number): string => DIRS[Math.round(normDeg(h) / 22.5) % 16]!;
export const wholeDeg = (h: number): number => Math.round(normDeg(h)) % 360;

/** True bearing from one point to another, degrees clockwise from north. */
export function bearingDeg(from: LL, to: LL): number {
  const y = Math.sin(rad(to.lon - from.lon)) * Math.cos(rad(to.lat));
  const x = Math.cos(rad(from.lat)) * Math.sin(rad(to.lat)) - Math.sin(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.cos(rad(to.lon - from.lon));
  return normDeg((Math.atan2(y, x) * 180) / Math.PI);
}

/** How far to turn to face a bearing: negative is left, positive is right, within 180. */
export const turnTo = (heading: number, bearing: number): number => ((bearing - heading + 540) % 360) - 180;

/** The turn in words: "Straight ahead", "Turn right 40°", "Turn around". */
export function turnWords(turn: number): string {
  const a = Math.abs(Math.round(turn));
  if (a <= 10) return 'Straight ahead';
  if (a >= 160) return 'Turn around';
  return `Turn ${turn > 0 ? 'right' : 'left'} ${a}°`;
}

/** Heading from the phone's alpha, beta and gamma (absolute orientation, east-north-up): flat, where the top points; held up, where the back points. */
export function headingFromAbsolute(alpha: number, beta: number, gamma: number): number {
  const d = Math.PI / 180, x = beta * d, y = gamma * d, z = alpha * d;
  const cX = Math.cos(x), cY = Math.cos(y), cZ = Math.cos(z), sX = Math.sin(x), sY = Math.sin(y), sZ = Math.sin(z);
  const vx = -cZ * sY - sZ * sX * cY, vy = -sZ * sY + cZ * sX * cY;
  const h = cX > 0.35 || Math.hypot(vx, vy) < 0.35 ? Math.atan2(-cX * sZ, cZ * cX) : Math.atan2(vx, vy);
  return normDeg((h * 180) / Math.PI);
}

const WMM25: number[][] = [[-29351.8,-1410.8,-2556.6,2951.1,1649.3,1361,-2404.1,1243.8,453.6,895,799.5,55.7,-281.1,12.1,-233.2,368.9,187.2,-138.7,-142,20.9,64.4,63.8,76.9,-115.7,-40.9,14.9,-60.7,79.5,-77,-8.8,59.3,15.8,2.5,-11.1,14.2,23.2,10.8,-17.5,2,-21.7,16.9,15,-16.8,0.9,4.6,7.8,3,-0.2,-2.5,-13.1,2.4,8.6,-8.7,-12.9,-1.3,-6.4,0.2,2,-1,-0.6,-0.9,1.5,0.9,-2.7,-3.9,2.9,-1.5,-2.5,2.4,-0.6,-0.1,-0.6,-0.1,1.1,-1,-0.2,2.6,-2,-0.2,0.3,1.2,-1.3,0.6,0.6,0.5,-0.1,-0.4,-0.2,-1.3,-0.7],[0,4545.4,0,-3133.6,-815.1,0,-56.6,237.5,-549.5,0,278.6,-133.9,212,-375.6,0,45.4,220.2,-122.9,43,106.1,0,-18.4,16.8,48.8,-59.8,10.9,72.7,0,-48.9,-14.4,-1,23.4,-7.4,-25.1,-2.3,0,7.1,-12.6,11.4,-9.7,12.7,0.7,-5.2,3.9,0,-24.8,12.2,8.3,-3.3,-5.2,7.2,-0.6,0.8,10,0,3.3,0,2.4,5.3,-9.1,0.4,-4.2,-3.8,0.9,-9.1,0,0,2.9,-0.6,0.2,0.5,-0.3,-1.2,-1.7,-2.9,-1.8,-2.3,0,-1.3,0.7,1,-1.4,0,0.6,-0.1,0.8,0.1,-1,0.1,0.2],[12,9.7,-11.6,-5.2,-8,-1.3,-4.2,0.4,-15.6,-1.6,-2.4,-6,5.6,-7,0.6,1.4,0,0.6,2.2,0.9,-0.2,-0.4,0.9,1.2,-0.9,0.3,0.9,0,-0.1,-0.1,0.5,-0.1,-0.8,-0.8,0.8,-0.1,0.2,0,0.5,-0.1,0.3,0.2,0,0.2,0,-0.1,0.1,0.3,-0.3,0,0.3,-0.1,0.1,-0.1,0.1,0,0.1,0.1,0,-0.3,0,-0.1,-0.1,0,0,0,0,0,0,0,-0.1,0,0,-0.1,-0.1,-0.1,-0.1,0,0,0,0,0,0,0.1,0,0,0,-0.1,0,-0.1],[0,-21.5,0,-27.7,-12.1,0,4,-0.3,-4.1,0,-1.1,4.1,1.6,-4.4,0,-0.5,2.2,0.4,1.7,1.9,0,0.3,-1.6,-0.4,0.9,0.7,0.9,0,0.6,0.5,-0.8,0,-1,0.6,-0.2,0,-0.2,0.5,-0.4,0.4,-0.5,-0.6,0.3,0.2,0,-0.3,0.3,-0.3,0.3,0.2,-0.1,-0.2,0.4,0.1,0,0,0,-0.2,0.1,-0.1,0.1,0,-0.1,0.2,0,0,0,0.1,0,0.1,0,0,0.1,0,0,0,0,0,0,0,-0.1,0.1,0,0,0,0,0,0,0,-0.1]];

/** Magnetic declination in degrees (east positive) at a place, or null for a bad position. */
export function declination(lat: number, lon: number, altKm = 0, when = Date.now()): number | null {
  if (!(Math.abs(lat) <= 90) || !Number.isFinite(lon)) return null;
  const dg = Math.PI / 180, A = 6378.137, F = 1 / 298.257223563, E2 = F * (2 - F), RE = 6371.2, N = 12;
  const dt = (when - Date.UTC(2025, 0, 1)) / 31556952e3;
  const phi = lat * dg, lam = lon * dg, sp = Math.sin(phi), cp = Math.cos(phi), Rc = A / Math.sqrt(1 - E2 * sp * sp);
  const p = (Rc + altKm) * cp, z = (Rc * (1 - E2) + altKm) * sp, r = Math.hypot(p, z), ps = Math.asin(z / r);
  const s = Math.sin(ps), c = Math.cos(ps);
  const P: number[][] = [[1]], dP: number[][] = [[0]];
  for (let n = 1; n <= N; n++) {
    P[n] = []; dP[n] = [];
    for (let m = 0; m <= n; m++) {
      if (n === m) {
        const k = n === 1 ? 1 : Math.sqrt((2 * n - 1) / (2 * n));
        P[n]![n] = k * c * P[n - 1]![n - 1]!; dP[n]![n] = k * (c * dP[n - 1]![n - 1]! - s * P[n - 1]![n - 1]!);
      } else {
        const a1 = (2 * n - 1) / Math.sqrt(n * n - m * m), a2 = n - 1 >= m ? Math.sqrt(((n - 1) * (n - 1) - m * m) / (n * n - m * m)) : 0;
        const p2 = n - 2 >= m ? P[n - 2]![m]! : 0, d2 = n - 2 >= m ? dP[n - 2]![m]! : 0;
        P[n]![m] = a1 * s * P[n - 1]![m]! - a2 * p2; dP[n]![m] = a1 * (s * dP[n - 1]![m]! + c * P[n - 1]![m]!) - a2 * d2;
      }
    }
  }
  let X = 0, Y = 0, Z = 0;
  for (let n = 1; n <= N; n++) {
    const ar = Math.pow(RE / r, n + 2);
    for (let m = 0; m <= n; m++) {
      const i = (n * (n + 1)) / 2 + m - 1;
      const g = WMM25[0]![i]! + dt * WMM25[2]![i]!, h = WMM25[1]![i]! + dt * WMM25[3]![i]!, cm = Math.cos(m * lam), sm = Math.sin(m * lam);
      X -= ar * (g * cm + h * sm) * dP[n]![m]!; Y += ar * m * (g * sm - h * cm) * P[n]![m]!; Z -= ar * (n + 1) * (g * cm + h * sm) * P[n]![m]!;
    }
  }
  const t = ps - phi;
  return Math.atan2(Y / Math.cos(ps), X * Math.cos(t) - Z * Math.sin(t)) / dg;
}
