// Field home markup, one page. Guarantee: pure string output; the date, what to do next, the numbers, the tree list and
// its search all on one screen; every number and status in words. Copyright (c) Brass & Ember.
import type { Role, Tree, TreeStatus } from '../../domain/types';
import type { Here } from '../../domain/geo';
import { icon } from './tabs';
import { SOLID_DAYS } from '../../domain/outlook';
import { forecastSourceNote } from './outlook';
import { MODES, resolveMode, type ModePref } from '../../app/mode';
import { renderTreeRows, renderBatchBar, renderSelectButton, type TreeListState } from './treeList';
import { tempWords, volNum, volUnitCap } from '../../domain/units';

export interface FieldHomeState {
  role: Role; outlookScore: number; treesTapped: number; treesTotal: number; firstRun: boolean;
  /** Trees still to be tapped (not tapped, paused or removed). */
  treesLeft?: number; hasTank?: boolean; lastCollectAt?: number; now?: number;
  totalGallons?: number; trees?: Tree[]; status?: Record<string, TreeStatus>;
  select?: { on: boolean; picked: string[] };
  /** The season mode the person picked on this device; Auto when absent. */
  mode?: ModePref;
  here?: Here;
  properties?: { id: string; name: string }[];
  /** The project name the owner gave the whole sugarbush; shown at the top of Today. */
  project?: string;
  /** Today's Pacific calendar date, YYYY-MM-DD, so the days ahead are named by their date and not by their place in the list. */
  todayDate?: string;
  /** Today's forecast in words: the outlook label and the night and day temperatures. */
  weather?: { label: string; lowF: number; highF: number };
  /** The days ahead, today first, each already judged: Good run, Weak or No freeze. */
  /** Where the forecast was taken for, so the temperatures can name their source. */
  forecastSource?: { lat: number; lon: number; what?: string };
  ahead?: { date: string; label: string; lowF: number; highF: number; lowIsTonight?: boolean; trust?: 'High' | 'Medium' | 'Low'; daysOut?: number }[];
}

const DAY = 86_400_000;
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dateFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', weekday: 'long', month: 'long', day: 'numeric' });

/** The one thing to do next, or none. Experts only look, so they get none. */
export function nextJob(s: FieldHomeState): { action: 'find-tree' | 'open-tank'; label: string; headline: string } | null {
  if (s.role === 'expert' || s.treesTotal === 0) return null;
  const left = s.treesLeft ?? 0;
  const trees = `${left} tree${left === 1 ? '' : 's'}`;
  if (left > 0) return { action: 'find-tree', label: `Tap the ${left} tree${left === 1 ? '' : 's'} left`, headline: `${trees} left to tap` };
  const now = s.now ?? 0;
  if (s.hasTank && s.treesTapped > 0 && (s.lastCollectAt === undefined || now - s.lastCollectAt > DAY)) {
    return { action: 'open-tank', label: 'Collect sap', headline: 'Time to collect sap' };
  }
  return null;
}

/** Good morning, afternoon or evening by the Pacific hour; empty when there is no clock. */
export function greeting(now: number | undefined): string {
  if (!now) return '';
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', hourCycle: 'h23' }).format(new Date(now)));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export interface NeedsItem { action: 'find-tree' | 'open-tank' | 'open-outlook'; label: string; detail: string }

/** What needs a person today, most urgent first. Experts only look, so they get none. */
export function needsYou(s: FieldHomeState): NeedsItem[] {
  if (s.role === 'expert' || s.treesTotal === 0) return [];
  const out: NeedsItem[] = [];
  const left = s.treesLeft ?? 0;
  const job = nextJob(s);
  if (job?.action === 'open-tank') out.push({ action: 'open-tank', label: 'Collect sap', detail: `Last collected: ${ago(s.lastCollectAt, s.now ?? 0).toLowerCase()}` });
  if (left > 0) out.push({ action: 'find-tree', label: `Tap the ${left} tree${left === 1 ? '' : 's'} left`, detail: 'Not tapped, paused or removed yet' });
  const tomorrow = s.todayDate ? s.ahead?.find((d) => d.date === addDay(s.todayDate!, 1)) : undefined;
  if (tomorrow?.label === 'Good run') out.push({ action: 'open-outlook', label: 'Tomorrow looks like a good sap day', detail: `Night ${tempWords(tomorrow.lowF, true)} → day ${tempWords(tomorrow.highF)}. Get containers ready` });
  return out;
}

/** One line under the greeting: the single most useful fact right now. */
export function statusLine(s: FieldHomeState): string {
  if (s.role === 'expert') return 'Viewing the sugarbush';
  if (s.treesTotal === 0) return 'Add trees to get started';
  const items = needsYou(s);
  return items.length ? `${items.length} thing${items.length === 1 ? '' : 's'} need${items.length === 1 ? 's' : ''} you` : 'Nothing needs you right now';
}

function ago(at: number | undefined, now: number): string {
  if (at === undefined) return 'Not yet';
  const days = Math.floor((now - at) / DAY);
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`;
}

const addDay = (date: string, n: number): string => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const dayName = (date: string, today: string): string => {
  if (date === today) return 'Today';
  if (date === addDay(today, 1)) return 'Tomorrow';
  const t = Date.parse(`${date}T12:00:00Z`);
  if (!Number.isFinite(t)) return date;
  const parts = new Intl.DateTimeFormat('en-US', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).formatToParts(new Date(t));
  return `${parts.find((x) => x.type === 'weekday')?.value ?? ''} ${parts.find((x) => x.type === 'day')?.value ?? ''}`.trim(); // 'Sat 19': short and the same width every row
};

/** Three-letter weekday for a bar, so Today and Tomorrow are not cut to 'Tod' and 'Tom'. */
const barLabel = (date: string): string => {
  const t = Date.parse(`${date}T12:00:00Z`);
  return Number.isFinite(t) ? new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(new Date(t)) : '';
};

/** The words for one day's bar: date, night low to day high, verdict, confidence. Shown in the user's units; nothing is stored. */
export function sapDayTip(d: NonNullable<FieldHomeState['ahead']>[number], today: string): string[] {
  const soft = (d.daysOut ?? 0) >= SOLID_DAYS;
  const temps = d.lowIsTonight ? `Day ${tempWords(d.highF)}, uses tonight's low ${tempWords(d.lowF)}` : `Night ${tempWords(d.lowF, true)} to day ${tempWords(d.highF)}`;
  return [dayName(d.date, today), temps, soft ? `Maybe ${d.label.toLowerCase()}` : d.label, d.trust ? `${d.trust} confidence` : ''].filter(Boolean);
}

/** Which of the coming days should run sap, in words. Sap runs on the thaw after a freezing night, so a day's low is the night before. */
export function renderSapDays(days: NonNullable<FieldHomeState['ahead']>, today: string, source?: { lat: number; lon: number; what?: string }): string {
  if (!days.length) return '';
  // The first three days are the plan; later ones are a heads up, so they are counted apart.
  const solid = days.filter((d) => (d.daysOut ?? 0) < SOLID_DAYS);
  // A day whose low is tonight's has no night before it to judge, so it is not counted as good.
  const later = days.filter((d) => (d.daysOut ?? 0) >= SOLID_DAYS && d.label === 'Good run' && !d.lowIsTonight).length;
  const good = solid.filter((d) => d.label === 'Good run' && !d.lowIsTonight).length;
  const head = good === 0 ? `No good sap days in the next ${solid.length}` : `${good} good sap day${good === 1 ? '' : 's'} in the next ${solid.length}`;
  const summary = later > 0 ? `${head}, and ${later} possible after that` : head;
  // Tonight's low decides tomorrow, so say it first: it is the number that changes plans.
  const next = days.find((d) => d.date === addDay(today, 1));
  const tonight = next && !next.lowIsTonight ? `<p class="sap-tonight">Tonight's low is ${tempWords(next.lowF)}, so tomorrow looks <b>${esc(next.label.toLowerCase())}</b>.</p>` : '';
  // One bar a day: tall for a good run, short for none. The words below say the same, so the bars are for the eye only.
  // Each bar says the same as its row, as a tooltip (mouse), a tap or focus tip (touch, keyboard) and a spoken label.
  const bars = '<div class="sapbars" role="group" aria-label="Sap days, one bar for each day">' + days.map((d) => {
    const h = d.label === 'Good run' ? 100 : d.label === 'Weak' ? 55 : 18;
    const soft = (d.daysOut ?? 0) >= SOLID_DAYS;
    const tip = sapDayTip(d, today);
    return `<span class="sapbar sapbar-${d.label === 'Good run' ? 'good' : d.label === 'Weak' ? 'weak' : 'none'}${soft ? ' sapbar-soft' : ''}" tabindex="0" role="img" title="${esc(tip.join('. '))}" aria-label="${esc(tip.join('. '))}" data-tip="${esc(tip.join('\n'))}"><i style="height:${h}%"></i><em>${esc(barLabel(d.date))}</em></span>`;
  }).join('') + '</div>';
  const rows = days.map((d) => {
    const temps = d.lowIsTonight ? `Day ${tempWords(d.highF)} · uses tonight's low ${tempWords(d.lowF)}` : `Night ${tempWords(d.lowF, true)} → day ${tempWords(d.highF)}`;
    const soft = (d.daysOut ?? 0) >= SOLID_DAYS;
    const verdict = soft ? `Maybe ${d.label.toLowerCase()}` : d.label;
    const sure = d.trust ? `<small class="sapday-trust sapday-trust-${d.trust.toLowerCase()}">${d.trust} confidence</small>` : '';
    return `<li class="sapday sapday-${d.label === 'Good run' ? 'good' : d.label === 'Weak' ? 'weak' : 'none'}${soft ? ' sapday-soft' : ''}"><span class="sapday-date">${esc(dayName(d.date, today))}</span>`
      + `<b>${esc(verdict)}</b>${sure}<span class="sapday-temps">${temps}</span></li>`;
  }).join('');
  return `<section class="sapdays" aria-labelledby="sapdays-h"><h2 class="section-title" id="sapdays-h">Sap days ahead</h2><p class="soft">${summary}.</p>${tonight}${bars}`
    + `<ul class="sapday-list">${rows}</ul>`
    + forecastSourceNote(source)
    + '<p class="note">A rule of thumb, not a promise. Confidence is how far to trust the forecast: sound for two days, fair for four, a guess after that, and lower when the night is near freezing. Sap runs when a night near or below freezing is followed by a thaw, and in western Oregon those nights come and go.</p></section>';
}

/** A headline for a mode the person picked, when the job of the moment says something else. */
function modeHeadline(s: FieldHomeState, jobMode: string | undefined): string | undefined {
  const pref = s.mode ?? 'auto';
  if (pref === 'auto' || pref === jobMode || s.role === 'expert' || s.treesTotal === 0) return undefined;
  if (pref === 'tapping') return (s.treesLeft ?? 0) > 0 ? `${s.treesLeft} tree${s.treesLeft === 1 ? '' : 's'} left to tap` : 'Every tree is tapped';
  if (pref === 'collecting') return 'Time to collect sap';
  return s.hasTank ? 'Boil day' : 'Boiling needs a tank';
}

/** The Auto / Tapping / Collecting / Boiling switch. Experts only look, so they get none. */
export function renderModeSwitch(pref: ModePref, active: string): string {
  const b = MODES.map((m) => `<button type="button" class="mode-btn" data-action="mode-${m.pref}" aria-pressed="${m.pref === pref}">${m.label}</button>`).join('');
  return `<div class="mode-switch" role="group" aria-label="Season mode, now ${esc(active)}">${b}</div>`;
}

export function renderFieldHome(s: FieldHomeState): string {
  const now = s.now ?? 0;
  // NaN means there is no forecast for today, so no number is shown.
  const score = Number.isFinite(s.outlookScore) ? `${Math.max(0, Math.min(10, Math.round(s.outlookScore)))} of 10` : '';
  const hint = s.firstRun
    ? '<p class="hint">Tap a button to start. Everything works without a signal and syncs when you are back.</p>' : '';
  const viewOnly = s.role === 'expert' ? '<p class="note">This screen is view only for experts.</p>' : '';
  const job = nextJob(s);
  const pct = s.treesTotal > 0 ? Math.round((100 * s.treesTapped) / s.treesTotal) : 0;
  const jobMode = job ? (job.action === 'find-tree' ? 'tapping' : 'collecting') : undefined;
  const headline = modeHeadline(s, jobMode) ?? (job ? job.headline : s.role === 'expert' ? 'The sugarbush today' : s.treesTotal === 0 ? 'No trees yet' : 'All set for now');
  const gallons = s.totalGallons === undefined ? '0' : String(volNum(s.totalGallons));
  const when = now ? `${dateFmt.format(new Date(now))} · ` : '';

  const hello = greeting(now);
  const items = needsYou(s);
  const needs = items.length
    ? `<details class="needs" open><summary><h2 class="section-title">Needs you (${items.length})</h2></summary><ul class="needs-list">`
      + items.map((i) => `<li><button class="needs-row" data-action="${i.action}"><b>${esc(i.label)}</b><small>${esc(i.detail)}</small></button></li>`).join('') + '</ul></details>' : '';

  const hero = '<section class="hero">'
    + `<div class="hero-top"><p class="eyebrow">${esc(when)}${esc(s.project || 'Sugarbush')}</p>`
    + (score ? `<button class="chip" data-action="open-outlook">Sap outlook <b>${score}</b></button>` : '') + '</div>'
    + (hello ? `<p class="hero-greet">${esc(hello)} · ${esc(statusLine(s))}</p>` : '')
    + `<h1 class="hero-title">${esc(headline)}</h1>`
    + (s.weather ? `<p class="hero-weather">${esc(s.weather.label)} today: low ${tempWords(s.weather.lowF)}, high ${tempWords(s.weather.highF)}</p>` : '')
    + '<div class="hero-stats">'
    + `<div><span class="eyebrow">Tapped</span><b class="home-count">${s.treesTapped} of ${s.treesTotal} <span class="stat-unit">trees tapped</span></b></div>`
    + `<div><span class="eyebrow">${volUnitCap()}</span><b>${gallons}</b></div>`
    + `<div><span class="eyebrow">Last collected</span><b>${esc(ago(s.lastCollectAt, now))}</b></div></div>`
    + `<div class="home-bar" role="progressbar" aria-label="Trees tapped" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>`
    + '</section>';

  const sapDays = s.ahead && s.todayDate ? renderSapDays(s.ahead, s.todayDate, s.forecastSource) : '';
  const tile = (action: string, label: string, pic: Parameters<typeof icon>[0], primary = false, count?: number): string =>
    `<button class="tile btn-field${primary ? ' tile-primary' : ''}" data-action="${action}">${icon(pic, 28)}<span>${label}</span>`
    + (count && count > 0 ? `<small class="tile-count">${count} left</small>` : '') + '</button>';
  const modePref = s.role === 'expert' ? 'auto' : (s.mode ?? 'auto');
  const mode = modePref === 'auto' && job ? (job.action === 'find-tree' ? 'tapping' : 'collecting') : resolveMode(modePref, s.treesLeft ?? 0);
  const find = tile('find-tree', mode === 'tapping' ? 'Tap trees' : 'Find a tree', 'search', mode === 'tapping', s.role === 'expert' ? 0 : s.treesLeft);
  const tank = tile('open-tank', mode === 'collecting' ? 'Collect sap' : 'Tank', 'tank', mode === 'collecting');
  const boil = s.hasTank ? tile('log-boil', 'Log a boil', 'drop', mode === 'boiling') : '';
  const add = s.role === 'expert' ? '' : tile('add-point-quick', 'Add a point', 'pin');
  const map = tile('open-map', 'Map', 'map');
  // The job of the moment decides which tiles show and which is coloured; the order never moves (alphabetical by the action's name), so each stays where the thumb expects it.
  const shown = new Set(mode === 'boiling' ? (boil ? ['boil', 'tank'] : ['tank', 'find']) : ['find', 'tank']);
  const byName: [string, string][] = [['add', add], ['find', find], ['boil', boil], ['map', map], ['tank', tank]];
  const tiles = '<h2 class="section-title">Quick actions</h2><div class="tiles">'
    + byName.filter(([k]) => k === 'add' || k === 'map' || shown.has(k)).map(([, h]) => h).join('') + '</div>';
  const switcher = s.role === 'expert' || s.treesTotal === 0 ? '' : renderModeSwitch(modePref, mode);

  const listState: TreeListState | undefined = s.trees
    ? { trees: s.trees, status: s.status ?? {}, select: s.select, canSelect: s.role !== 'expert', here: s.here, properties: s.properties } : undefined;
  const list = listState
    ? `<section class="tree-list" id="trees"><div class="tree-list-head"><h2 class="section-title">Trees</h2>${renderSelectButton(listState)}</div>`
      + `${renderTreeRows(listState)}</section>${renderBatchBar(listState)}` : '';

  return `<section class="field-home">${hint}${hero}${switcher}${needs}${sapDays}${tiles}${list}${viewOnly}</section>`;
}
