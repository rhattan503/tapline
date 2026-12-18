import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

// The app shell is cached so the field tool opens with no signal. Firestore keeps its own copy of the records,
// so nothing from Firebase's servers is cached here, and Hosting's /__/ paths (config, sign-in) are never served from it.
export default defineConfig({
  build: { target: 'es2022' },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script', // an external script file, because the page's security policy allows no inline script
      includeAssets: ['favicon.svg', 'icons/favicon-64.png', 'icons/apple-touch-icon.png', 'copy-guard.js'],
      manifest: {
        name: 'Tapline',
        short_name: 'Tapline',
        description: 'Log the sap run on the sugarbush, even with no signal.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#f6efe4',
        theme_color: '#f6efe4',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/__\//, /^\/accessibility\.html$/],
        cleanupOutdatedCaches: true,
        // Map pictures. The tiles answer cross-origin requests, so the worker keeps real copies (status 200) in one cache that
        // "Save map for offline" fills by hand (src/map/offline.ts) and the map fills as it is looked at. ignoreVary because
        // the servers vary on Origin and the saved copy must still answer. The cache has no size limit of its own for the
        // saved copy (the page counts and shows it); looked-at tiles are capped.
        runtimeCaching: [{
          urlPattern: /^https:\/\/(imagery\.oregonexplorer\.info|basemap\.nationalmap\.gov|tile\.openstreetmap\.org)\//,
          handler: 'CacheFirst',
          options: { cacheName: 'tapline-tiles', cacheableResponse: { statuses: [200] }, matchOptions: { ignoreVary: true }, expiration: { maxEntries: 2500 } },
        }],
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
  test: { include: ['tests/unit/**/*.test.ts'] },
});
