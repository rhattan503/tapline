// Tree list markup. Guarantee: pure string output, everything escaped, status in words and shape,
// each row a whole-row link at least 56 px tall, not-yet-tapped trees first. Copyright (c) Brass & Ember.
import type { Tree, TreeStatus } from '../../domain/types';
import { renderTreeGrid, renderPlanFilter, type GridState } from '../owner/treeTable';
import { bearingWords, distanceWords, nearestTo, patchesOf, patchInfo, type Here, type PropertyRow } from '../../domain/geo';

export interface TreeListState {
  trees: Tree[]; status: Record<string, TreeStatus>;
  /** Choosing several trees to change at once. Experts only look, so they get no Select button. */
  select?: { on: boolean; picked: string[] }; canSelect?: boolean;
  /** Where this phone is: each row then says how far away the tree is and which way. */
  here?: Here;
  /** Property names the owner gave the patches of woods (House, Barn). */
  properties?: PropertyRow[];
  /** Wide screens: the sortable table and detail panel. */
  desk?: Pick<GridState, 'lastVisit' | 'now' | 'sort' | 'dir' | 'peek'>;
}

const WORDS: Record<TreeStatus, string> = { untapped: 'Not tapped yet', tapped: 'Tapped', paused: 'Paused', removed: 'Removed' };
const ORDER: Record<TreeStatus, number> = { untapped: 0, paused: 1, tapped: 2, removed: 3 };
const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** The search box and one line per tree, for a page of its own or for the home page. */
export function renderTreeRows(s: TreeListState): string {
  const sites = s.trees.filter((t) => t.kind === 'tree');
  if (!sites.length) return '<p class="note">No trees yet. Sign in as the owner and import your Gaia file under Admin.</p>';
  const st = (t: Tree): TreeStatus => s.status[t.id] ?? 'untapped';
  // Walking the woods with a fix: nearest first. Otherwise the ones still to tap come first.
  const far = (t: Tree): number => (s.here ? nearestTo(s.here, [t])!.m : 0);
  // Separate patches of woods get a heading each, unless nearest-first ordering is on.
  const patch = s.here ? {} : patchesOf(sites);
  const letters = [...new Set(Object.values(patch))].sort();
  const split = letters.length > 1;
  const called = new Map(patchInfo(sites, s.properties).map((p) => [p.letter, p.name]));
  const rows = [...sites]
    .sort((a, b) => (split ? (patch[a.id]! < patch[b.id]! ? -1 : patch[a.id]! > patch[b.id]! ? 1 : 0) : 0) || (s.here ? far(a) - far(b) : 0) || ORDER[st(a)] - ORDER[st(b)] || a.name.localeCompare(b.name, undefined, { numeric: true }))
    .map((t) => {
      const words = WORDS[st(t)];
            // Every row says its status in words next to the dot, so no one has to learn what an open dot means.
      const state = `<span class="tree-row-state tree-row-state-${st(t)}">${words}</span>`;
      const away = s.here ? `<span class="tree-row-away">${distanceWords(nearestTo(s.here, [t])!.m)} ${bearingWords(s.here, t)}</span>` : '';
      const name = `<span class="tree-row-name">${esc(t.name.trim() || 'Unnamed tree')}</span>${state}${away}`;
      const area = split ? ` data-area="${patch[t.id]}"` : '';
      const search = `${area.trim()} data-id="${esc(t.id)}" data-status="${st(t)}" data-plan="${t.tapPlan}" data-search="${esc(`${t.name} ${t.species} ${words}`.toLowerCase())}"`;
      if (s.select?.on) {
        const on = s.select.picked.includes(t.id);
        // A button with a state a screen reader announces; the box is drawn, and the word "selected" is there too.
        return `<li ${search}><button type="button" class="tree-row tree-pick" data-action="pick-tree" data-value="${esc(t.id)}" aria-pressed="${on}">`
          + `<span class="pick-box" aria-hidden="true">${on ? '✓' : ''}</span>${name}${on ? '<span class="visually-hidden">Selected</span>' : ''}</button></li>`;
      }
      return `<li ${search}><a class="tree-row" href="#/tree/${encodeURIComponent(t.id)}"><span class="dot dot-${st(t)}" aria-hidden="true"></span>${name}</a></li>`;
    });
  if (split) {
    // Heading before the first row of each patch.
    for (const l of [...letters].reverse()) {
      const at = rows.findIndex((r) => r.includes(`data-area="${l}"`));
      const n = sites.filter((t) => patch[t.id] === l).length;
      rows.splice(at, 0, `<li class="tree-area" data-area-head="${l}"><h3>${esc(called.get(l) || `Patch ${l}`)} <span>${n} tree${n === 1 ? '' : 's'}</span></h3></li>`);
    }
  }
  const count = (k: TreeStatus): number => sites.filter((t) => st(t) === k).length;
  const chips = ([['all', 'All', sites.length], ['untapped', 'Not tapped', count('untapped')], ['paused', 'Paused', count('paused')], ['tapped', 'Tapped', count('tapped')]] as const)
    .map(([k, label, n]) => `<button type="button" class="filter-chip" data-status-filter="${k}" aria-pressed="${k === 'all'}">${label} <span>${n}</span></button>`).join('');
  return '<label class="visually-hidden" for="tree-search">Search trees</label>'
    + '<input id="tree-search" class="tree-search" type="search" data-filter placeholder="Search by name or species" autocomplete="off">'
    + `<div class="filter-chips" role="group" aria-label="Show trees by status">${chips}${s.desk ? renderPlanFilter(s.trees) : ''}</div>`
    + `<ul class="tree-rows">${rows.join('')}</ul><p class="note" data-none hidden>No tree matches that.</p>`;
}

export function renderTreeList(s: TreeListState): string {
  const sites = s.trees.filter((t) => t.kind === 'tree');
  const tapped = sites.filter((t) => s.status[t.id] === 'tapped').length;
  const count = sites.length ? `<p class="soft">${tapped} of ${sites.length} tapped</p>` : '';
  // Walking with a fix, the list says how far each tree is, so the table (which cannot) stays out of the way.
  const desk = s.desk && !s.here ? s.desk : undefined;
  return `<section class="tree-list${desk ? ' has-desk' : ''}"><div class="tree-list-head"><h2>Find a tree</h2>${count}</div>${renderTreeRows(s)}${desk ? renderTreeGrid({ trees: s.trees, status: s.status, ...desk }) : ''}</section>`;
}

/** The bar that appears while choosing trees: how many, and the steps that fit. Sits above the tabs. */
export function renderBatchBar(s: TreeListState): string {
  if (!s.select?.on) return '';
  const n = s.select.picked.length;
  const count = n === 0 ? 'Tap trees to choose them' : `${n} tree${n === 1 ? '' : 's'} chosen`;
  const go = (action: string, label: string): string =>
    `<button type="button" class="btn" data-action="batch-${action}"${n === 0 ? ' disabled' : ''}>${label}</button>`;
  return `<div class="batch-bar" role="region" aria-label="Change several trees"><p class="batch-count" role="status">${count}</p>`
    + `<div class="batch-actions">${go('tap', 'Tapped')}${go('pause', 'Paused')}${go('resume', 'Resume')}</div>`
    + `<button type="button" class="batch-done" data-action="select-done">Done</button></div>`;
}

export function renderSelectButton(s: TreeListState): string {
  if (s.select?.on) {
    return '<span class="select-tools"><button type="button" class="btn btn-quiet" data-action="pick-shown">All shown</button>'
      + '<button type="button" class="btn btn-quiet" data-action="pick-clear">Clear</button></span>';
  }
  if (!s.canSelect) return '';
  return '<button type="button" class="btn btn-quiet" data-action="select-start">Change several</button>';
}
