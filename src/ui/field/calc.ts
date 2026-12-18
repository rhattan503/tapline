// Calculators screen. Guarantee: pure string output, everything escaped, every result in words with its unit,
// nothing saved or sent. Results are painted in place as a person types (paintCalc), so the page never re-renders.
// Copyright (c) Brass & Ember.
import { GAL, isMetric, typedWidthToInches, volWords, widthUnit } from '../../domain/units';
import { brixToBaume, cToF, finishTemp, fToC, GAL_TO_L, reverseOsmosis, sapPerSyrup, seasonEstimate, WSU_RULE, tapsForTree, type Health } from '../../domain/calc';

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const BAD = '<p class="soft">Fill in every box with a number to see the answer.</p>';
const row = (k: string, v: string): string => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`;
const list = (rows: string[]): string => `<dl class="calc-list">${rows.join('')}</dl>`;
const n1 = (n: number): string => String(Math.round(n * 10) / 10);
// Boxes are typed in the unit in use; the formulas work in gallons, inches and °F. Anything not a number stays as typed so the
// formula still refuses it.
const num = (t: string | undefined): number => (t?.trim() ? Number(t) : NaN);
const conv = (t: string | undefined, f: (n: number) => number): string => (Number.isFinite(num(t)) ? String(f(num(t))) : (t ?? ''));
const toGal = (t: string | undefined): string => conv(t, (n) => (isMetric() ? n / GAL : n));
const toInches = (t: string | undefined): string => conv(t, (n) => (isMetric() ? Math.round(typedWidthToInches(n) * 10) / 10 : n));
const toF = (t: string | undefined): string => conv(t, (n) => (isMetric() ? cToF(n) : n));
const FLOZ_PER_GAL = 128, ML_PER_FLOZ = 29.5735;
const sapUnit = (): string => (isMetric() ? 'L' : 'gal');
const oneUnit = (): string => (isMetric() ? 'litre' : 'gallon');

export type CalcKind = 'season' | 'ratio' | 'taps' | 'finish' | 'convert' | 'ro';
export type CalcValues = Record<string, string>;

/** The answer for one calculator, as markup. Same function builds the first screen and every repaint. */
export function calcAnswer(kind: CalcKind, v: CalcValues): string {
  switch (kind) {
    case 'season': {
      const r = seasonEstimate(v.taps, toGal(v.gpt), v.brix);
      return r ? list([row('Sap', volWords(r.sapGal)), row('Syrup', volWords(r.syrupGal)), row(`Sap for one ${oneUnit()} of syrup`, `${r.ratio} ${sapUnit()}`), row('Half-pint (8 oz) bottles', String(r.bottles8oz))]) : BAD;
    }
    case 'ratio': {
      const b = Number(v.brix);
      const a = v.brix?.trim() ? sapPerSyrup(b) : null, c = v.brix?.trim() ? sapPerSyrup(b, WSU_RULE) : null;
      return a && c ? list([row('Rule of 86', `${n1(a)} ${sapUnit()} of sap for 1 ${sapUnit()} of syrup`), row('Washington State rule (88.2)', `${n1(c)} ${sapUnit()} of sap for 1 ${sapUnit()} of syrup`)]) : BAD;
    }
    case 'taps': {
      const r = tapsForTree(toInches(v.dbh), (v.health as Health) || 'good');
      return r ? list([row('Taps', String(r.taps))]) + `<p class="soft">${esc(r.why)}</p>` : BAD;
    }
    case 'finish': {
      const t = finishTemp(toF(v.water));
      return t ? list([row('Syrup is done at', isMetric() ? `${n1(fToC(t))}°C` : `${t}°F`), row(isMetric() ? 'In Fahrenheit' : 'In Celsius', isMetric() ? `${t}°F` : `${n1(fToC(t))}°C`)]) + '<p class="soft">Water boils at a different temperature as the weather changes, so check it each day before you boil.</p>' : BAD;
    }
    case 'convert': {
      const rows: string[] = [];
      const vol = num(v.vol), gal = isMetric() ? vol / GAL : vol, f = v.f?.trim() ? Number(v.f) : NaN, b = brixToBaume(v.brix);
      if (Number.isFinite(gal) && gal >= 0) {
        const fl = gal * FLOZ_PER_GAL;
        rows.push(row(`${v.vol} ${sapUnit()}`, isMetric() ? `${n1(gal)} gal, ${n1(fl)} fl oz` : `${n1(gal * GAL_TO_L)} L, ${n1(fl)} fl oz`));
        rows.push(row(`${v.vol} ${sapUnit()} in millilitres`, `${Math.round(fl * ML_PER_FLOZ).toLocaleString('en-US')} mL`));
      }
      const oz = num(v.floz);
      if (Number.isFinite(oz) && oz >= 0) rows.push(row(`${v.floz} fl oz`, `${Math.round(oz * ML_PER_FLOZ).toLocaleString('en-US')} mL, ${Math.round((oz / FLOZ_PER_GAL) * 1000) / 1000} gal, ${Math.round((oz / FLOZ_PER_GAL) * GAL_TO_L * 100) / 100} L`));
      if (Number.isFinite(f)) rows.push(row(`${v.f}°F`, `${n1(fToC(f))}°C`), row(`${v.f}°C`, `${n1(cToF(f))}°F`));
      if (b) rows.push(row(`${v.brix} Brix`, `${b.baume} Baumé, specific gravity ${b.sg}`));
      return rows.length ? list(rows) : BAD;
    }
    case 'ro': {
      const r = reverseOsmosis(toGal(v.sap), v.sapBrix, v.concBrix);
      return r ? list([row('Left to boil', volWords(r.concentrateGal)), row('Water taken out', volWords(r.waterRemovedGal)), row('Less to boil', `${r.savedPct}%`), row('Syrup from this sap', volWords(r.syrupGal))]) : '<p class="soft">Fill in every box. The finished concentrate must be sweeter than the sap.</p>';
    }
  }
}

function field(name: string, label: string, value: string, unit = '', attrs = 'inputmode="decimal"'): string {
  return `<label class="calc-field"><span>${esc(label)}${unit ? ` <small>${esc(unit)}</small>` : ''}</span><input name="${name}" value="${esc(value)}" ${attrs} autocomplete="off"></label>`;
}

function card(kind: CalcKind, title: string, hint: string, fields: string, v: CalcValues, open = false): string {
  return `<details class="calc-card"${open ? ' open' : ''}><summary><span>${esc(title)}</span><small>${esc(hint)}</small></summary>`
    + `<form class="calc-form" data-calc="${kind}">${fields}</form>`
    + `<div class="calc-out" data-calc-out="${kind}" aria-live="polite">${calcAnswer(kind, v)}</div></details>`;
}

// Starting values, in the unit in use (the same real amounts either way).
const defaults = () => ({
  season: { taps: '100', gpt: isMetric() ? '19' : '5', brix: '1.3' }, ratio: { brix: '1.3' }, taps: { dbh: isMetric() ? '36' : '14', health: 'good' },
  finish: { water: isMetric() ? '100' : '212' }, convert: { vol: isMetric() ? '19' : '5', floz: '8', f: '32', brix: '66' },
  ro: { sap: isMetric() ? '380' : '100', sapBrix: '1.3', concBrix: '8' },
} as const);

export function renderCalc(): string {
  const D = defaults();
  return `<section class="calc"><p class="eyebrow">Calculators</p><h1>Calculators</h1>`
    + '<p class="soft">Set up for Pacific Northwest bigleaf maple, whose sap is thinner than the sugar maple most books are written for. Nothing here is saved. Your own readings from the Tank and Numbers tabs are the real answer.</p>'
    + card('convert', 'Conversions', 'Volume, fluid ounces, degrees, Brix', field('vol', isMetric() ? 'Litres' : 'Gallons', D.convert.vol) + field('floz', 'Fluid ounces (US)', D.convert.floz) + field('f', 'Degrees', D.convert.f) + field('brix', 'Brix', D.convert.brix), D.convert)
    + card('ro', 'Reverse osmosis', 'Water taken out first', field('sap', 'Sap', D.ro.sap, sapUnit()) + field('sapBrix', 'Sap sweetness', D.ro.sapBrix, 'Brix') + field('concBrix', 'Concentrate sweetness', D.ro.concBrix, 'Brix'), D.ro)
    + card('ratio', 'Sap to syrup', 'Rule of 86', field('brix', 'Sap sweetness', D.ratio.brix, 'Brix'), D.ratio)
    + card('season', 'Season estimate', 'Taps to bottles', field('taps', 'Taps', D.season.taps) + field('gpt', 'Sap per tap', D.season.gpt, sapUnit()) + field('brix', 'Sap sweetness', D.season.brix, 'Brix'), D.season, true)
    + card('taps', 'Taps for a tree', 'By trunk width', field('dbh', 'Trunk width at chest height', D.taps.dbh, widthUnit())
      + '<label class="calc-field"><span>Health</span><select name="health"><option value="good">Good</option><option value="fair">Fair</option><option value="poor">Poor</option></select></label>', D.taps)
    + card('finish', 'When syrup is done', 'Boiling point today', field('water', 'Water boils at', D.finish.water, isMetric() ? '°C' : '°F'), D.finish)
    + '<section class="calc-sources"><h2>Where the numbers come from</h2><ul class="soft">'
    + '<li>Sap sweetness: bigleaf averages 1.0 to 1.5 Brix (Oregon State Extension EM 9163). A Washington study averaged 1.3, from 0.7 to 1.9.</li>'
    + '<li>Sap per tap: 3 to 6 gallons a season in the U.S. Forest Service bigleaf trials, with single taps up to 16.9. Vacuum tubing gets more.</li>'
    + '<li>Sap for one gallon of syrup: 60 to 90 gallons (Washington State Extension). 80 gallons at 1 Brix, 40 at 2 (Oregon State).</li>'
    + '<li>Tap trees from about 7 to 8 inches across (Washington State). Oregon State finds trees up to 18 inches best. No bigleaf table of taps by size has been published, so Tapline uses the usual sugar maple steps from that start. Multi-stem clumps over 12 inches can give two to three times more sap per tap.</li>'
    + '<li>Syrup is done 7°F above boiling water, about 66.8 Brix (Oregon State).</li></ul></section></section>';
}

/** Repaint one calculator's answer from its form. Returns false when the form is not on screen. */
export function paintCalc(form: HTMLFormElement): boolean {
  const kind = form.dataset.calc as CalcKind | undefined;
  const out = form.parentElement?.querySelector<HTMLElement>('[data-calc-out]');
  if (!kind || !out) return false;
  const v: CalcValues = {};
  for (const el of Array.from(form.elements) as (HTMLInputElement | HTMLSelectElement)[]) if (el.name) v[el.name] = el.value;
  out.innerHTML = calcAnswer(kind, v);
  return true;
}
