// Size note for a tree, from the inches written in its Gaia name ("Bigleaf 30”"). Guarantee: pure; says nothing when
// the name does not give one clear tree, because a wrong note is worse than none. The limits are for bigleaf maple:
// OSU Extension (EM 9163) calls trees 4 to 18 in across the best to tap, and WSU Extension says wait until 7 to 8 in.
// It never suggests a number of taps: no source gives one for big old bigleaf maples. Copyright (c) Brass & Ember.
export type SizeLevel = 'small' | 'good' | 'large';
export interface SizeNote { inches: number[]; level: SizeLevel }

export function sizeNote(name: string): SizeNote | null {
  // "20” x3" and "4 trees" put several trees on one pin: which size goes with which is not clear.
  if (/\bx\s?\d/i.test(name) || /\b\d+\s*trees\b/i.test(name)) return null;
  const inches = [...name.matchAll(/(\d+(?:\.\d+)?)\s*(?:”|″|"|''|\binch(?:es)?\b|\bin\b)/gi)].map((m) => Number(m[1]));
  if (!inches.length || inches.some((n) => !Number.isFinite(n) || n <= 0 || n > 120)) return null;
  const biggest = Math.max(...inches);
  return { inches, level: biggest < 7 ? 'small' : biggest <= 18 ? 'good' : 'large' };
}

export function sizeWords(n: SizeNote): string {
  const sizes = n.inches.map((i) => `${i} in`).join(' and ');
  if (n.level === 'small') return `${sizes} across. Guides say wait until a bigleaf maple is 7 to 8 in.`;
  if (n.level === 'good') return `${sizes} across. A good size to tap (Oregon State: 18 in or less is best).`;
  return `${sizes} across. Bigger than Oregon State's best range (18 in), and old bark is harder to tap. You decide the taps.`;
}
