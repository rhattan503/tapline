// Light or dark colours. Guarantee: pure; the choice is Auto, Light or Dark, kept per device, and anything
// unreadable falls back to Auto, which follows the phone or computer. Copyright (c) Brass & Ember.
export type ThemePref = 'auto' | 'light' | 'dark';
export type Theme = 'light' | 'dark';
export const THEME_KEY = 'tapline.theme';
export const DARK_QUERY = '(prefers-color-scheme: dark)';
export const THEMES: { pref: ThemePref; label: string }[] = [
  { pref: 'auto', label: 'Auto' }, { pref: 'light', label: 'Light' }, { pref: 'dark', label: 'Dark' },
];

export const parseTheme = (v: string | null | undefined): ThemePref => (v === 'light' || v === 'dark' ? v : 'auto');
export const resolveTheme = (pref: ThemePref, systemIsDark: boolean): Theme =>
  pref === 'dark' ? 'dark' : pref === 'light' ? 'light' : systemIsDark ? 'dark' : 'light';
/** Colour of the phone's own address bar for each theme (the page and the dark page colour in theme.css). */
export const BAR_COLOR: Record<Theme, string> = { light: '#f6efe4', dark: '#1b1614' };

export function renderThemePicker(pref: ThemePref): string {
  const buttons = THEMES.map((t) =>
    `<button type="button" class="btn btn-quiet" data-action="theme-${t.pref}" aria-pressed="${t.pref === pref}">${t.label}</button>`).join('');
  return `<div class="view-picker" role="group" aria-label="Colours"><p class="eyebrow">Colours on this device</p><div class="view-buttons">${buttons}</div></div>`;
}
