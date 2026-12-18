import { describe, it, expect } from 'vitest';
import { photoImportSummary } from '../../src/domain/importReport';

const base = { attached: 0, trees: 0, noGps: 0, farFromTree: 0, duplicate: 0, failed: 0 };

describe('photoImportSummary', () => {
  it('says only what happened when everything was attached', () => {
    expect(photoImportSummary({ ...base, attached: 3, trees: 2 })).toBe('Attached 3 photos to 2 trees.');
    expect(photoImportSummary({ ...base, attached: 1, trees: 1 })).toBe('Attached 1 photo to 1 tree.');
  });
  it('states every count: attached, skipped with each reason, and failed', () => {
    const t = photoImportSummary({ ...base, attached: 5, trees: 3, noGps: 2, farFromTree: 1, duplicate: 4, notPhotos: 3, tooLarge: 1, failed: 1, unreadable: 2 });
    expect(t).toBe('Attached 5 photos to 3 trees. Skipped 11: 2 had no GPS position, 1 was not within 25 m of a tree, 4 were already attached, 3 files were not a JPEG photo, 1 was over 40 MB. 3 photos could not be read or saved.');
  });
  it('says a clear zero when nothing was attached', () => {
    expect(photoImportSummary({ ...base, farFromTree: 2 })).toBe('Attached 0 photos to 0 trees. Skipped 2: 2 were not within 25 m of a tree.');
  });
  it('counts a damaged zip entry as failed, not skipped', () => {
    expect(photoImportSummary({ ...base, attached: 1, trees: 1, unreadable: 1 })).toBe('Attached 1 photo to 1 tree. 1 photo could not be read or saved.');
  });
});
