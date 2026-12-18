// A small PDF writer for text documents. Guarantee: pure; Helvetica only (no fonts to load), Letter pages, every page carries
// the running head and foot. Copyright (c) Brass & Ember.
/** An 'img' block's text is `<name>|<caption>`; its pictures come in `images` as `<name>-phone` and `<name>-desk`. */
export interface PdfBlock { kind: 'h' | 'p' | 'img'; text: string }
export interface PdfImage { data: string; w: number; h: number } // a JPEG file as one-byte characters
export interface PdfMeta { title: string; credit: string; version: string; date: string; brand: string }

const W = 612, H = 792, M = 54;
/** Helvetica widths, per 1000 units, for the characters the guide uses; anything else counts as an average letter. */
const NARROW = 'iljtfI.,:;\'|! ()[]-/';
const WIDE = 'mwMW@%';
const width = (s: string, size: number, bold: boolean): number => {
  let u = 0;
  for (const c of s) u += NARROW.includes(c) ? 280 : WIDE.includes(c) ? 840 : /[A-Z0-9]/.test(c) ? 640 : 530;
  return (u * (bold ? 1.06 : 1) * size) / 1000;
};
/** WinAnsi-safe text: the few typographic marks become plain ones, the rest outside Latin-1 becomes ?. */
const clean = (s: string): string => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u00b7/g, '-').replace(/[^\x20-\x7e\u00a0-\u00ff]/g, '?');
const esc = (s: string): string => clean(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

function wrap(text: string, size: number, bold: boolean, max: number): string[] {
  const lines: string[] = []; let cur = '';
  for (const word of clean(text).split(' ')) {
    const t = cur ? `${cur} ${word}` : word;
    if (cur && width(t, size, bold) > max) { lines.push(cur); cur = word; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Returns the file as a string of one-byte characters (every byte below 256). */
export function buildPdf(blocks: PdfBlock[], meta: PdfMeta, images: Record<string, PdfImage> = {}): string {
  const used: string[] = [];
  const pages: string[][] = [[]];
  let y = H - M - 30;
  const put = (line: string, x: number, size: number, bold: boolean): void => {
    pages[pages.length - 1]!.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${y} Td (${esc(line)}) Tj ET`);
  };
  const room = (need: number): void => { if (y - need < M + 30) { pages.push([]); y = H - M - 30; } };
  for (const [bi, b] of blocks.entries()) {
    if (b.kind === 'img') {
      const [name = '', caption = ''] = b.text.split('|');
      const ph = images[`${name}-phone`], dk = images[`${name}-desk`];
      if (!ph || !dk) continue; // a picture that could not be fetched leaves the text alone
      const pw = 120, dw = 300, ph_h = pw * ph.h / ph.w, dh = dw * dk.h / dk.w, rowH = Math.max(ph_h, dh);
      room(rowH + 22);
      const place = (key: string, x: number, w: number, h: number): void => {
        if (!used.includes(key)) used.push(key);
        pages[pages.length - 1]!.push(`q ${w.toFixed(1)} 0 0 ${h.toFixed(1)} ${x} ${(y - h).toFixed(1)} cm /Im${used.indexOf(key)} Do Q`);
      };
      place(`${name}-phone`, M, pw, ph_h); place(`${name}-desk`, M + pw + 14, dw, dh);
      y -= rowH + 4;
      put(`${caption}. Sample trees and numbers.`, M, 8.5, false); y -= 8;
      continue;
    }
    if (b.kind === 'h') {
      room(blocks[bi + 1]?.kind === 'img' ? 300 : 60); y -= 20; put(b.text, M, 15, true); y -= 6;
      continue;
    }
    const bullet = b.text.startsWith('- ');
    const lines = wrap(bullet ? b.text.slice(2) : b.text, 10.5, false, W - 2 * M - (bullet ? 14 : 0));
    for (let i = 0; i < lines.length; i++) {
      room(15); y -= 14;
      if (bullet && i === 0) pages[pages.length - 1]!.push(`BT /F1 10.5 Tf ${M + 2} ${y} Td (-) Tj ET`);
      put(lines[i]!, M + (bullet ? 14 : 0), 10.5, false);
    }
    y -= 3;
  }
  const total = pages.length;
  const chrome = (n: number): string => {
    const t = (txt: string, x: number, yy: number, align: 'l' | 'c' | 'r', size = 9): string => {
      const w = width(clean(txt), size, false);
      const px = align === 'l' ? x : align === 'r' ? x - w : x - w / 2;
      return `BT /F1 ${size} Tf ${px.toFixed(1)} ${yy} Td (${esc(txt)}) Tj ET`;
    };
    return [
      `BT /F2 11 Tf ${M} ${H - M} Td (${esc(meta.title)}) Tj ET`,
      t(meta.credit, W - M, H - M, 'r'),
      `${M} ${H - M - 8} m ${W - M} ${H - M - 8} l 0.6 w S`,
      `${M} ${M + 12} m ${W - M} ${M + 12} l 0.6 w S`,
      t(meta.brand, M, M, 'l'),
      t(`Page ${n} of ${total}`, W / 2, M, 'c'),
      t(`v${meta.version} - ${meta.date}`, W - M, M, 'r'),
    ].join('\n');
  };
  const objs: string[] = [];
  const add = (s: string): number => objs.push(s);
  add('<< /Type /Catalog /Pages 2 0 R >>');
  const base = 5 + used.length; // objects 5.. are the pictures, then each page and its content
  const kids = pages.map((_, i) => `${base + i * 2} 0 R`).join(' ');
  add(`<< /Type /Pages /Kids [${kids}] /Count ${total} >>`);
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const xo = used.map((_, k) => `/Im${k} ${5 + k} 0 R`).join(' ');
  for (const key of used) {
    const im = images[key]!;
    add(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.data.length} >>\nstream\n${im.data}\nendstream`);
  }
  pages.forEach((p, i) => {
    const content = `${chrome(i + 1)}\n${p.join('\n')}`;
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${xo} >> >> /Contents ${base + 1 + i * 2} 0 R >>`);
    add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  });
  let out = '%PDF-1.4\n'; const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info << /Title (${esc(meta.title)}) >> >>\nstartxref\n${xref}\n%%EOF\n`;
  return out;
}

/** The one-byte string as real bytes, for a download. */
export const pdfBytes = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);
