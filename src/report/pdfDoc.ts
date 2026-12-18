// A page composer for report PDFs. Guarantee: pure; Helvetica and Times only (nothing to load); Letter pages; every page carries
// the same letterhead and footer, the footer saying "Page n of N"; text is measured with the real Helvetica widths, so columns
// line up and nothing runs off a page; charts are drawn as vector shapes. Copyright (c) Brass & Ember.
export const W = 612, H = 792, M = 40, TOP = 96, BOTTOM = 742;
export const C = {
  ink: '#2A211E', ink2: '#6B5A50', ember: '#B5471C', brass: '#C9A24D', rule: '#D6C7A5', tile: '#FBF6EA', head: '#EFE3CC', stripe: '#FAF6EC', total: '#F1E8D2', white: '#FFFFFF', blue: '#3F6C8F',
};
// Helvetica and Helvetica-Bold widths for ASCII 32..126, per 1000 units.
const HV = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const HB = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];

/** WinAnsi-safe text: a few typographic marks become plain ones, the rest outside Latin-1 becomes ?. */
export const clean = (s: string): string => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u00b7/g, '\u00b7').replace(/\u2264/g, '<=').replace(/\u2265/g, '>=').replace(/\u2026/g, '...').replace(/[^\x20-\x7e\u00a0-\u00ff]/g, '?');
const esc = (s: string): string => clean(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

export type Face = 'F1' | 'F2' | 'F3' | 'F4';
export interface Style { size?: number; face?: Face; color?: string; align?: 'l' | 'c' | 'r' }

export function textWidth(s: string, size: number, face: Face = 'F1'): number {
  let u = 0;
  for (const ch of clean(s)) {
    const code = ch.charCodeAt(0);
    const table = face === 'F2' ? HB : HV;
    u += face === 'F3' ? 540 : code >= 32 && code <= 126 ? table[code - 32]! : 556;
  }
  return (u * size) / 1000;
}

const rgb = (hex: string): string => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255).toFixed(3)).join(' ');
};

export function wrapLines(text: string, size: number, face: Face, max: number): string[] {
  const lines: string[] = [];
  for (const para of clean(text).split('\n')) {
    let cur = '';
    for (const word of para.split(' ')) {
      const t = cur ? `${cur} ${word}` : word;
      if (cur && textWidth(t, size, face) > max) { lines.push(cur); cur = word; } else cur = t;
    }
    lines.push(cur);
  }
  return lines;
}

/** Cut text to fit a width, ending in "..." when it was cut. */
export function fit(text: string, size: number, face: Face, max: number): string {
  if (textWidth(text, size, face) <= max) return text;
  let t = clean(text);
  while (t.length > 1 && textWidth(`${t}...`, size, face) > max) t = t.slice(0, -1);
  return `${t.trimEnd()}...`;
}

export interface DocMeta { name: string; subline: string; rightTop: string; rightSub?: string; date: string; title: string }
export interface Column { head: string; w: number; align?: 'l' | 'r' | 'c'; wrap?: boolean }

/** The mark: a maple leaf on a round disc, drawn as paths (the same leaf as the app's sign-in mark). */
function markOps(x: number, y: number, size: number): string {
  const s = size / 100;
  const px = (u: number): string => (x + u * s).toFixed(2), py = (v: number): string => (H - (y + v * s)).toFixed(2);
  // a circle from four curves
  const k = 0.5523 * 48, cx = 50, cy = 50, r = 48;
  const disc = `${px(cx + r)} ${py(cy)} m ${px(cx + r)} ${py(cy + k)} ${px(cx + k)} ${py(cy + r)} ${px(cx)} ${py(cy + r)} c ${px(cx - k)} ${py(cy + r)} ${px(cx - r)} ${py(cy + k)} ${px(cx - r)} ${py(cy)} c ${px(cx - r)} ${py(cy - k)} ${px(cx - k)} ${py(cy - r)} ${px(cx)} ${py(cy - r)} c ${px(cx + k)} ${py(cy - r)} ${px(cx + r)} ${py(cy - k)} ${px(cx + r)} ${py(cy)} c f`;
  const pts: [number, number][] = [[50,14],[57,29],[70,24],[67,40],[84,38],[75,51],[87,59],[67,63],[69,74],[55,69],[55,90],[49,90],[49,69],[35,74],[37,63],[17,59],[29,51],[20,38],[37,40],[34,24],[47,29]];
  const leaf = pts.map(([u, v], i) => `${px(u)} ${py(v)} ${i ? 'l' : 'm'}`).join(' ') + ' h f';
  const dropC = 50, dropR = 5.5, dy = 80;
  const kk = 0.5523 * dropR;
  const drop = `${px(dropC + dropR)} ${py(dy)} m ${px(dropC + dropR)} ${py(dy + kk)} ${px(dropC + kk)} ${py(dy + dropR)} ${px(dropC)} ${py(dy + dropR)} c ${px(dropC - kk)} ${py(dy + dropR)} ${px(dropC - dropR)} ${py(dy + kk)} ${px(dropC - dropR)} ${py(dy)} c ${px(dropC - dropR)} ${py(dy - kk)} ${px(dropC - kk)} ${py(dy - dropR)} ${px(dropC)} ${py(dy - dropR)} c ${px(dropC + kk)} ${py(dy - dropR)} ${px(dropC + dropR)} ${py(dy - kk)} ${px(dropC + dropR)} ${py(dy)} c f`;
  return `q ${rgb(C.brass)} rg ${disc} ${rgb(C.ink)} rg ${leaf} ${rgb(C.ember)} rg ${drop} Q`;
}

export class ReportDoc {
  private pages: string[][] = [[]];
  y = TOP;
  constructor(private meta: DocMeta) {}

  private get ops(): string[] { return this.pages[this.pages.length - 1]!; }
  get pageCount(): number { return this.pages.length; }

  text(s: string, x: number, y: number, st: Style = {}): void {
    const size = st.size ?? 10, face = st.face ?? 'F1';
    const w = textWidth(s, size, face);
    const px = st.align === 'r' ? x - w : st.align === 'c' ? x - w / 2 : x;
    this.ops.push(`BT ${rgb(st.color ?? C.ink)} rg /${face} ${size} Tf ${px.toFixed(2)} ${(H - y).toFixed(2)} Td (${esc(s)}) Tj ET`);
  }
  line(x1: number, y1: number, x2: number, y2: number, color: string, w = 0.6, dash?: number[]): void {
    this.ops.push(`q ${rgb(color)} RG ${w} w ${dash ? `[${dash.join(' ')}] 0 d` : ''} ${x1.toFixed(2)} ${(H - y1).toFixed(2)} m ${x2.toFixed(2)} ${(H - y2).toFixed(2)} l S Q`);
  }
  poly(points: [number, number][], color: string, w = 1.4): void {
    if (points.length < 2) return;
    this.ops.push(`q ${rgb(color)} RG ${w} w 1 j 1 J ${points.map(([x, y], i) => `${x.toFixed(2)} ${(H - y).toFixed(2)} ${i ? 'l' : 'm'}`).join(' ')} S Q`);
  }
  rect(x: number, y: number, w: number, h: number, fill?: string, stroke?: string, sw = 0.6): void {
    const op = fill && stroke ? 'B' : fill ? 'f' : 'S';
    this.ops.push(`q ${fill ? `${rgb(fill)} rg ` : ''}${stroke ? `${rgb(stroke)} RG ${sw} w ` : ''}${x.toFixed(2)} ${(H - y - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re ${op} Q`);
  }
  dot(x: number, y: number, r: number, color: string): void {
    const k = 0.5523 * r;
    const p = (dx: number, dy: number): string => `${(x + dx).toFixed(2)} ${(H - y - dy).toFixed(2)}`;
    this.ops.push(`q ${rgb(color)} rg ${p(r, 0)} m ${p(r, k)} ${p(k, r)} ${p(0, r)} c ${p(-k, r)} ${p(-r, k)} ${p(-r, 0)} c ${p(-r, -k)} ${p(-k, -r)} ${p(0, -r)} c ${p(k, -r)} ${p(r, -k)} ${p(r, 0)} c f Q`);
  }

  newPage(): void { this.pages.push([]); this.y = TOP; }
  need(h: number): boolean { if (this.y + h > BOTTOM) { this.newPage(); return true; } return false; }

  title(t: string, sub: string): void {
    this.text(t, M, this.y + 10, { size: 22, face: 'F3' });
    for (const [i, ln] of wrapLines(sub, 10, 'F1', W - 2 * M).entries()) this.text(ln, M, this.y + 28 + i * 13, { size: 10, color: C.ink2 });
    this.y += 38 + wrapLines(sub, 10, 'F1', W - 2 * M).length * 13;
  }
  section(t: string, opts: { page?: boolean } = {}): void {
    if (opts.page && this.y > TOP) this.newPage();
    else this.need(130);
    this.y += 6;
    this.rect(M, this.y + 1, 3, 13, C.ember);
    this.text(t.toUpperCase(), M + 9, this.y + 12, { size: 12.5, face: 'F3', color: C.ember });
    this.line(M, this.y + 18, W - M, this.y + 18, C.rule, 0.8);
    this.y += 28;
  }
  sub(t: string): void {
    this.need(40);
    this.text(t, M, this.y + 10, { size: 10.5, face: 'F2' });
    this.y += 18;
  }
  para(t: string, o: { size?: number; color?: string; face?: Face; gap?: number; indent?: number; bullet?: boolean } = {}): void {
    const size = o.size ?? 10, face = o.face ?? 'F1', lh = size * 1.45, ind = (o.indent ?? 0) + (o.bullet ? 12 : 0);
    const lines = wrapLines(t, size, face, W - 2 * M - ind);
    for (const [i, ln] of lines.entries()) {
      this.need(lh + 2);
      if (o.bullet && i === 0) this.dot(M + (o.indent ?? 0) + 3, this.y + size * 0.62, 1.6, C.ember);
      this.text(ln, M + ind, this.y + size, { size, face, color: o.color });
      this.y += lh;
    }
    this.y += o.gap ?? 4;
  }
  note(t: string): void { this.para(t, { size: 8.5, color: C.ink2, face: 'F4', gap: 6 }); }
  empty(t: string): void { this.para(t, { color: C.ink2, face: 'F4' }); }

  /** Up to four figures a row: a bar at the left (ember on the first, brass on the rest), the figure over an uppercase label. */
  tiles(items: { label: string; value: string }[]): void {
    const per = Math.min(4, items.length) || 1, g = 8, w = (W - 2 * M - g * (per - 1)) / per, h = 54;
    for (let r = 0; r * per < items.length; r++) {
      this.need(h + g);
      items.slice(r * per, r * per + per).forEach((it, c) => {
        const x = M + c * (w + g), first = r === 0 && c === 0;
        this.rect(x, this.y, w, h, C.tile, C.rule, 0.7);
        this.rect(x, this.y + 8, 2.5, h - 16, first ? C.ember : C.brass);
        this.text(fit(it.value, 19, 'F2', w - 18), x + 12, this.y + 26, { size: 19, face: 'F2' });
        this.text(fit(it.label.toUpperCase(), 7.5, 'F1', w - 18), x + 12, this.y + 42, { size: 7.5, color: C.ink2 });
      });
      this.y += h + g;
    }
    this.y += 6;
  }
  /** Label over value pairs in columns. */
  kv(pairs: [string, string][], cols = 2): void {
    const w = (W - 2 * M) / cols, rowH = 30;
    for (let r = 0; r * cols < pairs.length; r++) {
      this.need(rowH);
      pairs.slice(r * cols, r * cols + cols).forEach(([k, v], c) => {
        const x = M + c * w;
        this.text(k.toUpperCase(), x, this.y + 8, { size: 7.5, color: C.ink2 });
        this.text(fit(v || '-', 10.5, 'F2', w - 12), x, this.y + 22, { size: 10.5, face: 'F2' });
      });
      this.y += rowH;
    }
    this.y += 6;
  }

  /** A table that goes on over pages with its header row repeated. `widths` are fractions that add to 1. */
  table(cols: Column[], rows: string[][], o: { total?: string[]; caption?: string } = {}): void {
    const full = W - 2 * M, size = 8.5, rowH = 16, pad = 5;
    const xs: number[] = []; let acc = M;
    for (const c of cols) { xs.push(acc); acc += c.w * full; }
    const cell = (s: string, i: number, y: number, face: Face): void => {
      const c = cols[i]!, w = c.w * full - pad * 2;
      const x = c.align === 'r' ? xs[i]! + c.w * full - pad : c.align === 'c' ? xs[i]! + (c.w * full) / 2 : xs[i]! + pad;
      if (c.wrap && face === 'F1') { wrapLines(s, size, face, w).forEach((ln, k) => this.text(ln, x, y + 11 + k * 11, { size, face, align: c.align })); return; }
      this.text(fit(s, size, face, w), x, y + 11, { size, face, align: c.align });
    };
    const heightOf = (r: string[]): number => Math.max(rowH, ...r.map((s, i) => (cols[i]!.wrap ? wrapLines(s, size, 'F1', cols[i]!.w * full - pad * 2).length * 11 + 5 : rowH)));
    const head = (cont: boolean): void => {
      if (cont && o.caption) { this.text(`${o.caption} (continued)`, M, this.y + 9, { size: 8.5, face: 'F4', color: C.ink2 }); this.y += 14; }
      this.rect(M, this.y, full, rowH + 2, C.head);
      this.line(M, this.y + rowH + 2, W - M, this.y + rowH + 2, C.rule, 0.8);
      cols.forEach((c, i) => cell(c.head, i, this.y + 1, 'F2'));
      this.y += rowH + 4;
    };
    if (!rows.length) { this.empty('Nothing was recorded for this.'); return; }
    this.need(rowH * 3 + 20);
    head(false);
    rows.forEach((r, n) => {
      const rh = heightOf(r);
      if (this.need(rh + (n === rows.length - 1 && o.total ? rowH : 0))) head(true);
      if (n % 2) this.rect(M, this.y, full, rh, C.stripe);
      r.forEach((s, i) => cell(s, i, this.y, 'F1'));
      this.y += rh;
    });
    if (o.total) {
      this.need(rowH + 4);
      this.rect(M, this.y, full, rowH, C.total);
      this.line(M, this.y, W - M, this.y, C.rule, 0.8);
      o.total.forEach((s, i) => cell(s, i, this.y, 'F2'));
      this.y += rowH;
    }
    this.y += 10;
  }

  /** Horizontal bars with the figure at the right; `max` sets the full length. */
  bars(rows: { label: string; value: number; text: string }[], max?: number): void {
    const top = max ?? Math.max(1, ...rows.map((r) => r.value)), lw = 110, vw = 70, bw = W - 2 * M - lw - vw;
    for (const r of rows) {
      this.need(18);
      this.text(fit(r.label, 9, 'F1', lw - 8), M, this.y + 11, { size: 9 });
      this.rect(M + lw, this.y + 3, bw, 9, C.tile, C.rule, 0.5);
      if (r.value > 0) this.rect(M + lw, this.y + 3, Math.max(2, (bw * r.value) / top), 9, C.ember);
      this.text(r.text, W - M, this.y + 11, { size: 9, face: 'F2', align: 'r' });
      this.y += 18;
    }
    this.y += 8;
  }

  /** A chart with a plot area: columns (bars) and/or lines over the same x positions. Values may be missing (null). */
  chart(o: {
    height: number; labels: string[]; ytitle: string; bars?: (number | null)[]; barColor?: string;
    lines?: { v: (number | null)[]; color: string; name: string; step?: boolean }[]; refLine?: { v: number; label: string };
    yMin?: number; yMax?: number; ticks?: number; fmt?: (n: number) => string;
  }): void {
    const h = o.height, left = 44, right = 10, pw = W - 2 * M - left - right, ph = h - 34;
    this.need(h + 32);
    const x0 = M + left, y0 = this.y + 16;
    const all = [...(o.bars ?? []), ...(o.lines ?? []).flatMap((l) => l.v)].filter((v): v is number => v !== null);
    if (o.refLine) all.push(o.refLine.v);
    const lo = o.yMin ?? Math.min(0, ...all, 0), hi0 = o.yMax ?? Math.max(1, ...all);
    const step = niceStep((hi0 - lo) / (o.ticks ?? 4)), hi = Math.ceil(hi0 / step) * step, base = Math.floor(lo / step) * step;
    const yOf = (v: number): number => y0 + ph - ((v - base) / (hi - base)) * ph;
    const fmt = o.fmt ?? ((n: number) => String(Math.round(n * 10) / 10));
    for (let v = base; v <= hi + 1e-9; v += step) {
      this.line(x0, yOf(v), x0 + pw, yOf(v), v === 0 ? C.ink2 : C.rule, v === 0 ? 0.8 : 0.4);
      this.text(fmt(v), x0 - 5, yOf(v) + 3, { size: 7.5, color: C.ink2, align: 'r' });
    }
    this.text(o.ytitle, M, y0 - 9, { size: 7.5, color: C.ink2 });
    const n = Math.max(1, o.labels.length), slot = pw / n;
    const xAt = (i: number): number => x0 + slot * (i + 0.5);
    (o.bars ?? []).forEach((v, i) => { if (v !== null && v > 0) this.rect(xAt(i) - Math.max(1, slot * 0.34), yOf(v), Math.max(2, slot * 0.68), yOf(0 < base ? base : 0) - yOf(v), o.barColor ?? C.ember); });
    if (o.refLine) { this.line(x0, yOf(o.refLine.v), x0 + pw, yOf(o.refLine.v), C.blue, 0.8, [3, 2]); this.text(o.refLine.label, x0 + pw, yOf(o.refLine.v) - 3, { size: 7.5, color: C.blue, align: 'r' }); }
    for (const l of o.lines ?? []) {
      let seg: [number, number][] = [];
      const flush = (): void => { this.poly(seg, l.color); seg = []; };
      l.v.forEach((v, i) => {
        if (v === null) { flush(); return; }
        if (l.step && seg.length) seg.push([xAt(i), seg[seg.length - 1]![1]]);
        seg.push([xAt(i), yOf(v)]);
      });
      flush();
    }
    const every = Math.max(1, Math.ceil(n / Math.floor(pw / 46)));
    o.labels.forEach((t, i) => { if (i % every === 0) this.text(t, xAt(i), y0 + ph + 12, { size: 7.5, color: C.ink2, align: 'c' }); });
    let lx = x0;
    for (const l of o.lines ?? []) { this.rect(lx, y0 + ph + 21, 10, 3, l.color); this.text(l.name, lx + 14, y0 + ph + 25, { size: 7.5, color: C.ink2 }); lx += 20 + textWidth(l.name, 7.5); }
    if (o.bars) { this.rect(lx, y0 + ph + 19, 7, 7, o.barColor ?? C.ember); this.text(o.ytitle.replace(/ \(.*\)$/, ''), lx + 11, y0 + ph + 25, { size: 7.5, color: C.ink2 }); }
    this.y += h + 18;
  }

  /** The whole file as a string of one-byte characters. */
  finish(): string {
    const total = this.pages.length;
    const m = this.meta;
    const chrome = (n: number): string => {
      const saved = this.pages; this.pages = [[]];
      this.ops.push(markOps(M, 16, 46));
      this.text(m.name.toUpperCase(), M + 56, 36, { size: 17, face: 'F3', color: C.ember });
      this.text(m.subline, M + 56, 51, { size: 9.5, color: C.ink2 });
      this.text(m.rightTop, W - M, 36, { size: 9, face: 'F2', align: 'r' });
      if (m.rightSub) this.text(m.rightSub, W - M, 50, { size: 8.5, color: C.ink2, align: 'r' });
      this.line(M, 70, W - M, 70, C.brass, 1.6);
      this.line(M, 73, W - M, 73, C.ember, 0.6);
      this.line(M, 754, W - M, 754, C.rule, 0.6);
      this.ops.push(markOps(M, 761, 14));
      this.text(m.title, M + 19, 771, { size: 8, face: 'F2' });
      this.text(`Page ${n} of ${total}`, W / 2, 771, { size: 8, color: C.ink2, align: 'c' });
      this.text(m.date, W - M, 771, { size: 8, face: 'F2', align: 'r' });
      const out = this.pages[0]!.join('\n');
      this.pages = saved;
      return out;
    };
    const objs: string[] = [];
    objs.push('<< /Type /Catalog /Pages 2 0 R /Lang (en-US) >>');
    const kids = this.pages.map((_, i) => `${7 + i * 2} 0 R`).join(' ');
    objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${total} >>`);
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>');
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>');
    this.pages.forEach((p, i) => {
      const content = `${chrome(i + 1)}\n${p.join('\n')}`;
      objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> /Contents ${8 + i * 2} 0 R >>`);
      objs.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    });
    let out = '%PDF-1.4\n'; const offs: number[] = [];
    objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info << /Title (${esc(m.title)}) /Producer (Tapline) >> >>\nstartxref\n${xref}\n%%EOF\n`;
    return out;
  }
}

/** A round step for an axis: 1, 2, 5 or 10 times a power of ten. */
export function niceStep(raw: number): number {
  if (!(raw > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}
