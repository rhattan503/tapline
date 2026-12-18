import { describe, expect, it } from 'vitest';
import { buildPdf, pdfBytes } from '../../src/domain/pdf';
import { guideBlocks } from '../../src/ui/guide';

const meta = { title: 'Tapline User Guide', credit: 'Designed & Developed by Robert Hattan', version: '1.40', date: 'December 17, 2026', brand: 'Tapline' };

describe('guide PDF', () => {
  const blocks = guideBlocks();
  const pdf = buildPdf(blocks, meta);
  it('is a PDF with a head and foot on every page, X of Y included', () => {
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    const pages = pdf.match(/\/Type \/Page /g)?.length ?? 0;
    expect(pages).toBeGreaterThan(1);
    expect(pdf.match(/\(Tapline User Guide\) Tj/g)?.length).toBe(pages);
    expect(pdf.match(/\(Designed & Developed by Robert Hattan\) Tj/g)?.length).toBe(pages);
    expect(pdf.match(/\(v1\.40 - December 17, 2026\) Tj/g)?.length).toBe(pages);
    for (let n = 1; n <= pages; n++) expect(pdf).toContain(`(Page ${n} of ${pages}) Tj`);
  });
  it('has the xref pointing at real objects and only one-byte characters', () => {
    const start = Number(/startxref\n(\d+)/.exec(pdf)![1]);
    expect(pdf.slice(start, start + 4)).toBe('xref');
    expect(pdfBytes(pdf).length).toBe(pdf.length);
  });
  it('carries the newest features and none of the page markup', () => {
    const text = blocks.map((b) => b.text).join(' ');
    for (const w of ['Tidy', 'Properties', 'bottling', 'Compass', 'Calculators', 'Speak the note']) expect(text).toContain(w);
    expect(text).not.toMatch(/<|&amp;|data-/);
  });
});

describe('guide pictures', () => {
  const jpg = '\xff\xd8\xff\xe0' + 'x'.repeat(50) + '\xff\xd9';
  it('puts each screen in the file as a picture, and leaves them out when they cannot be fetched', () => {
    const blocks = [{ kind: 'h' as const, text: 'Today' }, { kind: 'img' as const, text: 'home|Today' }];
    const img = { data: jpg, w: 390, h: 760 };
    const withPics = buildPdf(blocks, meta, { 'home-phone': img, 'home-desk': { data: jpg, w: 1280, h: 800 } });
    expect(withPics.match(/\/Subtype \/Image/g)?.length).toBe(2);
    expect(withPics).toContain('/Filter /DCTDecode');
    const start = Number(/startxref\n(\d+)/.exec(withPics)![1]);
    expect(withPics.slice(start, start + 4)).toBe('xref');
    expect(buildPdf(blocks, meta, {})).not.toContain('/Subtype /Image');
  });
  it('lists every picture the guide shows, and the files exist', async () => {
    const { existsSync } = await import('node:fs');
    for (const b of guideBlocks().filter((x) => x.kind === 'img')) {
      const n = b.text.split('|')[0];
      expect(existsSync(`public/guide/${n}-phone.jpg`) && existsSync(`public/guide/${n}-desk.jpg`)).toBe(true);
    }
  });
  it('has a contents list in the file', () => {
    const t = guideBlocks().slice(0, 4).map((b) => b.text);
    expect(t[0]).toBe('Contents'); expect(t[1]).toMatch(/^1\. /);
  });
});
