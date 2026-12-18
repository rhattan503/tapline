import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync("src/ui/theme.css", "utf8"); // keel:allow-mem

describe('theme tokens', () => {
  const expected: Record<string, string> = {
    page: '#f6efe4', card: '#fcf8f1', line: '#e6dccd', ink: '#2a211e', muted: '#5c524d',
    soft: '#8a7d74', red: '#a8341f', brown: '#7a5b44', dark: '#2b2321',
    peach: '#f1bc8e', orange: '#e27a43', gold: '#c9a22b',
  };
  for (const [name, hex] of Object.entries(expected)) {
    it(`defines --${name} as ${hex}`, () => {
      expect(css).toContain(`--${name}: ${hex};`);
    });
  }
});
