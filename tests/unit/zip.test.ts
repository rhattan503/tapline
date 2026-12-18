import { describe, it, expect } from 'vitest';
import { deflateRawSync } from 'node:zlib';
import { readZipPhotos } from '../../src/domain/zip';

interface Item { name: string; data: Uint8Array; method?: 0 | 8; flags?: number; lieSize?: number }
function crc32(b: Uint8Array): number {
  let c, crc = ~0;
  for (const x of b) { c = (crc ^ x) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; crc = (crc >>> 8) ^ c; }
  return ~crc >>> 0;
}
function makeZip(items: Item[]): Blob {
  const parts: Uint8Array[] = [], central: Uint8Array[] = [];
  let offset = 0;
  for (const it of items) {
    const name = new TextEncoder().encode(it.name);
    const body = it.method === 0 ? it.data : new Uint8Array(deflateRawSync(it.data));
    const lh = new Uint8Array(30 + name.length), lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(8, it.method ?? 8, true); lv.setUint32(14, crc32(it.data), true);
    lv.setUint32(18, body.length, true); lv.setUint32(22, it.data.length, true); lv.setUint16(26, name.length, true); lh.set(name, 30);
    const ch = new Uint8Array(46 + name.length), cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(8, it.flags ?? 0, true); cv.setUint16(10, it.method ?? 8, true);
    cv.setUint32(16, crc32(it.data), true); cv.setUint32(20, body.length, true); cv.setUint32(24, it.lieSize ?? it.data.length, true);
    cv.setUint16(28, name.length, true); cv.setUint32(42, offset, true); ch.set(name, 46);
    parts.push(lh, body); central.push(ch); offset += lh.length + body.length;
  }
  const dirSize = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, items.length, true); ev.setUint16(10, items.length, true);
  ev.setUint32(12, dirSize, true); ev.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end] as BlobPart[]);
}
const jpeg = (n: number): Uint8Array => { const b = new Uint8Array(n).fill(7); b[0] = 0xff; b[1] = 0xd8; return b; };

describe('reading photos out of a zip', () => {
  it('finds stored and deflated JPEGs, hands back their first bytes, and loads the rest on demand', async () => {
    const r = await readZipPhotos(makeZip([
      { name: 'a.jpg', data: jpeg(3000), method: 8 }, { name: 'dir/b.JPEG', data: jpeg(500), method: 0 },
      { name: '__MACOSX/._a.jpg', data: jpeg(100), method: 0 }, { name: 'notes.txt', data: new Uint8Array(10), method: 0 },
    ]));
    if ('error' in r) throw new Error(r.error);
    expect(r.photos.map((p) => p.name)).toEqual(['a.jpg', 'dir/b.JPEG']);
    expect(r.skipped).toBe(2);
    expect(r).toMatchObject({ notPhotos: 2, tooLarge: 0, unreadable: 0 });
    expect([...r.photos[0]!.head.slice(0, 2)]).toEqual([0xff, 0xd8]);
    expect(r.photos[0]!.head.length).toBe(3000);
    const whole = await r.photos[0]!.load();
    expect(whole.size).toBe(3000);
    expect((await r.photos[1]!.load()).size).toBe(500);
  });
  it('refuses what is not a zip, a locked zip, and one with no photos', async () => {
    expect(await readZipPhotos(new Blob([new Uint8Array(100)]))).toHaveProperty('error');
    expect(await readZipPhotos(makeZip([{ name: 'a.jpg', data: jpeg(50), method: 0, flags: 1 }]))).toMatchObject({ error: expect.stringContaining('password') });
    expect(await readZipPhotos(makeZip([{ name: 'a.txt', data: jpeg(50), method: 0 }]))).toMatchObject({ error: expect.stringContaining('No JPEG') });
  });
  it('cuts off a file that claims to be small and is not', async () => {
    const big = new Uint8Array(41 * 1024 * 1024); big[0] = 0xff; big[1] = 0xd8;
    const r = await readZipPhotos(makeZip([{ name: 'bomb.jpg', data: big, method: 8, lieSize: 1000 }]));
    if ('error' in r) throw new Error(r.error);
    await expect(r.photos[0]!.load()).rejects.toThrow();
  }, 30000);
  it('skips an entry whose header is cut off and keeps the others', async () => {
    const zip = makeZip([{ name: 'a.jpg', data: jpeg(300), method: 0 }, { name: 'b.jpg', data: jpeg(300), method: 0 }]);
    const buf = new Uint8Array(await zip.arrayBuffer());
    const dv = new DataView(buf.buffer);
    let p = buf.length - 22; p = dv.getUint32(p + 16, true); // first central entry
    p += 46 + 5; // second central entry (the first has the 5-byte name a.jpg)
    dv.setUint32(p + 42, buf.length - 10, true); // its local header now starts 10 bytes before the end
    const r = await readZipPhotos(new Blob([buf as BlobPart]));
    if ('error' in r) throw new Error(r.error);
    expect(r.photos.map((x) => x.name)).toEqual(['a.jpg']);
    expect(r.skipped).toBe(1);
    expect(r).toMatchObject({ notPhotos: 0, tooLarge: 0, unreadable: 1 });
  });
  it('counts a photo over the size limit apart from files that are not photos', async () => {
    const r = await readZipPhotos(makeZip([
      { name: 'ok.jpg', data: jpeg(200), method: 0 }, { name: 'huge.jpg', data: jpeg(200), method: 0, lieSize: 41 * 1024 * 1024 },
      { name: 'readme.txt', data: new Uint8Array(5), method: 0 }, { name: 'folder/', data: new Uint8Array(0), method: 0 },
    ]));
    if ('error' in r) throw new Error(r.error);
    expect(r.photos.map((x) => x.name)).toEqual(['ok.jpg']);
    expect(r).toMatchObject({ skipped: 2, notPhotos: 1, tooLarge: 1, unreadable: 0 });
  });
});
