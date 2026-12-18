// Which sugaring season a moment belongs to. Guarantee: pure; a season runs July to June, Pacific time.
// Copyright (c) Brass & Ember.
const monthFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit' });

/** "2026-27" for any time from July 2026 through June 2027. */
export function seasonOf(ms: number): string {
  const [y = 0, m = 0] = monthFmt.format(new Date(ms)).split('-').map(Number);
  const start = m >= 7 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}
