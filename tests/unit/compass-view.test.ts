import { describe, expect, it } from 'vitest';
import { compassFrame, paintCompass, renderCompass, type CompassView } from '../../src/ui/field/compass';

const base: CompassView = {
  on: true, trueNorth: false, now: Date.UTC(2026, 11, 17),
  here: { lat: 44.1, lon: -121.5, accuracyM: 5 },
  points: [{ id: 'a', name: 'Tree A', lat: 44.1, lon: -121.49, kind: 'tree' }, { id: 'tank', name: 'Tank', lat: 44.2, lon: -121.5, kind: 'tank' }],
};

describe('compass view', () => {
  it('magnetic heading shows as is; a point due east reads about 90 and says which way to turn', () => {
    const f = compassFrame({ ...base, heading: 0, targetId: 'a' });
    expect(f.deg).toBe('0°'); expect(f.dir).toBe('N');
    expect(f.markerAt!).toBeGreaterThan(70); expect(f.markerAt!).toBeLessThan(110);
    expect(f.turn).toMatch(/^Turn right/); expect(f.away).toMatch(/mi|ft/);
  });
  it('true north adds the declination (east in Oregon)', () => {
    const f = compassFrame({ ...base, trueNorth: true, heading: 0 });
    expect(parseInt(f.deg)).toBeGreaterThan(12); expect(parseInt(f.deg)).toBeLessThan(17);
  });
  it('with no compass it still gives a bearing to walk', () => {
    const f = compassFrame({ ...base, targetId: 'tank' });
    expect(f.deg).toBe('—'); expect(f.turn).toMatch(/^Head 34\d° NNW$/);
  });
  it('renders the choices, the target card and every state in words', () => {
    const html = renderCompass({ ...base, heading: 10, targetId: 'a' });
    expect(html).toContain('href="#/compass/tank"'); expect(html).toContain('Directions'); expect(html).toContain('data-action="compass-stop"');
    expect(html).toContain('aria-label="Compass dial"');
    expect(renderCompass({ ...base, on: false })).toContain('data-action="compass-start"');
    expect(renderCompass({ ...base, err: 'denied' })).toContain('was not allowed');
    expect(renderCompass({ ...base, here: undefined, on: false })).toContain('Tap Start');
  });
  it('escapes names', () => {
    expect(renderCompass({ ...base, points: [{ id: 'x', name: '<b>"x"</b>', lat: 1, lon: 1, kind: 'tree' }] })).not.toContain('<b>');
  });
  it('the painter moves the dial in place, and says when the page is not showing', () => {
    const doc = { querySelector: (s: string) => (s === '#cpRing' ? ring : s === '#cpDeg' ? deg : null) } as unknown as ParentNode;
    const ring = { setAttribute: (k: string, v: string) => { attrs[k] = v; } }; const attrs: Record<string, string> = {};
    const deg = { textContent: '' };
    expect(paintCompass(doc, { ...base, heading: 90 })).toBe(true);
    expect(attrs.transform).toContain('rotate(-90'); expect(deg.textContent).toBe('90°');
    expect(paintCompass({ querySelector: () => null } as unknown as ParentNode, base)).toBe(false);
  });
});
