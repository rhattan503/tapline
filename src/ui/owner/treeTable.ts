// Tree table for the owner view. Guarantee: pure functions, no I/O; names are escaped; input lists are never changed.
// Copyright (c) Brass & Ember.
import type { Tree, TreeStatus, TapPlan } from '../../domain/types';

export interface TreeRow { tree: Tree; status: TreeStatus }
export interface RowFilter { query?: string; plan?: TapPlan; status?: TreeStatus }
export type SortKey = 'name' | 'ele' | 'plan' | 'status';

const STATUS_WORDS: Record<TreeStatus, string> = {
  untapped: 'Not tapped yet', tapped: 'Tapped', paused: 'Paused', removed: 'Removed',
};
const PLAN_WORDS: Record<TapPlan, string> = { yes: 'Yes', maybe: 'Maybe', no: 'No' };
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function filterRows(rows: TreeRow[], f: RowFilter): TreeRow[] {
  const q = f.query?.trim().toLowerCase() ?? '';
  return rows.filter((r) =>
    (!q || r.tree.name.toLowerCase().includes(q)) &&
    (!f.plan || r.tree.tapPlan === f.plan) &&
    (!f.status || r.status === f.status));
}

export function sortRows(rows: TreeRow[], key: SortKey, dir: 'asc' | 'desc'): TreeRow[] {
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (key === 'ele') {
      const x = a.tree.eleM, y = b.tree.eleM;
      if (x === undefined || y === undefined) return x === y ? 0 : x === undefined ? 1 : -1; // missing always last
      return sign * (x - y);
    }
    const va = key === 'name' ? a.tree.name : key === 'plan' ? a.tree.tapPlan : a.status;
    const vb = key === 'name' ? b.tree.name : key === 'plan' ? b.tree.tapPlan : b.status;
    return sign * collator.compare(va, vb);
  });
}

// ---- Desktop grid: sortable columns and a detail panel beside the table (wide layout only; CSS hides it elsewhere).
export interface GridState {
  trees: Tree[]; status: Record<string, TreeStatus>; lastVisit: Record<string, number>; now: number;
  sort: SortKey; dir: 'asc' | 'desc'; peek?: string;
}
const COLS: [SortKey, string][] = [['name', 'Tree'], ['plan', 'Plan'], ['status', 'Status'], ['ele', 'Elevation']];

function sinceWords(at: number | undefined, now: number): string {
  if (at === undefined) return 'No visits yet';
  const days = Math.floor(Math.max(0, now - at) / 86_400_000);
  return days < 1 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`;
}

export function renderTreeGrid(s: GridState): string {
  const sites = s.trees.filter((t) => t.kind === 'tree');
  if (!sites.length) return '';
  const rows = sortRows(sites.map((tree) => ({ tree, status: s.status[tree.id] ?? 'untapped' })), s.sort, s.dir);
  const head = COLS.map(([k, label]) => {
    const on = s.sort === k;
    const aria = on ? (s.dir === 'asc' ? 'ascending' : 'descending') : 'none';
    return `<th scope="col" aria-sort="${aria}"><button type="button" class="th-sort" data-action="tree-sort" data-value="${k}">${label}<span aria-hidden="true">${on ? (s.dir === 'asc' ? ' ▲' : ' ▼') : ''}</span></button></th>`;
  }).join('') + '<th scope="col">Last visit</th>';
  const body = rows.map((r) => {
    const t = r.tree;
    const words = STATUS_WORDS[r.status];
    const on = s.peek === t.id;
    return `<tr data-id="${escapeHtml(t.id)}" data-status="${r.status}" data-plan="${t.tapPlan}" data-search="${escapeHtml(`${t.name} ${t.species} ${words}`.toLowerCase())}"${on ? ' class="is-peek"' : ''}>`
      + `<th scope="row"><button type="button" class="row-pick" data-action="tree-peek" data-value="${escapeHtml(t.id)}" aria-pressed="${on}">${escapeHtml(t.name.trim() || 'Unnamed tree')}</button></th>`
      + `<td>${PLAN_WORDS[t.tapPlan]}</td><td><span class="dot dot-${r.status}" aria-hidden="true"></span> ${words}</td>`
      + `<td>${t.eleM === undefined ? '' : Math.round(t.eleM) + ' m'}</td><td>${sinceWords(s.lastVisit[t.id], s.now)}</td></tr>`;
  }).join('');
  const peeked = s.peek ? rows.find((r) => r.tree.id === s.peek) : undefined;
  return `<div class="tree-desk"><div class="desk-table"><table class="tree-grid"><caption class="visually-hidden">Trees, sorted by ${COLS.find(([k]) => k === s.sort)![1]}</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`
    + `<aside class="desk-panel" aria-label="Tree details">${peeked ? renderPeek(peeked, s) : '<p class="note">Pick a tree to see its details here.</p>'}${peeked ? `<p class="visually-hidden" data-announce>Showing ${escapeHtml(peeked.tree.name.trim() || 'Unnamed tree')}</p>` : ''}</aside></div>`;
}

/** The tap plan filter (what is intended, beside the chips for what is done): one small list, so the filters stay on one row. */
export function renderPlanFilter(trees: Tree[]): string {
  const sites = trees.filter((t) => t.kind === 'tree');
  const options = (['all', 'yes', 'maybe', 'no'] as const).map((p) =>
    `<option value="${p}">${p === 'all' ? 'Any' : PLAN_WORDS[p]} (${p === 'all' ? sites.length : sites.filter((t) => t.tapPlan === p).length})</option>`).join('');
  return `<label class="plan-filter">Tap plan <select data-plan-filter>${options}</select></label>`;
}

function renderPeek(r: TreeRow, s: GridState): string {
  const t = r.tree;
  const line = (k: string, v: string): string => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  return `<h3>${escapeHtml(t.name.trim() || 'Unnamed tree')}</h3><dl class="peek">`
    + line('Species', escapeHtml(t.species || 'Not recorded')) + line('Status', STATUS_WORDS[r.status]) + line('Tap plan', PLAN_WORDS[t.tapPlan])
    + line('Elevation', t.eleM === undefined ? 'Not recorded' : `${Math.round(t.eleM)} m`) + line('Last visit', sinceWords(s.lastVisit[t.id], s.now))
    + (t.notes ? line('Notes', escapeHtml(t.notes)) : '') + `</dl><a class="btn" href="#/tree/${encodeURIComponent(t.id)}">Open this tree</a>`;
}
