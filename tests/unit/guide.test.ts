import { statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GUIDE_IDS, renderGuide } from '../../src/ui/guide';
import { resolveRoute } from '../../src/app/router';

describe('the user guide', () => {
  it('has a contents link for every section and a section for every link', () => {
    const html = renderGuide();
    for (const id of GUIDE_IDS) {
      expect(html).toContain(`data-jump="${id}"`);
      expect(html).toContain(`id="guide-${id}"`);
    }
  });
  it('covers desktop and mobile separately', () => {
    const html = renderGuide();
    expect(html).toContain('On a computer');
    expect(html).toContain('On a phone');
  });
  it('is open to every role', () => {
    expect(resolveRoute('#/guide', 'operator')).toEqual({ screen: 'guide' });
    expect(resolveRoute('#/guide', 'expert')).toEqual({ screen: 'guide' });
  });
  it('describes the recent changes in plain words', () => {
    const html = renderGuide();
    for (const w of ['pops up', 'full screen', 'Add a point, Find a tree, Log a boil, Map, Tank', 'A to Z', 'one zip', 'Hover over a bar']) expect(html).toContain(w);
    expect(html).not.toContain('also under Numbers');
  });
  it('has a picture file for every figure, and the Outlook and Numbers ones are not near-empty', () => {
    const files = [...renderGuide().matchAll(/src="\/guide\/([a-z]+-(?:phone|desk)\.jpg)"/g)].map((m) => m[1]!);
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      const size = statSync(`public/guide/${f}`).size;
      // The old empty-state shots ("No forecast yet", "Numbers are still loading") were 18 to 40 KB; real ones are over 48 KB.
      expect(size, f).toBeGreaterThan(/^(outlook|metrics)-/.test(f) ? 45_000 : 25_000);
    }
  });
});
