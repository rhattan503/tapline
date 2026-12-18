// WCAG 2.2 A/AA audit with axe-core over the screens that render without a sign-in: both themes, phone and wide.
// Run: npm run a11y   (exits 1 on any violation). A static render: it does not replace a manual check (keyboard, screen reader, zoom).
import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { pathToFileURL } from 'node:url'; import { execFileSync } from 'node:child_process';
const OUT = mkdtempSync(join(tmpdir(), 'tapline-a11y-'));
execFileSync('npx', ['esbuild', 'tests/a11y/entry.ts', '--bundle', `--outfile=${OUT}/a11y.js`, '--loader:.css=css', '--loader:.png=dataurl', '--log-level=warning'], { stdio: 'inherit' });
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const { chromium } = req('playwright'); const AxeBuilder = req('@axe-core/playwright').default ?? req('@axe-core/playwright');
import { writeFileSync } from 'node:fs';
writeFileSync(''+OUT+'/a11y.html','<!doctype html><html lang="en"><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Tapline</title><link rel=stylesheet href="a11y.css"></head><body><main id=app></div><script src="a11y.js"></script></body></html>');
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const out = {};
for (const theme of ['light','dark']) for (const [vn,w,h] of [['phone',390,800],['tablet',768,900],['wide',1280,800]]) for (const scr of ['signin','finish','home','trees','map','tree','tank','outlook','metrics','settings','updates','menu','dashboard','report']) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage();
  await p.route(/^https:\/\//, (r) => r.abort());
  await p.addInitScript((v) => document.addEventListener('DOMContentLoaded',()=>{document.documentElement.dataset.layout=v}), (vn === 'wide' ? 'wide' : vn === 'tablet' ? 'tablet' : 'narrow'));
  await p.addInitScript(([t,v]) => document.addEventListener('DOMContentLoaded',()=>{document.documentElement.dataset.theme=t;document.documentElement.dataset.layout=v==='wide'?'wide':v==='tablet'?'tablet':'narrow'}), [theme, vn]);
  await p.goto('file://'+OUT+'/a11y.html'); await p.evaluate((s)=>window.show(s), scr); await p.waitForTimeout(150);
  const r = await new AxeBuilder({ page: p }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
  for (const v of r.violations) for (const n of v.nodes) { const k = `${v.id} | ${n.target.join(' ')} | ${(n.any[0]||n.all[0]||n.none[0]||{}).message||''}`.slice(0,230); (out[k] ??= new Set()).add(`${scr}/${theme}/${vn}`); }
  await ctx.close();
}

// The season report is a whole page of its own (shown in a sealed frame in the app, and opened alone when printed): audit it as that page.
for (const [vn,w,h] of [['phone',390,800],['tablet',768,900],['wide',1280,800]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage();
  await p.route(/^https:\/\//, (r) => r.abort());
  await p.goto('file://'+OUT+'/a11y.html'); const html = await p.evaluate(() => window.reportHtml); await p.setContent(html); await p.waitForTimeout(100);
  const r = await new AxeBuilder({ page: p }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
  for (const v of r.violations) for (const n of v.nodes) { const k = `${v.id} | ${n.target.join(' ')} | ${(n.any[0]||n.all[0]||n.none[0]||{}).message||''}`.slice(0,230); (out[k] ??= new Set()).add(`report-page/light/${vn}`); }
  await ctx.close();
}

// Checks axe cannot do alone: 2.5.8 target size, 1.4.10 reflow at 320 px, 1.4.4 200% text, 2.3.3/2.2.2 motion, 2.4.1 landmarks, 2.4.7 focus.
const more = [];
for (const scr of ['signin','finish','home','trees','map','tree','tank','outlook','metrics','settings','updates','menu','dashboard','report']) {
  const ctx = await b.newContext({ viewport: { width: 320, height: 640 } }); const p = await ctx.newPage();
  await p.route(/^https:\/\//, (r) => r.abort());
  await p.goto('file://'+OUT+'/a11y.html'); await p.evaluate((s)=>window.show(s), scr); await p.waitForTimeout(150);
  const r = await p.evaluate(() => {
    const bad = [];
    const sw = document.documentElement.scrollWidth; if (sw > 321) bad.push('reflow: scrollWidth ' + sw);
    for (const e of document.querySelectorAll('a[href],button,input,select,textarea,summary,[role=button]')) {
      const b = e.getBoundingClientRect(); if (!b.width || !b.height) continue;
      if (e.matches('a') && e.closest('p,li') && getComputedStyle(e).display === 'inline') continue;
      if (b.width < 24 || b.height < 24) bad.push('target ' + Math.round(b.width) + 'x' + Math.round(b.height) + ' ' + (e.getAttribute('data-action') || e.tagName) + ' "' + (e.textContent||'').trim().slice(0,20) + '"');
    }
    if (!document.querySelector('main,[role=main]')) bad.push('no main landmark');
    if (!document.querySelector('h1')) bad.push('no h1');
    if (!document.title) bad.push('no title');
    return bad;
  });
  for (const x of r) more.push(scr + ': ' + x);
  await ctx.close();
}

// --- Manual-pass equivalents: keyboard-only walk (2.1.1, 2.1.2, 2.4.3, 2.4.7), 200% zoom and text spacing (1.4.4, 1.4.10, 1.4.12), map by keyboard.
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';
for (const [vn, w, h] of [['phone', 390, 800], ['tablet', 768, 900], ['wide', 1280, 800]]) for (const scr of ['signin', 'finish', 'home', 'trees', 'map', 'tree', 'tank', 'outlook', 'metrics', 'dashboard', 'report']) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage();
  await p.route(/^https:\/\//, (r) => r.abort());
  await p.goto('file://' + OUT + '/a11y.html'); await p.evaluate((s) => window.show(s), scr); await p.waitForTimeout(100);
  // Tag every visible focusable control with a unique id, press Tab through them, and list each one that never took focus.
  const total = await p.evaluate((sel) => { let n = 0; for (const e of document.querySelectorAll(sel)) { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); const closed = e.closest('details:not([open])'); /* content of a closed details is not in the tab order */ if (closed && !(e.tagName === 'SUMMARY' && e.parentElement === closed)) continue; if (r.width && r.height && cs.visibility !== 'hidden') e.setAttribute('data-kbid', String(n++)); } return n; }, FOCUSABLE);
  const seen = new Set(); const ringBad = [];
  for (let i = 0; i < total + 3; i++) {
    await p.keyboard.press('Tab');
    const f = await p.evaluate(() => {
      const e = document.activeElement; if (!e || e === document.body) return null;
      const cs = getComputedStyle(e); const r = e.getBoundingClientRect();
      const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none');
      return { kb: e.getAttribute('data-kbid'), name: (e.getAttribute('data-action') || e.id || e.tagName) + ':' + (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 18), ring: !!ring };
    });
    if (!f) continue;
    if (f.kb !== null) seen.add(f.kb);
    if (!f.ring) ringBad.push(f.name);
  }
  const missed = await p.evaluate((got) => [...document.querySelectorAll('[data-kbid]')].filter((e) => !got.includes(e.getAttribute('data-kbid'))).map((e) => (e.getAttribute('data-action') || e.id || e.tagName) + ':' + (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 18)), [...seen]);
  if (missed.length) more.push(`keyboard ${scr}/${vn}: ${missed.length} of ${total} controls never reached by Tab (trap or unreachable): ${missed.slice(0, 3).join(' | ')}`);
  for (const x of new Set(ringBad)) more.push(`focus ring ${scr}/${vn}: no visible focus indicator on ${x}`);
  await ctx.close();
}
// 200% zoom = a 640 px wide page at 2x; 400% = 320 (above). Text spacing override (1.4.12) must not clip or overflow.
for (const scr of ['signin', 'finish', 'home', 'trees', 'map', 'tree', 'tank', 'outlook', 'metrics', 'dashboard', 'report']) for (const w of [640, 320]) {
  const ctx = await b.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  await p.addInitScript((v) => document.addEventListener('DOMContentLoaded',()=>{document.documentElement.dataset.layout=v}), (w >= 640 ? 'tablet' : 'narrow'));
  await p.route(/^https:\/\//, (r) => r.abort());
  await p.goto('file://' + OUT + '/a11y.html'); await p.evaluate((s) => window.show(s), scr);
  await p.addStyleTag({ content: '*{line-height:1.5 !important;letter-spacing:0.12em !important;word-spacing:0.16em !important} p{margin-bottom:2em !important}' });
  await p.waitForTimeout(100);
  const bad = await p.evaluate((w) => {
    const out = []; if (document.documentElement.scrollWidth > w + 1) { const wide = [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > w + 1).slice(0, 3).map((e) => e.tagName + '.' + e.className); out.push('horizontal scroll ' + document.documentElement.scrollWidth + ' by ' + wide.join(', ')); }
    for (const e of document.querySelectorAll('button,a,h1,h2,h3,label,.tile,.card')) { if (e.closest('.visually-hidden') || e.matches('.visually-hidden')) continue; const cs = getComputedStyle(e); if ((cs.overflow === 'hidden' || cs.overflowX === 'hidden') && e.scrollWidth > e.clientWidth + 1 && e.clientWidth) out.push('clipped text in ' + e.tagName + ' "' + (e.textContent || '').trim().slice(0, 20) + '"'); }
    return out;
  }, w);
  for (const x of bad) more.push(`spacing ${scr}/${w}px: ${x}`);
  await ctx.close();
}
// The real map, by keyboard only.
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 } }); const p = await ctx.newPage();
  await p.route(/^https:\/\//, (r) => r.abort());
  await p.goto('file://' + OUT + '/a11y.html'); await p.evaluate(() => window.showMap()); await p.waitForTimeout(400);
  const dots = await p.evaluate(() => [...document.querySelectorAll('.map-host path[role=button]')].map((e) => e.getAttribute('aria-label')));
  if (dots.length !== 3 || dots.some((d) => !d)) more.push('map: tree dots not keyboard buttons with names: ' + JSON.stringify(dots));
  const box = await p.evaluate(() => { const m = document.querySelector('.map-host'); return { tab: m.getAttribute('tabindex'), name: m.getAttribute('aria-label') }; });
  if (box.tab !== '0' || !box.name) more.push('map: box not focusable or not named ' + JSON.stringify(box));
  // Tab to a dot, check ring, press Enter, expect a pick.
  try { await p.focus('.map-host path[role=button]', { timeout: 3000 }); } catch { more.push('map: no focusable tree dot'); }
  const ring = await p.evaluate(() => { const cs = getComputedStyle(document.activeElement); return cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0; });
  await p.keyboard.press('Tab'); await p.keyboard.press('Shift+Tab');
  if (!ring) more.push('map: focused tree dot has no focus ring');
  await p.keyboard.press('Enter');
  const picked = await p.evaluate(() => window.picked.slice());
  if (!picked.length) more.push('map: Enter on a tree dot picked nothing');
  await p.waitForTimeout(150);
  const kept = await p.evaluate(() => { const a = document.activeElement; return !!a && a.matches('.map-host path[role=button]') && /selected/.test(a.getAttribute('aria-label') || ''); });
  if (!kept) more.push('map: after Enter redraws the page, keyboard focus is not on the chosen tree dot');
  // Arrow keys pan and +/- zoom on the focused map box.
  await p.focus('.map-host');
  const c0 = await p.evaluate(() => window.liveMap.zoom());
  await p.keyboard.press('+'); await p.waitForTimeout(500);
  const c1 = await p.evaluate(() => window.liveMap.zoom());
  if (!(c1 > c0)) more.push(`map: "+" did not zoom (${c0} -> ${c1})`);
  await p.keyboard.press('-'); await p.waitForTimeout(500);
  const c2 = await p.evaluate(() => window.liveMap.zoom());
  if (!(c2 < c1)) more.push(`map: "-" did not zoom out (${c1} -> ${c2})`);
  const tx0 = await p.evaluate(() => document.querySelector('.leaflet-map-pane').style.transform);
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(500);
  const tx1 = await p.evaluate(() => document.querySelector('.leaflet-map-pane').style.transform);
  if (tx0 === tx1) more.push('map: arrow key did not pan the map');
  // No keyboard trap: Tab leaves the map.
  for (let i = 0; i < 8; i++) await p.keyboard.press('Tab');
  const inside = await p.evaluate(() => !!document.activeElement?.closest?.('.map-host'));
  const left = await p.evaluate(() => document.activeElement === document.body || !document.activeElement.closest('.map-host'));
  if (!left) more.push('map: keyboard trapped inside the map');
  await ctx.close();
}

const css = (await import('node:fs')).readFileSync('src/ui/theme.css', 'utf8');
if (!/prefers-reduced-motion/.test(css)) more.push('css: no prefers-reduced-motion rule');
if (!/:focus-visible/.test(css)) more.push('css: no :focus-visible rule');
for (const m of more) console.log('MORE', m);
await b.close();
for (const [k,v] of Object.entries(out)) console.log([...v].length+'x', k, '\n    ', [...v].slice(0,4).join(', '));
console.log('violation kinds:', Object.keys(out).length);
process.exit(Object.keys(out).length || more.length ? 1 : 0);
