import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The real page shell, not a test copy: one main landmark, a title and a language.
describe('index.html', () => {
  const html = readFileSync('index.html', 'utf8');
  it('has exactly one main landmark, a title and a language', () => {
    expect(html.match(/<main\b/g)?.length).toBe(1);
    expect(html).toMatch(/<title>[^<]+<\/title>/);
    expect(html).toMatch(/<html[^>]*\blang="en"/);
  });
});
