import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// main.ts can't be loaded without a page, so this pins the one ordering that blanked the app: applyLayout() reads
// `controller`, a `let`, so calling it above that declaration throws before boot() ever runs.
describe('main.ts start-up order', () => {
  const src = readFileSync('src/main.ts', 'utf8');
  it('declares controller before the top-level applyLayout() call', () => {
    const declared = src.indexOf('let controller');
    const called = src.search(/^applyLayout\(\);/m);
    expect(declared).toBeGreaterThan(-1);
    expect(called).toBeGreaterThan(declared);
  });
});
