// Phone, tablet or desktop layout. Guarantee: pure; the choice is Auto, Phone, Tablet or Desktop, kept per device, and
// anything unreadable falls back to Auto. Copyright (c) Brass & Ember.
export type ViewPref = 'auto' | 'phone' | 'tablet' | 'desktop';
export type Layout = 'wide' | 'tablet' | 'narrow';
export const VIEW_KEY = 'tapline.view';
/** Screens at least this wide get the desktop layout when the choice is Auto. */
export const WIDE_QUERY = '(min-width: 900px)';
/** Screens at least this wide (and under the desktop width) get the tablet layout when the choice is Auto. */
export const TABLET_QUERY = '(min-width: 640px)';
export const VIEWS: { pref: ViewPref; label: string }[] = [
  { pref: 'auto', label: 'Auto' }, { pref: 'phone', label: 'Phone' }, { pref: 'tablet', label: 'Tablet' }, { pref: 'desktop', label: 'Desktop' },
];

export const parseView = (v: string | null | undefined): ViewPref => (v === 'phone' || v === 'tablet' || v === 'desktop' ? v : 'auto');
export const resolveLayout = (pref: ViewPref, screenIsWide: boolean, screenIsTablet = false): Layout =>
  pref === 'desktop' ? 'wide' : pref === 'tablet' ? 'tablet' : pref === 'phone' ? 'narrow'
    : screenIsWide ? 'wide' : screenIsTablet ? 'tablet' : 'narrow';

export function renderViewPicker(pref: ViewPref): string {
  const buttons = VIEWS.map((v) =>
    `<button type="button" class="btn btn-quiet" data-action="view-${v.pref}" aria-pressed="${v.pref === pref}">${v.label}</button>`).join('');
  return `<div class="view-picker" role="group" aria-label="Screen layout"><p class="eyebrow">Layout on this device</p><div class="view-buttons">${buttons}</div></div>`;
}
