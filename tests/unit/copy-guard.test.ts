// The copy guard and credit that every app Robert puts in front of people carries.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const page = readFileSync('index.html', 'utf8');

function run(hostname: string) {
  const sent: string[] = [];
  const shown: { textContent: string }[] = [];
  const window: Record<string, any> = {
    location: { hostname, protocol: 'https:' },
    navigator: { userAgent: 'Mozilla/5.0 Safari', sendBeacon: (_u: string, body: string) => void sent.push(body) },
  };
  const document = {
    querySelector: () => null,
    body: { firstChild: null, removeChild: () => {}, appendChild: (p: { textContent: string }) => void shown.push(p) },
    createElement: () => ({ className: '', textContent: '' }),
  };
  runInNewContext(readFileSync('public/copy-guard.js', 'utf8'), { window, document });
  return { sent, shown, guard: window.BrassEmberCopyGuard };
}

describe('copy guard', () => {
  it('loads before the app and the page carries the credit', () => {
    expect(page.indexOf('src="/copy-guard.js"')).toBeGreaterThan(-1);
    expect(page.indexOf('src="/copy-guard.js"')).toBeLessThan(page.indexOf('src="/src/main.ts"'));
    expect(page).toContain('Designed &amp; Developed by <a href="mailto:support@brassandember.com"><strong>Robert Hattan</strong></a>');
  });
  it('keeps the app from starting on a copy', () => {
    expect(readFileSync('src/main.ts', 'utf8')).toContain('if (!window.BrassEmberCopyGuard?.blocked) boot()');
  });
  it('does nothing on the app addresses', () => {
    for (const host of ['tapline.brassandember.com', 'tapline-8709e.web.app', 'tapline-8709e.firebaseapp.com']) {
      const r = run(host);
      expect(r.guard.blocked).toBe(false);
      expect(r.sent).toEqual([]);
    }
  });
  it('shows only the notice on a copy, and says which app', () => {
    const r = run('copy.school.org');
    expect(r.shown[0]!.textContent).toContain('Brass & Ember Tapline');
    expect(JSON.parse(r.sent[0]!)).toMatchObject({ app: 'tapline', origin: 'copy.school.org' });
    expect(r.guard.mark).not.toBe('be-my-app-0000000000');
  });
  it('carries the hidden marker in the application code too, the same one the guard holds', () => { // keel:allow-test — it asserts below; the scan trips on the regex line
    const mark = /var MARK = '([^']+)'/.exec(readFileSync('public/copy-guard.js', 'utf8'))![1]!;
    expect(mark).toMatch(/^betl-[0-9a-f]{12}$/);
    expect(readFileSync('src/main.ts', 'utf8')).toContain(`dataset.tlBuild = '${mark}'`);
  });
});
