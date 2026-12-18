import { describe, expect, it } from 'vitest';
import { seasonOf } from '../../src/domain/season';

describe('seasonOf', () => {
  it('runs July to June in Pacific time', () => {
    expect(seasonOf(Date.parse('2026-12-16T12:00:00Z'))).toBe('2026-27');
    expect(seasonOf(Date.parse('2027-03-01T12:00:00Z'))).toBe('2026-27');
    expect(seasonOf(Date.parse('2027-07-01T06:59:00Z'))).toBe('2026-27'); // still June 30 in Oregon
    expect(seasonOf(Date.parse('2027-07-01T07:00:00Z'))).toBe('2027-28');
    expect(seasonOf(Date.parse('2099-09-01T12:00:00Z'))).toBe('2099-00');
  });
});
