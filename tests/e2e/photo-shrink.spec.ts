// The real photo shrinking, in a real browser: it needs a canvas and an image decoder, which unit tests don't have.
// Runs with `npm run test:browser`.
import { expect, test } from '@playwright/test';

test.use({ baseURL: 'http://127.0.0.1:5174' });

interface Result { ok: boolean; message?: string; width?: number; height?: number; bytes?: number; prefix?: string }

/** Draws a picture of the given size, hands it to the app's own shrinkPhoto, and reports what came out. */
async function shrink(page: import('@playwright/test').Page, w: number, h: number, noisy = false, type = 'image/jpeg', name = 'photo'): Promise<Result> {
  return page.evaluate(async ({ w, h, noisy, type, name }) => {
    const module = '/src/data/photos' + '.ts'; // built at run time so the type checker leaves the browser's own path alone
    const { shrinkPhoto } = await import(/* @vite-ignore */ module);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d')!;
    g.fillStyle = '#7a5b44'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e27a43'; g.fillRect(w / 8, h / 8, w / 2, h / 2);
    if (noisy) { // detail a JPEG cannot squeeze, to push against the size limit
      const px = g.getImageData(0, 0, w, h);
      for (let i = 0; i < px.data.length; i += 4) { px.data[i] = Math.random() * 255; px.data[i + 1] = Math.random() * 255; px.data[i + 2] = Math.random() * 255; }
      g.putImageData(px, 0, 0);
    }
    const blob: Blob = name === 'text' ? new Blob(['hello'], { type }) : await new Promise((r) => c.toBlob((b) => r(b!), type, 0.95));
    try {
      const url: string = await shrinkPhoto(blob);
      const img = new Image(); img.src = url; await img.decode();
      return { ok: true, width: img.naturalWidth, height: img.naturalHeight, bytes: Math.floor((url.length - url.indexOf(',') - 1) * 3 / 4), prefix: url.slice(0, 23) };
    } catch (e) { return { ok: false, message: (e as Error).message }; }
  }, { w, h, noisy, type, name });
}

test('a 4000 px photo comes out 1280 px on its long side, a JPEG, well under 700 KB', async ({ page }) => {
  await page.goto('/');
  const r = await shrink(page, 4000, 3000);
  expect(r).toMatchObject({ ok: true, width: 1280, height: 960, prefix: 'data:image/jpeg;base64,' });
  expect(r.bytes!).toBeLessThan(700 * 1024);
});

test('an upright photo keeps its shape', async ({ page }) => {
  await page.goto('/');
  expect(await shrink(page, 3000, 4000)).toMatchObject({ ok: true, width: 960, height: 1280 });
});

test('a small photo is not enlarged, and a PNG becomes a JPEG', async ({ page }) => {
  await page.goto('/');
  expect(await shrink(page, 640, 480)).toMatchObject({ ok: true, width: 640, height: 480 });
  expect(await shrink(page, 800, 600, false, 'image/png')).toMatchObject({ ok: true, prefix: 'data:image/jpeg;base64,' });
});

test('a very detailed photo is squeezed under the limit or turned away in words, never saved too big', async ({ page }) => {
  await page.goto('/');
  const r = await shrink(page, 4000, 3000, true);
  if (r.ok) expect(r.bytes!).toBeLessThanOrEqual(700 * 1024);
  else expect(r.message).toContain('too big');
});

test('something that is not a picture is turned away in plain words', async ({ page }) => {
  await page.goto('/');
  const r = await shrink(page, 10, 10, false, 'text/html', 'text');
  expect(r).toMatchObject({ ok: false, message: 'That file is not a picture. Pick a photo.' });
});
