import { describe, it, expect } from 'vitest';
import { parseView, resolveLayout, renderViewPicker, VIEW_KEY, WIDE_QUERY, TABLET_QUERY } from '../../src/app/layout';

describe('layout choice', () => {
  it('reads only the four known values, anything else is Auto', () => {
    expect(parseView('phone')).toBe('phone');
    expect(parseView('tablet')).toBe('tablet');
    expect(parseView('desktop')).toBe('desktop');
    for (const bad of [null, undefined, '', 'wide', '<b>']) expect(parseView(bad as string)).toBe('auto');
  });
  it('Auto follows the screen; Phone and Desktop override it', () => {
    expect(resolveLayout('auto', true)).toBe('wide');
    expect(resolveLayout('auto', false)).toBe('narrow');
    expect(resolveLayout('phone', true)).toBe('narrow');
    expect(resolveLayout('desktop', false)).toBe('wide');
  });
  it('Auto picks Tablet between 640 and 899 px; Tablet can be forced', () => {
    expect(resolveLayout('auto', false, true)).toBe('tablet');
    expect(resolveLayout('auto', true, true)).toBe('wide');
    expect(resolveLayout('auto', false, false)).toBe('narrow');
    expect(resolveLayout('tablet', false, false)).toBe('tablet');
    expect(resolveLayout('tablet', true, true)).toBe('tablet');
    expect(resolveLayout('phone', true, true)).toBe('narrow');
  });
  it('the screen-width queries match the stated range', () => {
    expect(WIDE_QUERY).toBe('(min-width: 900px)');
    expect(TABLET_QUERY).toBe('(min-width: 640px)');
  });
  it('marks the chosen button for screen readers', () => {
    const html = renderViewPicker('phone');
    expect(html).toContain('data-action="view-phone" aria-pressed="true"');
    expect(html).toContain('data-action="view-auto" aria-pressed="false"');
    expect(html).toContain('data-action="view-tablet" aria-pressed="false"');
    expect(html).toContain('data-action="view-desktop" aria-pressed="false"');
  });
  it('uses a key of its own', () => { expect(VIEW_KEY).toBe('tapline.view'); });
});
