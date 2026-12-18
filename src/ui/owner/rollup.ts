// Project rollup for the owner: every property under one project name. Guarantee: pure string output, all text escaped.
// Gallons are counted at the tank, so they are shown for the whole project, not split by property.
// Copyright (c) Brass & Ember.
import { lead } from '../icons';
import type { RollupRow } from '../../domain/geo';
import type { SeasonTotal } from '../../domain/seasonLog';
import { ownerFold } from './admin';
import { volWords } from '../../domain/units';

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function renderRollup(project: string, rows: RollupRow[], season?: SeasonTotal): string {
  if (!rows.length) return '';
  const sum = (k: 'trees' | 'tapped' | 'untapped' | 'paused'): number => rows.reduce((a, r) => a + r[k], 0);
  const line = (r: { name: string; trees: number; tapped: number; untapped: number; paused: number }, strong = false): string =>
    `<tr${strong ? ' class="rollup-total"' : ''}><th scope="row">${esc(r.name)}</th><td>${r.trees}</td><td>${r.tapped}</td><td>${r.untapped}</td><td>${r.paused}</td></tr>`;
  const body = rows.map((r) => line(r)).join('') + (rows.length > 1 ? line({ name: project || 'All properties', trees: sum('trees'), tapped: sum('tapped'), untapped: sum('untapped'), paused: sum('paused') }, true) : '');
  const gallons = season
    ? `<p class="soft">Season ${esc(season.season)}, whole project: ${volWords(season.collected)} of sap collected, ${volWords(season.syrupMade, 2)} of syrup made, ${volWords(season.bottled, 2)} bottled. Volumes are counted at the tank, so they are not split by property.</p>` : '';
  return ownerFold('chart', `${project || 'Project'} rollup`,
    `<div class="table-scroll" role="region" aria-label="Project rollup" tabindex="0"><table class="plain"><caption class="visually-hidden">Trees by property</caption><thead><tr><th scope="col">Property</th><th scope="col">Trees</th><th scope="col">Tapped</th><th scope="col">To tap</th><th scope="col">Paused</th></tr></thead><tbody>${body}</tbody></table></div>${gallons}`
    + (project ? '' : `<p class="soft">${lead('flag')}Name the project under Properties to title this rollup.</p>`), true);
}
