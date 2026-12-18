import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// The service worker runs under the page's Content-Security-Policy and its fetches are checked against connect-src,
// so a host the worker caches photos from must be in connect-src as well as img-src. Missing it blocked every aerial tile.
const csp = (): string => {
  const cfg = JSON.parse(readFileSync('firebase.json', 'utf8'));
  const headers = cfg.hosting.headers.flatMap((h: { headers: { key: string; value: string }[] }) => h.headers);
  return headers.find((h: { key: string }) => h.key === 'Content-Security-Policy').value as string;
};
const directive = (name: string): string => csp().split(';').map((s) => s.trim()).find((s) => s.startsWith(`${name} `)) ?? '';

describe('Content-Security-Policy and the aerial map', () => {
  const host = 'https://imagery.oregonexplorer.info';
  it('lets the page show photos from the imagery host', () => expect(directive('img-src')).toContain(host));
  it('lets the service worker fetch them too', () => expect(directive('connect-src')).toContain(host));
  it('is the host the worker caches', () => expect(readFileSync('vite.config.ts', 'utf8')).toContain('imagery\\.oregonexplorer\\.info'));
});

describe('Content-Security-Policy and the sign-in picture', () => {
  it('lets the page show the Google profile picture in the account button', () =>
    expect(directive('img-src')).toContain('https://lh3.googleusercontent.com'));
});
