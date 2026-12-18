// The one-line summary after photos are attached. Guarantee: pure; every photo picked is counted exactly once,
// as attached, skipped (with its reason) or failed, and the line says each count that is not zero. Copyright (c) Brass & Ember.

/** Files the zip reader left out before any photo was tried, by reason. */
export interface ZipLeftOut { notPhotos?: number; tooLarge?: number; unreadable?: number }

export interface PhotoCounts extends ZipLeftOut {
  attached: number; trees: number;
  noGps: number; farFromTree: number; duplicate: number; failed: number;
}

const n = (k: number, one: string, many: string): string => `${k} ${k === 1 ? one : many}`;

export function photoImportSummary(c: PhotoCounts, limitMb = 40): string {
  const head = `Attached ${n(c.attached, 'photo', 'photos')} to ${n(c.trees, 'tree', 'trees')}.`;
  const why = [
    c.noGps && `${c.noGps} had no GPS position`,
    c.farFromTree && `${c.farFromTree} ${c.farFromTree === 1 ? 'was' : 'were'} not within 25 m of a tree`,
    c.duplicate && `${c.duplicate} ${c.duplicate === 1 ? 'was' : 'were'} already attached`,
    c.notPhotos && `${c.notPhotos} ${c.notPhotos === 1 ? 'file was' : 'files were'} not a JPEG photo`,
    c.tooLarge && `${c.tooLarge} ${c.tooLarge === 1 ? 'was' : 'were'} over ${limitMb} MB`,
  ].filter(Boolean) as string[];
  const skipped = (c.noGps || 0) + (c.farFromTree || 0) + (c.duplicate || 0) + (c.notPhotos || 0) + (c.tooLarge || 0);
  const failedAll = (c.failed || 0) + (c.unreadable || 0);
  const out = [head];
  if (skipped) out.push(`Skipped ${skipped}: ${why.join(', ')}.`);
  if (failedAll) out.push(`${n(failedAll, 'photo', 'photos')} could not be read or saved.`);
  return out.join(' ');
}
