import { describe, expect, it } from 'vitest';
import { validateTapDetail } from '../../src/ui/field/logform';
import { buildTreeEvent } from '../../src/domain/events';
import { renderEntry } from '../../src/ui/field/entry';

const stamp = { id: 'e1', season: '2027', at: 1, by: 'u', role: 'operator' as const, treeId: 't1' };
describe('tap details', () => {
  it('accepts blanks and sensible numbers', () => {
    expect(validateTapDetail({})).toEqual({ ok: true, detail: {} });
    expect(validateTapDetail({ sapGal: '1.25', holes: '2', heightIn: '36', system: 'vacuum' })).toEqual({ ok: true, detail: { sapGal: 1.25, holes: 2, heightIn: 36, system: 'vacuum' } });
    expect(validateTapDetail({ system: '' })).toEqual({ ok: true, detail: {} });
  });
  it('refuses what cannot be right, saying which field', () => {
    for (const [f, word] of [[{ sapGal: '0' }, 'Sap from this tree'], [{ sapGal: '101' }, 'Sap from this tree'], [{ sapGal: '1.234' }, 'Sap from this tree'], [{ holes: '0' }, 'Tap holes'], [{ holes: '7' }, 'Tap holes'], [{ holes: '1.5' }, 'Tap holes'], [{ heightIn: '0' }, 'Tap height'], [{ heightIn: '121' }, 'Tap height'], [{ heightIn: 'high' }, 'Tap height']] as const) {
      const r = validateTapDetail(f);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message).toContain(word);
    }
  });
  it('ignores an unknown collection value', () => expect(validateTapDetail({ system: 'pump' })).toEqual({ ok: true, detail: {} }));
  it('goes on a measurement only', () => {
    expect(buildTreeEvent({ ...stamp, action: 'measure', detail: { holes: 2 } })?.holes).toBe(2);
    expect(buildTreeEvent({ ...stamp, action: 'note', note: 'x', detail: { holes: 2 } })?.holes).toBeUndefined();
  });
  it('is on the measurement form with plain labels, and not on a note', () => {
    const f = renderEntry({ target: 'tree', action: 'measure', treeId: 't1' });
    for (const n of ['name="sapGal"', 'name="holes"', 'name="heightIn"', 'name="system"', 'Gravity', 'Vacuum']) expect(f).toContain(n);
    expect(renderEntry({ target: 'tree', action: 'note', treeId: 't1' })).not.toContain('name="holes"');
  });
});
