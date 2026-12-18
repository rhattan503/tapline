// Export all data card. Guarantee: pure string output, dates in words, a copy is asked for every 30 days.
// Copyright (c) Brass & Ember.
import { lead } from '../icons';
import { pacificDate } from './dashboardModel';
import { ownerFold } from './admin';
import { REPORT_SECTIONS, type ReportSection } from '../../report/researchReport';

const DAY = 86_400_000;
export const EXPORT_EVERY_DAYS = 30;

export function exportDue(lastExportAt: number | undefined, now: number): boolean {
  return lastExportAt === undefined || now - lastExportAt >= EXPORT_EVERY_DAYS * DAY;
}

/** Which units the report and files are written in: the researchers' choice, not the screen's. */
const unitPick = (id: string, units: 'imperial' | 'metric'): string =>
  `<label for="${id}">Units</label><select id="${id}" name="units"><option value="imperial"${units === 'imperial' ? ' selected' : ''}>US units (gallons, °F, inches)</option><option value="metric"${units === 'metric' ? ' selected' : ''}>Metric (litres, °C, centimetres)</option></select>`;

/** Share with researchers: a report with sections the owner switches on or off, and five small files. No names, notes or photos. Owners and operators. */
export function renderResearchCard(chosen: { off?: ReadonlySet<string>; preparedFor?: string; units?: 'imperial' | 'metric' } = {}): string {
  const units = chosen.units ?? 'imperial';
  const box = (x: ReportSection): string =>
    `<label class="pick"><input type="checkbox" name="sec_${x.id}"${chosen.off?.has(x.id) ? '' : ' checked'}><span><strong>${x.title}</strong><span class="soft"> ${x.blurb}</span></span></label>`;
  const group = (g: ReportSection['group'], title: string): string =>
    `<fieldset class="pick-set"><legend>${title}</legend>${REPORT_SECTIONS.filter((x) => x.group === g).map(box).join('')}</fieldset>`;
  return ownerFold('report', 'Share with researchers',
    `<p class="soft">Oregon State and other teams are studying bigleaf maple sap, and little tree-level data exists. Make a report to send them, and choose what goes in it. It holds no names, notes or photos, and positions are rounded to about a kilometer. You decide who gets it.</p>` +
    `<form data-form="research-report" class="research-form">` +
    `<label for="research-for">Prepared for (optional)</label><input id="research-for" name="preparedFor" maxlength="80" autocomplete="off"${chosen.preparedFor ? ` value="${chosen.preparedFor.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"` : ''} placeholder="A team or a person's name">` +
    unitPick('research-units', units) +
    group('results', 'Results') + group('background', 'Background and data quality') +
    `<p class="soft">The first page, with the season's figures, is always there. Untick anything you do not want to share.</p>` +
    `<button type="submit" class="btn">${lead('report')}Make the report (PDF)</button></form>` +
    `<p class="soft">The same records as spreadsheet files, for researchers who want to run their own numbers.</p>` +
    `<form data-form="research-files" class="research-form">${unitPick('research-files-units', units)}<button type="submit" class="btn btn-quiet">${lead('report')}Make research files</button></form>`);
}

export function renderExportCard(lastExportAt: number | undefined, now: number, chosen: Parameters<typeof renderResearchCard>[0] = {}): string {
  const when = lastExportAt === undefined ? 'No copy saved yet.' : `Last saved ${pacificDate(lastExportAt)}.`;
  const nudge = exportDue(lastExportAt, now) ? '<p class="flag">Time to save a copy.</p>' : '';
  return ownerFold('download', 'Save a copy of everything',
    `<p>${when}</p>${nudge}<button type="button" class="btn" data-action="export-all">${lead('download')}Export all data</button>` +
    `<p class="soft">Downloads one file with every tree, tank, visit, weather day and change record, plus a spreadsheet file of each. If your browser asks, allow several downloads.</p>`, exportDue(lastExportAt, now))
    + ownerFold('report', 'Season log (CSV)', '<p class="soft">Every collection, boil and bottling as a spreadsheet file: date, gallons, syrup, Brix and notes. No names.</p>'
      + `<button type="button" class="btn" data-action="export-season">${lead('download')}Download the season log</button>`)
    + renderResearchCard(chosen);
}
