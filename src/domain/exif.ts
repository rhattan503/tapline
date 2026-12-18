// EXIF reading. Guarantee: pure; reads only the GPS position and the time a JPEG says it was taken, from its first bytes;
// anything odd, short or missing gives undefined, never a throw. Copyright (c) Brass & Ember.
export interface PhotoFix { lat: number; lon: number; takenAt?: string }

export const EXIF_READ_BYTES = 256 * 1024; // EXIF sits at the very start of a JPEG

export function readPhotoFix(bytes: Uint8Array): PhotoFix | undefined {
  try {
    return parse(bytes);
  } catch {
    return undefined;
  }
}

function parse(b: Uint8Array): PhotoFix | undefined {
  if (b.length < 12 || b[0] !== 0xff || b[1] !== 0xd8) return undefined;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 2;
  while (p + 4 <= b.length && b[p] === 0xff) {
    const marker = b[p + 1]!;
    if (marker === 0xda || marker === 0xd9) return undefined; // picture data starts: no EXIF
    const len = v.getUint16(p + 2);
    if (marker === 0xe1 && p + 10 <= b.length && b[p + 4] === 0x45 && b[p + 5] === 0x78 && b[p + 6] === 0x69 && b[p + 7] === 0x66) {
      return fromTiff(v, p + 10, Math.min(b.length, p + 2 + len));
    }
    p += 2 + len;
  }
  return undefined;
}

function fromTiff(v: DataView, t: number, end: number): PhotoFix | undefined {
  const le = v.getUint16(t) === 0x4949;
  if (!le && v.getUint16(t) !== 0x4d4d) return undefined;
  const u16 = (o: number) => v.getUint16(o, le);
  const u32 = (o: number) => v.getUint32(o, le);
  const ifd = (off: number): Map<number, { type: number; count: number; at: number }> => {
    const m = new Map<number, { type: number; count: number; at: number }>();
    const o = t + off;
    if (o < t || o + 2 > end) return m;
    const n = u16(o);
    for (let i = 0; i < n && o + 2 + i * 12 + 12 <= end; i++) {
      const e = o + 2 + i * 12;
      m.set(u16(e), { type: u16(e + 2), count: u32(e + 4), at: e + 8 });
    }
    return m;
  };
  const dataAt = (e: { type: number; count: number; at: number }): number => (e.count * (e.type === 5 ? 8 : e.type === 3 ? 2 : 1) <= 4 ? e.at : t + u32(e.at));
  const ascii = (e: { count: number; at: number; type: number }): string => {
    const o = dataAt(e);
    let s = '';
    for (let i = 0; i < e.count && o + i < end; i++) { const c = v.getUint8(o + i); if (c === 0) break; s += String.fromCharCode(c); }
    return s;
  };
  const rationals = (e: { count: number; at: number; type: number }): number[] => {
    const o = dataAt(e);
    const out: number[] = [];
    for (let i = 0; i < e.count && o + i * 8 + 8 <= end; i++) {
      const d = u32(o + i * 8 + 4);
      out.push(d === 0 ? NaN : u32(o + i * 8) / d);
    }
    return out;
  };

  const root = ifd(u32(t + 4));
  const gpsPtr = root.get(0x8825);
  if (!gpsPtr) return undefined;
  const gps = ifd(u32(gpsPtr.at));
  const latRef = gps.get(1), lat = gps.get(2), lonRef = gps.get(3), lon = gps.get(4);
  if (!latRef || !lat || !lonRef || !lon) return undefined;
  const deg = (r: number[]): number => (r.length === 3 ? r[0]! + r[1]! / 60 + r[2]! / 3600 : NaN);
  let la = deg(rationals(lat)), lo = deg(rationals(lon));
  if (ascii(latRef).startsWith('S')) la = -la;
  if (ascii(lonRef).startsWith('W')) lo = -lo;
  if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180 || (la === 0 && lo === 0)) return undefined;
  const fix: PhotoFix = { lat: la, lon: lo };
  const exifPtr = root.get(0x8769);
  if (exifPtr) {
    const when = ifd(u32(exifPtr.at)).get(0x9003);
    const m = when ? /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(ascii(when)) : null;
    if (m) fix.takenAt = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`; // the phone's own clock, no zone
  }
  return fix;
}
