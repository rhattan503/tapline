import { defineConfig } from '@playwright/test';

// Builds the app pointed at the local Firebase emulators with a demo project, and serves it as a phone would get it.
// `npm run test:browser` needs nothing else. `npm run test:e2e` also needs the emulators (it starts them).
const PORT = 4173;
export const DEV_PORT = 5174;
const config = JSON.stringify({ apiKey: 'demo-key', authDomain: 'demo-tapline.firebaseapp.com', projectId: 'demo-tapline', appId: 'demo-app' });

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: false, // the signed-in tests share one emulator
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    // The phone's browsers are Chrome and Safari; Chrome is what runs here. Set PW_CHANNEL= to use Playwright's own Chromium.
    channel: process.env.PW_CHANNEL === undefined ? 'chrome' : process.env.PW_CHANNEL || undefined,
    serviceWorkers: 'allow',
  },
  webServer: [
    {
      command: `npx vite build --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --host 127.0.0.1 --port ${PORT} --strictPort`,
      url: `http://127.0.0.1:${PORT}/manifest.webmanifest`,
      timeout: 120_000,
      reuseExistingServer: false,
      env: { VITE_EMULATOR: '1', VITE_FIREBASE_CONFIG: config },
    },
    {
      // The source as it is, for the tests that run one module in a real browser.
      command: `npx vite --host 127.0.0.1 --port ${DEV_PORT} --strictPort`,
      url: `http://127.0.0.1:${DEV_PORT}/`,
      timeout: 60_000,
      reuseExistingServer: false,
      env: { VITE_EMULATOR: '1', VITE_FIREBASE_CONFIG: config },
    },
  ],
});
