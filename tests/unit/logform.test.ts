// Tests for tank log validation (field tool).
import { describe, expect, it } from 'vitest';
import { validateTankLog } from '../../src/ui/field/logform';

describe('validateTankLog', () => {
  it('accepts a collect of 2.5 gallons', () => {
    expect(validateTankLog({ kind: 'collect', gallons: '2.5', role: 'operator' })).toEqual({ ok: true, gallons: 2.5 });
  });
  it('accepts the 2000 gallon ceiling and lets the owner collect', () => {
    expect(validateTankLog({ kind: 'collect', gallons: '2000', role: 'owner' })).toEqual({ ok: true, gallons: 2000 });
  });
  it.each(['0', '-1', 'abc', '2001', '', ' ', '1e3x', 'Infinity', 'NaN'])('rejects collect gallons %j with a plain message', (g) => {
    const r = validateTankLog({ kind: 'collect', gallons: g, role: 'operator' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/gallons/i);
  });
  it('rejects a missing gallons value on collect', () => {
    expect(validateTankLog({ kind: 'collect', role: 'operator' }).ok).toBe(false);
  });
  it('rejects every tank log from an expert', () => {
    for (const kind of ['collect', 'check', 'problem', 'flow'] as const) {
      const r = validateTankLog({ kind, gallons: '3', role: 'expert' });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message).toMatch(/can.t log|note/i);
    }
  });
  it('needs no gallons for check, problem or flow, and does not return any', () => {
    for (const kind of ['check', 'problem', 'flow'] as const) {
      expect(validateTankLog({ kind, role: 'operator' })).toEqual({ ok: true });
    }
  });
});

import { validateBrix, validateSyrup } from '../../src/ui/field/logform';
describe('validateBrix', () => {
  it('lets a blank reading through, and accepts one decimal from 0.1 to 15', () => {
    expect(validateBrix(undefined)).toEqual({ ok: true });
    expect(validateBrix('  ')).toEqual({ ok: true });
    for (const v of ['0.1', '1.4', '.5', '2', '15']) expect(validateBrix(v)).toMatchObject({ ok: true });
    expect(validateBrix('1.4')).toEqual({ ok: true, brix: 1.4 });
  });
  it('refuses zero, too big, too fine, and words', () => {
    for (const v of ['0', '0.0', '15.1', '1.45', 'sweet', '-1', '1,4']) expect(validateBrix(v)).toMatchObject({ ok: false });
  });
});

describe('validateSyrup', () => {
  it('takes gallons with up to two decimals, above 0, less than the sap boiled', () => {
    expect(validateSyrup('1.05', 40)).toEqual({ ok: true, syrup: 1.05 });
    for (const bad of ['', 'x', '0', '1.005', '-1']) expect(validateSyrup(bad, 40).ok).toBe(false);
    expect(validateSyrup('40', 40).ok).toBe(false);
    expect(validateSyrup('300', 1000).ok).toBe(false);
  });
});

import { afterEach } from 'vitest';
import { setUnits } from '../../src/domain/units';
import { validateTapDetail } from '../../src/ui/field/logform';
describe('metric typing', () => {
  afterEach(() => setUnits('imperial'));
  it('checks litres as litres, returns gallons, and speaks in litres', () => {
    setUnits('metric');
    const ok = validateTankLog({ kind: 'collect', gallons: '9.46', role: 'operator' });
    expect(ok.ok && ok.gallons).toBe(2.5);
    expect(validateTankLog({ kind: 'collect', gallons: '7570', role: 'owner' }).ok).toBe(true); // the 2000 gal limit
    const big = validateTankLog({ kind: 'collect', gallons: '8000', role: 'owner' });
    expect(big).toEqual({ ok: false, message: "Litres can't be more than 7570." });
    const bad = validateTankLog({ kind: 'collect', gallons: 'x', role: 'owner' });
    expect(!bad.ok && bad.message).toContain('litres');
    expect(validateTankLog({ kind: 'collect', gallons: '0.1', role: 'owner' })).toMatchObject({ ok: true }); // small amounts are not rounded to nothing
  });
  it('checks syrup against the sap in litres and tap height in centimetres', () => {
    setUnits('metric');
    const syrup = validateSyrup('1.9', 5);
    expect(syrup.ok && syrup.syrup).toBeCloseTo(0.502, 2);
    expect(validateSyrup('20', 5).ok).toBe(false); // 20 L is more than 5 gal of sap
    expect(validateTapDetail({ heightIn: '91.4' })).toMatchObject({ ok: true, detail: { heightIn: 36 } });
    const tall = validateTapDetail({ heightIn: '400' });
    expect(!tall.ok && tall.message).toContain('centimetres');
    expect(validateTapDetail({ sapGal: '3.79' })).toMatchObject({ ok: true, detail: { sapGal: 1 } });
  });
  it('never returns finer than hundredths of a gallon, which is all the database rules accept', () => {
    setUnits('metric');
    for (const l of ['10', '19', '9.46', '7570', '0.07', '123.45', '3.33']) {
      const g = validateTankLog({ kind: 'collect', gallons: l, role: 'owner' });
      if (g.ok) expect(Math.abs((g.gallons! * 100) - Math.round(g.gallons! * 100))).toBeLessThan(1e-9);
      const s = validateSyrup(l, 100000);
      if (s.ok) expect(Math.abs(s.syrup * 100 - Math.round(s.syrup * 100))).toBeLessThan(1e-9);
      const d = validateTapDetail({ sapGal: l });
      if (d.ok && d.detail.sapGal !== undefined) expect(Math.abs(d.detail.sapGal * 100 - Math.round(d.detail.sapGal * 100))).toBeLessThan(1e-9);
    }
    expect(validateTapDetail({ heightIn: '0.1' }).ok).toBe(false); // too small to be a height, not stored as 0
  });
  it('is unchanged in imperial', () => {
    expect(validateTankLog({ kind: 'collect', gallons: '2001', role: 'owner' })).toEqual({ ok: false, message: "Gallons can't be more than 2000." });
  });
});
