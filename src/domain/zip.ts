// Reading JPEGs out of a zip without a library. Guarantee: only the browser's own decompression; the file is read in
// slices (never whole); every size is checked before it is trusted, and anything odd gives a plain reason, never a throw.
// Zip64 and encrypted zips are refused. Copyright (c) Brass & Ember.
import { EXIF_READ_BYTES } from './exif';

export const MAX_ZIP_ENTRIES = 400;
export const MAX_ENTRY_BYTES = 40 * 1024 * 1024;

export interface ZipPhoto {
  name: string;
  /** The first bytes of the picture, enough to read where it was taken. */
  head: Uint8Array;
  /** The whole picture, read only when it is wanted. */
  load: () => Promise<Blob>;
}
/** `skipped` is the total left out; the three counts say why: not a JPEG photo (or an odd compression), over the size limit, or damaged. */
export type ZipRead = { photos: ZipPhoto[]; skipped: number; notPhotos: number; tooLarge: number; unreadable: number } | { error: string };

interface Entry { name: string; method: number; csize: number; usize: number; offset: number }

const isPhoto = (n: string): boolean => /\.jpe?g$/i.test(n) && !n.startsWith('__MACOSX/') && !/(^|\/)\._/.test(n);

async function bytes(file: Blob, start: number, end: number): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(start, end).arrayBuffer());
}

function entries(dir: Uint8Array): Entry[] | string {
  const v = new DataView(dir.buffer, dir.byteOffset, dir.byteLength);
  const out: Entry[] = [];
  let p = 0;
  while (p + 46 <= dir.length && v.getUint32(p, true) === 0x02014b50) {
    const flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true);
    const csize = v.getUint32(p + 20, true), usize = v.getUint32(p + 24, true);
    const nameLen = v.getUint16(p + 28, true), extra = v.getUint16(p + 30, true), comment = v.getUint16(p + 32, true);
    const offset = v.getUint32(p + 42, true);
    if (p + 46 + nameLen > dir.length) return 'That zip file is damaged.';
    const name = new TextDecoder().decode(dir.subarray(p + 46, p + 46 + nameLen));
    if (csize === 0xffffffff || usize === 0xffffffff || offset === 0xffffffff) return 'That zip is too big for this page (zip64). Unzip it and pick the photos instead.';
    if (flags & 1) return 'That zip is locked with a password. Unzip it and pick the photos instead.';
    out.push({ name, method, csize, usize, offset });
    p += 46 + nameLen + extra + comment;
  }
  return out;
}

/** Deflate, capped: a file that claims to be small and is not is cut off. */
async function inflate(raw: Blob, limit: number, keep: number): Promise<Uint8Array> {
  const stream = raw.stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  const whole = keep >= limit; // a whole picture must end inside the limit; a head is cut at its length
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
    if (total > limit) { await reader.cancel(); throw new Error('too big'); }
    if (!whole && total >= keep) break;
  }
  await reader.cancel().catch(() => undefined);
  const all = new Uint8Array(Math.min(total, keep));
  let at = 0;
  for (const c of chunks) { const room = all.length - at; if (room <= 0) break; all.set(c.subarray(0, room), at); at += Math.min(c.length, room); }
  return all;
}

export async function readZipPhotos(file: Blob): Promise<ZipRead> {
  try {
    if (file.size < 22) return { error: 'That zip file is empty or damaged.' };
    const tail = await bytes(file, Math.max(0, file.size - 65_557), file.size);
    const tv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
    let e = tail.length - 22;
    while (e >= 0 && tv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) return { error: 'That does not look like a zip file.' };
    const count = tv.getUint16(e + 10, true), dirSize = tv.getUint32(e + 12, true), dirAt = tv.getUint32(e + 16, true);
    if (count === 0xffff || dirAt === 0xffffffff) return { error: 'That zip is too big for this page (zip64). Unzip it and pick the photos instead.' };
    if (dirSize > 8 * 1024 * 1024 || dirAt + dirSize > file.size) return { error: 'That zip file is damaged.' };
    const list = entries(await bytes(file, dirAt, dirAt + dirSize));
    if (typeof list === 'string') return { error: list };
    const files = list.filter((x) => !x.name.endsWith('/'));
    const wanted = files.filter((x) => isPhoto(x.name) && x.usize <= MAX_ENTRY_BYTES && (x.method === 0 || x.method === 8));
    const tooLarge = files.filter((x) => isPhoto(x.name) && x.usize > MAX_ENTRY_BYTES).length;
    const notPhotos = files.length - wanted.length - tooLarge;
    if (!wanted.length) return { error: 'No JPEG photos were found in that zip.' };
    if (wanted.length > MAX_ZIP_ENTRIES) return { error: `That zip holds ${wanted.length} photos. Split it into zips of ${MAX_ZIP_ENTRIES} or fewer.` };
    if (typeof DecompressionStream === 'undefined' && wanted.some((x) => x.method === 8)) return { error: "This browser can't open zips. Unzip it and pick the photos instead." };
    const photos: ZipPhoto[] = [];
    for (const x of wanted) {
      const body = async (): Promise<Blob | undefined> => {
        const lh = await bytes(file, x.offset, x.offset + 30);
        if (lh.length < 30) return undefined;
        const lv = new DataView(lh.buffer, lh.byteOffset, lh.byteLength);
        if (lv.getUint32(0, true) !== 0x04034b50) return undefined;
        const start = x.offset + 30 + lv.getUint16(26, true) + lv.getUint16(28, true);
        if (start + x.csize > file.size) return undefined;
        return file.slice(start, start + x.csize);
      };
      let raw: Blob | undefined;
      try { raw = await body(); } catch { continue; } // one damaged entry does not lose the rest
      if (!raw) continue;
      let head: Uint8Array;
      try { head = x.method === 0 ? await bytes(raw, 0, EXIF_READ_BYTES) : await inflate(raw, MAX_ENTRY_BYTES, EXIF_READ_BYTES); } catch { continue; }
      photos.push({
        name: x.name, head,
        load: async () => new Blob([(x.method === 0 ? new Uint8Array(await raw.arrayBuffer()) : await inflate(raw, MAX_ENTRY_BYTES, MAX_ENTRY_BYTES)) as BlobPart], { type: 'image/jpeg' }),
      });
    }
    const unreadable = wanted.length - photos.length;
    return { photos, skipped: notPhotos + tooLarge + unreadable, notPhotos, tooLarge, unreadable };
  } catch {
    return { error: 'That zip could not be read. Unzip it and pick the photos instead.' };
  }
}
