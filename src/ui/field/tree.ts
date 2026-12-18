// Tree sheet markup. Guarantee: pure string output, everything escaped, status in words,
// only the actions that fit the tree's status, experts may check, note, flag and measure, never change a tap. Copyright (c) Brass & Ember.
import { heightWords } from '../../domain/units';
import { tapsForTree } from '../../domain/calc';
import type { Role, Tree, TreeStatus } from '../../domain/types';
import { sizeNote, sizeWords } from '../../domain/taps';
import { lead, type IconName } from '../icons';
import { bearingWords, distanceWords, nearestTo, type Here } from '../../domain/geo';

export interface TreeSheetState {
  tree: Tree; status: TreeStatus; role: Role; lastAt?: number; now: number;
  /** Photos from this tree's visits, newest first; `src` is missing until the picture has loaded. */
  photos?: { id: string; at: number; src?: string }[];
  /** Where this phone is, to say how far this tree is. */
  here?: Here;
}

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const STATUS_WORDS: Record<TreeStatus, string> = {
  untapped: 'Not tapped yet', tapped: 'Tapped', paused: 'Paused', removed: 'Removed',
};

const ACTION_ICON: Record<string, IconName> = {
  'tree-tap': 'drop', 'tree-check': 'check', 'tree-pause': 'pause', 'tree-resume': 'drop', 'tree-remove': 'trash',
  'tree-note': 'note', 'tree-problem': 'flag', 'tree-measure': 'ruler',
};

const BY_STATUS: Record<TreeStatus, [string, string][]> = {
  untapped: [['tree-tap', 'Mark tapped']],
  tapped: [['tree-check', 'Checked, all good'], ['tree-pause', 'Pause tap'], ['tree-remove', 'Remove tap']],
  paused: [['tree-resume', 'Start again'], ['tree-remove', 'Remove tap']],
  removed: [],
};
const MORE: [string, string][] = [['tree-note', 'Add a note'], ['tree-problem', 'Report a problem']];
const EXPERT: [string, string][] = [['tree-check', 'Checked, all good'], ...MORE, ['tree-measure', 'Record a measurement']];

function ago(at: number, now: number): string {
  const mins = Math.max(0, Math.round((now - at) / 60_000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
  return `${Math.round(hrs / 24)} days ago`;
}

export function renderTreeSheet(s: TreeSheetState): string {
  const writes = s.role === 'owner' || s.role === 'operator';
  let list: [string, string][];
  if (s.status === 'removed') list = [MORE[0]!];
  else if (!writes) list = EXPERT;
  else list = [...BY_STATUS[s.status], ...MORE];
  const buttons = list.map(([a, l]) => `<button class="btn btn-field" data-action="${a}">${ACTION_ICON[a] ? lead(ACTION_ICON[a]!) : ''}${l}</button>`).join('');
  const last = s.lastAt === undefined ? 'No visits yet' : `Last visit ${ago(s.lastAt, s.now)}`;
  const size = s.tree.tapPlan === 'no' ? null : sizeNote(s.tree.name);
  const sizeLine = size ? `<p class="tree-size">${lead('ruler')}${esc(sizeWords(size))}</p>` : '';
  const taps = s.tree.dbhIn ? tapsForTree(s.tree.dbhIn, 'good') : undefined;
  const trunk = s.tree.kind !== 'tree' ? '' : `<form class="trunk-form" data-form="trunk" data-key="${esc(s.tree.id)}" novalidate>`
    + (s.tree.dbhIn ? `<p class="tree-size">${lead('ruler')}Trunk ${Number(s.tree.dbhIn)} in across. ${esc(taps!.why)}</p>` : '')
    + (writes ? `<label><span class="lbl">${lead('ruler')}Trunk width, inches</span><input name="dbh" inputmode="decimal" autocomplete="off" value="${s.tree.dbhIn === undefined ? '' : Number(s.tree.dbhIn)}"></label>`
      + '<button type="submit" class="btn btn-quiet">Save trunk width</button>' : '') + '</form>';
  const away = s.here ? `<p class="tree-away">${lead('pin')}${distanceWords(nearestTo(s.here, [s.tree])!.m)} ${bearingWords(s.here, s.tree)} of you</p>` : '';
  const notes = s.tree.notes ? `<p class="tree-notes">${lead('note')}${esc(s.tree.notes)}</p>` : '';
  const photos = s.photos?.length
    ? `<div class="tree-photos">${s.photos.map((p) => p.src
      ? `<button type="button" class="photo-open" data-photo-full aria-label="Open the photo full screen"><img src="${esc(p.src)}" alt="Photo of ${esc(s.tree.name.trim() || 'this tree')} from ${esc(new Date(p.at).toISOString().slice(0, 10))}" loading="lazy"></button>`
      : '<p class="soft">Loading photo…</p>').join('')}</div>`
      + `<p class="soft photo-place">Photos stay with this tree, at ${s.tree.lat.toFixed(5)}, ${s.tree.lon.toFixed(5)}${s.tree.eleM !== undefined ? `, about ${heightWords(s.tree.eleM)} up` : ''}. <a href="#/map">See it on the map</a></p>`
    : '';
  return `<section class="tree-sheet"><h2>${esc(s.tree.name.trim() || 'Unnamed tree')}</h2><p class="tree-species">${lead('tree')}${esc(s.tree.species)}</p>`
    + `<p class="tree-status tree-status-${s.status}">${STATUS_WORDS[s.status]}</p><p class="tree-last">${lead('clock')}${last}</p>${away}${sizeLine}${trunk}${notes}${photos}`
    + `<div class="tree-actions">${buttons}</div></section>`;
}
