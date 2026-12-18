// The field day: sign in, lose signal, log, reload with no signal, get signal back, and find every entry on the server once.
// Needs the Firebase emulators: `npm run test:e2e` starts them.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { list, reset, seedSugarbush, signInAs } from './emulator';

test.beforeEach(async ({ page }) => {
  await reset();
  await seedSugarbush();
  // The weather service is outside this test; with no forecast the outlook screen says so in words.
  await page.route('https://api.weather.gov/**', (route) => route.abort());
});

test('an operator logs a tap and a collection with no signal, reloads, and it all arrives once', async ({ page, context }) => {
  await signInAs(page, 'op@example.com');
  await page.goto('/#/trees');
  await expect(page.locator('a[href="#/tree/t1"]')).toBeAttached(); // the sites are on this phone now
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));

  await context.setOffline(true);

  await page.locator('a[href="#/tree/t1"]').click();
  await page.getByRole('button', { name: 'Mark tapped' }).click();
  await expect(page.getByText('Saved on this phone, will send when you have signal')).toBeVisible();

  await page.goto('/#/tank');
  await page.getByRole('button', { name: 'Log a collection' }).click();
  await page.getByLabel('Gallons').fill('12.5');
  await page.getByRole('button', { name: 'Save the collection' }).click();
  await expect(page.getByText('Saved on this phone, will send when you have signal')).toBeVisible();
  await expect(page.getByText(/Last collected/), 'counted on screen before the reload').toBeVisible(); // proves the entry itself was kept

  await page.reload(); // still no signal
  await expect(page.getByText('Saved on this phone, will send when you have signal')).toBeVisible();
  await expect(page.getByText(/Last collected/)).toBeVisible();
  await page.goto('/#/tree/t1');
  await expect(page.getByText('Tapped', { exact: true })).toBeVisible();
  expect(await list('treeEvents')).toHaveLength(0); // nothing has reached the server yet
  expect(await list('tankEvents')).toHaveLength(0);

  await context.setOffline(false);
  await expect(page.getByRole('status').filter({ hasText: 'All sent' })).toBeVisible({ timeout: 30_000 });
  const tree = await list('treeEvents');
  const tank = await list('tankEvents');
  expect(tree).toMatchObject([{ treeId: 't1', kind: 'tap', role: 'operator' }]);
  expect(tank).toMatchObject([{ tankId: 'k1', kind: 'collect', gallons: 12.5, role: 'operator' }]);
});

test('a photo added with no signal is kept and arrives with its entry', async ({ page, context }) => {
  await signInAs(page, 'op@example.com');
  await page.goto('/#/trees');
  await expect(page.locator('a[href="#/tree/t1"]')).toBeAttached();
  await context.setOffline(true);
  await page.locator('a[href="#/tree/t1"]').click();
  await page.getByRole('button', { name: 'Report a problem' }).click();
  // a real picture, drawn here, so the browser's own shrinking runs on real pixels
  const bytes = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 3000; c.height = 2000;
    const g = c.getContext('2d')!; g.fillStyle = '#7a5b44'; g.fillRect(0, 0, 3000, 2000); g.fillStyle = '#e27a43'; g.fillRect(500, 400, 1500, 900);
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.95));
    return [...new Uint8Array(await blob.arrayBuffer())]; // keel:allow-mem a test picture this test just drew
  });
  await page.locator('input[type=file]').setInputFiles({ name: 'bark.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(bytes) });
  await expect(page.getByText('Photo ready: bark.jpg')).toBeVisible();
  await page.getByLabel('What is wrong?').fill('split bark');
  await page.getByRole('button', { name: 'Save the problem' }).click();
  await expect(page.locator('.tree-photos img')).toBeVisible(); // shown from this phone's own copy
  await context.setOffline(false);
  await expect(page.getByRole('status').filter({ hasText: 'All sent' })).toBeVisible({ timeout: 30_000 });
  const photos = await list('photos');
  expect(photos).toHaveLength(1);
  const data = photos[0]!.data as string;
  expect(data.startsWith('data:image/jpeg;base64,')).toBe(true);
  expect(Math.floor((data.length * 3) / 4)).toBeLessThan(700 * 1024);
  const size = await page.evaluate(async (src) => {
    const img = new Image(); img.src = src; await img.decode(); return Math.max(img.naturalWidth, img.naturalHeight);
  }, data);
  expect(size).toBe(1280);
  const events = await list('treeEvents');
  expect(events).toMatchObject([{ kind: 'problem', note: 'split bark', photoIds: [photos[0]!.id] }]);
});

const SIZES = [{ name: 'phone', width: 390, height: 844 }, { name: 'desktop', width: 1280, height: 800 }];
const FIELD_SCREENS = ['#/', '#/trees', '#/map', '#/tree/t1', '#/tank', '#/outlook'];

for (const size of SIZES) {
  test(`field screens on ${size.name}: no sideways scroll, nothing serious for accessibility`, async ({ page }) => {
    await page.setViewportSize(size);
    await signInAs(page, 'op@example.com');
    for (const hash of FIELD_SCREENS) {
      await page.goto(`/${hash}`);
      await expect(page.locator('#app')).not.toContainText('Loading your trees');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${hash} scrolls sideways`).toBe(true);
      const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(scan.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${hash} ${v.id}: ${v.help}`)).toEqual([]);
    }
  });

  test(`owner dashboard on ${size.name}: no sideways scroll, nothing serious for accessibility`, async ({ page }) => {
    await page.setViewportSize(size);
    await signInAs(page, 'own@example.com');
    await page.goto('/#/owner');
    await expect(page.locator('#app')).not.toContainText('Dashboard is still loading');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(scan.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}
