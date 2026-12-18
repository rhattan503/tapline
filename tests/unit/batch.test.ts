import { describe, it, expect } from 'vitest';
import { planBatch, batchWords, fits, isBatchAction, MAX_BATCH } from '../../src/domain/batch';
import type { TreeStatus } from '../../src/domain/types';

const status: Record<string, TreeStatus> = { a: 'untapped', b: 'tapped', c: 'paused', d: 'removed' };

describe('planBatch', () => {
  it('taps untapped trees only', () => {
    expect(planBatch('tap', ['a', 'b', 'c', 'd'], status)).toEqual({ apply: ['a'], skipped: 3 });
  });
  it('pauses only tapped trees and resumes only paused ones', () => {
    expect(planBatch('pause', ['a', 'b', 'c'], status).apply).toEqual(['b']);
    expect(planBatch('resume', ['a', 'b', 'c'], status).apply).toEqual(['c']);
  });
  it('never touches a removed tree', () => {
    for (const a of ['tap', 'pause', 'resume'] as const) expect(fits(a, 'removed')).toBe(false);
  });
  it('counts a repeated id once and ignores unknown ids', () => {
    expect(planBatch('tap', ['a', 'a', 'zzz'], status)).toEqual({ apply: ['a'], skipped: 0 });
  });
  it('caps one batch', () => {
    const many = Object.fromEntries(Array.from({ length: MAX_BATCH + 20 }, (_, i) => [`t${i}`, 'untapped' as TreeStatus]));
    expect(planBatch('tap', Object.keys(many), many).apply).toHaveLength(MAX_BATCH);
  });
  it('knows its own actions, and remove is not one', () => {
    expect(isBatchAction('tap')).toBe(true);
    expect(isBatchAction('remove')).toBe(false);
  });
});
describe('batchWords', () => {
  it('says what happened in words', () => {
    expect(batchWords('tap', 12, 2, 0)).toBe('Tapped 12 trees. Left 2 alone (not a fit for this step).');
    expect(batchWords('tap', 1, 0, 0)).toBe('Tapped 1 tree.');
    expect(batchWords('pause', 0, 3, 0)).toContain('Nothing to do');
    expect(batchWords('tap', 3, 0, 2)).toContain('2 not saved');
  });
});
