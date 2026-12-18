import { describe, expect, it } from 'vitest';
import { renderToast } from '../../src/ui/toast';

describe('the popup', () => {
  it('shows a bar with counts while a job of known size runs, and no Close button', () => {
    const h = renderToast('Working on it…', true, { label: 'Adding photos to trees', done: 3, total: 12 });
    expect(h).toContain('<progress max="12" value="3"');
    expect(h).toContain('Adding photos to trees: 3 of 12');
    expect(h).toContain('data-busy');
    expect(h).not.toContain('dismiss-notice');
  });
  it('shows a bar with no numbers when the size is unknown', () => {
    expect(renderToast('Working on it…', true)).toMatch(/<progress aria-label="Working">/);
  });
  it('marks a finished message ok with a Close button, and a failure as bad', () => {
    const ok = renderToast('Saved the trunk width.', false);
    expect(ok).toContain('toast-ok');
    expect(ok).toContain('data-action="dismiss-notice"');
    expect(ok).toContain('data-done');
    expect(renderToast('That did not work. No signal.', false)).toContain('toast-bad');
  });
  it('escapes the message', () => {
    expect(renderToast('<img src=x>', false)).not.toContain('<img');
  });
  it('never lets the bar go past its total', () => {
    expect(renderToast('x', true, { label: 'L', done: 99, total: 5 })).toContain('value="5"');
  });
});

import { readFileSync } from 'node:fs';
describe('toast stylesheet', () => {
  it('has no entry animation, which replayed on every redraw and flickered', () => {
    const css = readFileSync('src/ui/theme.css', 'utf8');
    const rule = css.split('\n').find((l) => l.startsWith('.toast {')) ?? '';
    expect(rule).not.toBe('');
    expect(rule).not.toMatch(/animation/);
  });
});
