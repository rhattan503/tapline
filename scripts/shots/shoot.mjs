// Makes public/guide/*.jpg from the sample screens. Run: npm run build is not needed; see the header of entry.ts.
//   npx vite build --config scripts/shots/vite.config.ts && node scripts/shots/shoot.mjs
import { createRequire } from 'node:module'; import { createServer } from 'node:http'; import { readFileSync, mkdirSync } from 'node:fs'; import { extname, join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const DIST = '/tmp/tapline-shots', OUT = 'public/guide'; mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = createServer((q, r) => { try { const p = join(DIST, q.url === '/' ? 'index.html' : q.url.split('?')[0]); r.setHeader('content-type', types[extname(p)] ?? 'application/octet-stream'); r.end(readFileSync(p)); } catch { r.statusCode = 404; r.end(); } }).listen(0);
const url = `http://localhost:${srv.address().port}/`;
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const SHOTS = [['home', 'Today'], ['menu', 'Menu'], ['tank', 'Tank'], ['outlook', 'Outlook'], ['metrics', 'Numbers'], ['trees', 'Trees'], ['dashboard', 'Owner']];
for (const [dev, w, h, layout] of [['phone', 390, 760, 'narrow'], ['desk', 1280, 800, 'wide']]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dev === 'phone' ? 2 : 1 }); const p = await ctx.newPage();
  await p.goto(url); await p.waitForFunction(() => typeof window.show === 'function');
  for (const [name] of SHOTS) { await p.evaluate(([n, l]) => window.show(n, 'light', l), [name, layout]); await p.waitForTimeout(150); await p.screenshot({ path: `${OUT}/${name}-${dev}.jpg`, type: 'jpeg', quality: 72 }); }
  await ctx.close();
}
await b.close(); srv.close();
