/** A JPEG head with real EXIF structure: IFD0 -> GPS IFD (lat, lon as degree/minute/second rationals) and Exif IFD (taken time). */
export function jpegWithGps(lat: number, lon: number, when = '2026:08:16 10:32:46', refs = { lat: 'N', lon: 'W' }): Uint8Array {
  const tiff: number[] = [];
  const w16 = (n: number) => tiff.push(n & 255, n >> 8);
  const w32 = (n: number) => tiff.push(n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255);
  const dms = (v: number): number[] => { const a = Math.abs(v); const d = Math.floor(a); const m = Math.floor((a - d) * 60); const s = Math.round(((a - d) * 60 - m) * 60 * 1000); return [d, 1, m, 1, s, 1000]; };
  // layout: header 8, IFD0 (2 entries) at 8 => 2+24+4 = 30 -> ends 38; GPS IFD at 38 (4 entries) => 2+48+4 = 54 -> 92; Exif IFD at 92 (1 entry) => 18 -> 110;
  // data: lat 110 (24), lon 134 (24), time 158 (20)
  tiff.push(0x49, 0x49, 42, 0); w32(8);
  w16(2); w16(0x8769); w16(4); w32(1); w32(92); w16(0x8825); w16(4); w32(1); w32(38); w32(0);
  w16(4);
  w16(1); w16(2); w32(2); tiff.push(refs.lat.charCodeAt(0), 0, 0, 0);
  w16(2); w16(5); w32(3); w32(110);
  w16(3); w16(2); w32(2); tiff.push(refs.lon.charCodeAt(0), 0, 0, 0);
  w16(4); w16(5); w32(3); w32(134); w32(0);
  w16(1); w16(0x9003); w16(2); w32(20); w32(158); w32(0);
  for (const n of [...dms(lat), ...dms(lon)]) w32(n);
  for (const ch of when) tiff.push(ch.charCodeAt(0)); tiff.push(0);
  const body = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const len = body.length + 2;
  return Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, len >> 8, len & 255, ...body, 0xff, 0xda, 0, 2]);
}

