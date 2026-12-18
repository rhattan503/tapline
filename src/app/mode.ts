// Season mode. Guarantee: pure; the home screen leads with the job of the moment, Tapping, Collecting or Boiling.
// Auto follows the trees (Tapping while any are left, Collecting after); a pick is kept per device and anything
// unreadable falls back to Auto. Copyright (c) Brass & Ember.
export type ModePref = 'auto' | 'tapping' | 'collecting' | 'boiling';
export type Mode = 'tapping' | 'collecting' | 'boiling';
export const MODE_KEY = 'tapline.mode';
export const MODES: { pref: ModePref; label: string }[] = [
  { pref: 'auto', label: 'Auto' }, { pref: 'tapping', label: 'Tapping' },
  { pref: 'collecting', label: 'Collecting' }, { pref: 'boiling', label: 'Boiling' },
];

export const parseMode = (v: string | null | undefined): ModePref =>
  v === 'tapping' || v === 'collecting' || v === 'boiling' ? v : 'auto';
export const resolveMode = (pref: ModePref, treesLeft: number): Mode =>
  pref === 'auto' ? (treesLeft > 0 ? 'tapping' : 'collecting') : pref;
