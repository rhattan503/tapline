// Tests that firebase.json sends the security headers on every response.
import { statSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface Rule { source: string; headers: { key: string; value: string }[] }
function load(): Rule[] {
  expect(statSync('firebase.json').size).toBeLessThan(20_000);
  const cfg = JSON.parse(readFileSync('firebase.json', 'utf8')); // keel:allow-mem size checked above
  return cfg.hosting.headers as Rule[];
}
const all = (): Record<string, string> => {
  const rule = load().find((r) => r.source === '**');
  expect(rule).toBeDefined();
  return Object.fromEntries(rule!.headers.map((h) => [h.key.toLowerCase(), h.value]));
};

describe('firebase.json headers', () => {
  it('limits scripts and connections to the app, Firebase and the weather service', () => {
    const csp = all()['content-security-policy']!;
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain('https://api.weather.gov');
    expect(csp).toContain('googleapis.com');
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(csp).toContain("frame-ancestors 'none'");
  });
  it('forces HTTPS for two years', () => expect(all()['strict-transport-security']).toMatch(/max-age=63072000/));
  it('blocks content sniffing', () => expect(all()['x-content-type-options']).toBe('nosniff'));
  it('sends no referrer', () => expect(all()['referrer-policy']).toBe('no-referrer'));
  it('allows only geolocation and camera', () => {
    const p = all()['permissions-policy']!;
    expect(p).toContain('geolocation=(self)');
    expect(p).toContain('camera=(self)');
    expect(p).toContain('microphone=()');
  });
});

describe('firebase.json caching', () => {
  it('never serves the page, the service worker or the manifest stale, so a deploy reaches phones', () => {
    const rule = load().find((r) => r.source.includes('/sw.js'));
    expect(rule).toBeDefined();
    for (const file of ['/index.html', '/sw.js', '/registerSW.js', '/manifest.webmanifest']) expect(rule!.source).toContain(file);
    expect(rule!.headers).toEqual([{ key: 'Cache-Control', value: 'no-cache' }]);
  });
});
