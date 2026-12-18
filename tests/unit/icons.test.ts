import { describe, expect, it } from 'vitest';
import { ICONS, lead } from '../../src/ui/icons';
import { renderEntry } from '../../src/ui/field/entry';
import { renderAdmin } from '../../src/ui/owner/admin';
import { renderExportCard } from '../../src/ui/owner/exportCard';

describe('pictures beside words', () => {
  it('are hidden from screen readers and never carry text', () => {
    for (const name of Object.keys(ICONS) as (keyof typeof ICONS)[]) {
      const svg = lead(name);
      expect(svg).toContain('aria-hidden="true"');
      expect(svg).toContain('class="ic"');
      expect(svg).not.toContain('<text');
    }
  });
  it('sit inside the form labels without changing the words', () => {
    const html = renderEntry({ target: 'tank', action: 'collect', tankId: 't1' });
    expect(html).toMatch(/<span class="lbl"><svg[^>]*class="ic"[\s\S]*?<\/svg>Gallons<\/span>/);
    expect(html).toContain('Brix, sugar reading (optional)');
  });
  it('leave no stray quote marks or plus signs in the invite form', () => {
    const html = renderAdmin({ selfUid: 'u', formKey: 0 });
    expect(html).not.toMatch(/<\/option>'\s*\+/);
    expect(html).toContain('<option value="expert">');
  });
  it('mark the owner pages', () => {
    expect(renderAdmin({ selfUid: 'u', formKey: 0 })).toContain('class="ic"');
    expect(renderExportCard(undefined, 0)).toContain('class="ic"');
  });
});
