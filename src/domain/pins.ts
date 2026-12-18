// Photos on the map's pins. Guarantee: pure; works from the tree events already loaded (each event lists its photo ids),
// so deciding a badge or a thumbnail never reads a photo. Copyright (c) Brass & Ember.
import type { TreeEvent } from './types';

type Ev = Pick<TreeEvent, 'treeId' | 'at' | 'photoIds'>;

/** The trees that have at least one photo, for the small camera badge. */
export function treesWithPhotos(events: readonly Ev[]): string[] {
  const out = new Set<string>();
  for (const e of events) if (e.photoIds?.length) out.add(e.treeId);
  return [...out];
}

/** The id of a tree's newest photo (the first photo of its newest event that has one), or undefined. */
export function latestPhotoId(events: readonly Ev[], treeId: string): string | undefined {
  let best: Ev | undefined;
  for (const e of events) if (e.treeId === treeId && e.photoIds?.length && (!best || e.at > best.at)) best = e;
  return best?.photoIds?.[0];
}
