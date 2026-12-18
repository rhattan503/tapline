// Batch edit of trees. Guarantee: pure; says which of the chosen trees an action fits, so a batch never writes a
// step the tree's own buttons would not offer, and describes the result in words. Removing is not here on purpose:
// it is final, so it stays one tree at a time with its own note. Copyright (c) Brass & Ember.
import type { TreeStatus } from './types';

export type BatchAction = 'tap' | 'pause' | 'resume';
export const BATCH_ACTIONS: BatchAction[] = ['tap', 'pause', 'resume'];
/** Most trees in one batch: one tap is one saved entry, and the sugarbush has about forty. */
export const MAX_BATCH = 100;

const FITS: Record<BatchAction, TreeStatus[]> = { tap: ['untapped'], pause: ['tapped'], resume: ['paused'] };
const NAMES: Record<BatchAction, string> = { tap: 'Tapped', pause: 'Paused', resume: 'Resumed' };

export function isBatchAction(s: string): s is BatchAction { return (BATCH_ACTIONS as string[]).includes(s); }
export const fits = (a: BatchAction, status: TreeStatus): boolean => FITS[a].includes(status);

/** Which chosen trees the action applies to, and how many it leaves alone. Unknown ids are ignored. */
export function planBatch(a: BatchAction, ids: string[], status: Record<string, TreeStatus>): { apply: string[]; skipped: number } {
  const apply: string[] = [];
  let skipped = 0;
  for (const id of new Set(ids)) {
    if (!(id in status)) continue;
    if (fits(a, status[id]!) && apply.length < MAX_BATCH) apply.push(id); else skipped++;
  }
  return { apply, skipped };
}

export function batchWords(a: BatchAction, done: number, skipped: number, failed: number): string {
  if (done === 0 && failed === 0) return `Nothing to do: none of those trees can be ${NAMES[a].toLowerCase()} right now.`;
  const base = `${NAMES[a]} ${done} tree${done === 1 ? '' : 's'}.`;
  const left = skipped ? ` Left ${skipped} alone (not a fit for this step).` : '';
  const bad = failed ? ` ${failed} not saved: try those again.` : '';
  return base + left + bad;
}
