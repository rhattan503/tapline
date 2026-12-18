// App shell. Guarantee: pure; turns a route plus already-loaded data into screen markup, never throws on
// missing data (says what is missing in words), and every screen except home has a way back.
// Copyright (c) Brass & Ember.
import type { UnitSystem } from '../domain/units';
import type { Area, Line, Role, Tank, Tree, TreeStatus } from '../domain/types';
import type { Route } from './router';
import type { MetricsModel } from '../ui/field/metricsModel';
import { renderMetrics } from '../ui/field/metrics';
import type { DashboardModel } from '../ui/owner/dashboardModel';
import { renderFieldHome, needsYou, type FieldHomeState } from '../ui/field/home';
import type { ModePref } from './mode';
import { renderTankScreen } from '../ui/field/tank';
import { renderMap, type MapState } from '../ui/field/map';
import type { Here } from '../domain/geo';
import { renderTreeList } from '../ui/field/treeList';
import { renderTreeSheet } from '../ui/field/tree';
import { flowScore, trust, daysOut, type Trust } from '../domain/outlook';
import { renderOutlook, type OutlookForecast } from '../ui/field/outlook';
import { renderCalendar, type CalendarState } from '../ui/field/calendar';
import { renderCompass, type CompassView } from '../ui/field/compass';
import { renderDashboard } from '../ui/owner/dashboard';
import type { SortKey } from '../ui/owner/treeTable';
import { renderTabs, renderNeedsBar, type TabCounts } from '../ui/field/tabs';
import { renderSettings } from '../ui/settings';
import { renderUpdates, type SoonView } from './updates';
import { renderGuide } from '../ui/guide';
import { renderCalc } from '../ui/field/calc';
import type { Account } from '../ui/accountMenu';
import type { ThemePref } from './theme';
import type { ViewPref } from './layout';

export interface AppData {
  role: Role; now: number; trees: Tree[]; tank?: Tank; status: Record<string, TreeStatus>;
  totalGallons: number; lastCollectAt?: number; lastVisit: Record<string, number>;
  forecast: OutlookForecast | null; outlookScore: number;
  metrics?: MetricsModel; dashboard?: DashboardModel; calendar?: CalendarState; compass?: CompassView; soon?: SoonView; reportHtml?: string;
  treePhotos?: { id: string; at: number; src?: string }[];
  select?: { on: boolean; picked: string[] };
  properties?: { id: string; name: string }[];
  /** The season mode picked on this device (Auto, Tapping, Collecting or Boiling). */
  mode?: ModePref;
  /** Where this phone is, when it is being followed; the map, the list and each tree show how far away things are. */
  here?: Here;
  lines?: Line[];
  /** The imported sugarbush outline, for the map. */
  area?: Area;
  /** Table sort and the tree shown in the desktop detail panel. */
  desk?: { sort: SortKey; dir: 'asc' | 'desc'; peek?: string };
  /** Who is signed in and this device's colour and layout choices, for the Settings screen. */
  account?: Account;
  prefs?: { theme: ThemePref; view: ViewPref; units: UnitSystem };
  mapUi?: Pick<MapState, 'heading' | 'photoBadges' | 'photo' | 'layer' | 'watching' | 'follow' | 'hereNote' | 'full' | 'selected' | 'outlineOn' | 'offline' | 'add' | 'slope' | 'measuring' | 'measure' | 'measureNote' | 'record' | 'checks' | 'lineEdit'>;
}

const pacificDay = (ms: number): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date(ms));
/** Today's row of the saved forecast, in words; none when there is no forecast for today. */
function todayWeather(d: AppData): { label: string; lowF: number; highF: number } | undefined {
  const day = d.forecast?.days.find((x) => x.date === pacificDay(d.now));
  return day ? { label: day.lowIsTonight ? 'Not known yet' : flowScore(day).label, lowF: day.lowF, highF: day.highF } : undefined;
}

/** The next seven days of the saved forecast, each judged for sap; none when there is no forecast. */
function sapDaysAhead(d: AppData): { date: string; label: string; lowF: number; highF: number; lowIsTonight?: boolean; trust: Trust; daysOut: number }[] | undefined {
  const today = pacificDay(d.now);
  // Days out is the real date offset, so a forecast that starts after today is not trusted as if it were near.
  const off = (date: string): number => daysOut(today, date);
  const days = (d.forecast?.days ?? []).filter((x) => x.date >= today).slice(0, 7);
  return days.length ? days.map((x, i) => ({ date: x.date, label: flowScore(x).label, lowF: x.lowF, highF: x.highF, lowIsTonight: x.lowIsTonight, trust: trust(off(x.date), x.lowF), daysOut: off(x.date) })) : undefined;
}

const BACK_LIST = '<a class="back" href="#/">← Today</a>';
const wrap = (inner: string, back = ''): string => `${back}${inner}`;
const attr = (s: string): string => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const PAGE_TITLES: Record<string, string> = {
  tank: 'Tank', trees: 'Trees', map: 'Map', tree: 'Tree', outlook: 'Outlook', metrics: 'Numbers',
  dashboard: 'Dashboard', report: 'Season report', gaia: 'Gaia and research', calendar: 'Weather calendar', compass: 'Compass', calc: 'Calculators', admin: 'Admin', settings: 'Settings', updates: 'Latest updates', guide: 'User guide',
};

/** What Today needs to know, shared by the Today screen and the tab badges. */
function homeState(d: AppData): FieldHomeState {
  const sites = d.trees.filter((t) => t.kind === 'tree');
  // Cherry, alder and the like are marked "no" on import: they are not part of the count, and removed taps are gone.
  const planned = sites.filter((t) => t.tapPlan !== 'no' && d.status[t.id] !== 'removed');
  return {
    role: d.role, outlookScore: d.outlookScore, firstRun: sites.length === 0,
    treesTotal: planned.length, treesTapped: planned.filter((t) => d.status[t.id] === 'tapped').length,
    treesLeft: planned.filter((t) => (d.status[t.id] ?? 'untapped') === 'untapped').length,
    hasTank: !!d.tank, lastCollectAt: d.lastCollectAt, now: d.now,
    totalGallons: d.totalGallons, trees: d.trees, status: d.status, select: d.select, mode: d.mode, here: d.here, properties: d.properties, project: d.properties?.find((p) => p.id === '_project')?.name, weather: todayWeather(d), ahead: sapDaysAhead(d), forecastSource: d.forecast?.source, todayDate: pacificDay(d.now),
  };
}

/** Counts for the tab badges: open jobs on Today, trees still to tap on the Map. Experts get none. */
function tabCounts(d: AppData): TabCounts {
  if (d.role === 'expert') return {};
  const planned = d.trees.filter((t) => t.kind === 'tree' && t.tapPlan !== 'no' && d.status[t.id] !== 'removed');
  const left = planned.filter((t) => (d.status[t.id] ?? 'untapped') === 'untapped').length;
  const jobs = needsYou(homeState(d)).length;
  return { home: jobs, map: left };
}

/** Every page has one h1 (WCAG 2.4.6, 1.3.1); pages without a visible one get a hidden one. */
export function renderScreen(route: Route, d: AppData): string {
  const body = renderBody(route, d);
  const h1 = body.includes('<h1') ? '' : `<h1 class="visually-hidden">${PAGE_TITLES[route.screen] ?? 'Tapline'}</h1>`;
  const counts = tabCounts(d);
  return `${h1}${body}${renderNeedsBar(route, counts.home ?? 0)}${renderTabs(route, counts)}`;
}

function renderBody(route: Route, d: AppData): string {
  switch (route.screen) {
    case 'home':
      return renderFieldHome(homeState(d));
    case 'tank':
      return wrap(d.tank
        ? renderTankScreen({ tank: d.tank, role: d.role, totalGallons: d.totalGallons, lastCollectAt: d.lastCollectAt, now: d.now, days: d.metrics?.days })
        : '<p class="note">No tank yet. Import your Gaia file with a collection point to add it.</p>');
    case 'trees':
      return wrap(renderTreeList({ trees: d.trees, status: d.status, here: d.here, properties: d.properties, desk: { lastVisit: d.lastVisit, now: d.now, sort: d.desk?.sort ?? 'name', dir: d.desk?.dir ?? 'asc', peek: d.desk?.peek } }));
    case 'map':
      return wrap(renderMap({ trees: d.trees, tank: d.tank, lines: d.lines ?? [], area: d.area, status: d.status, layer: 'satellite', here: d.here, ...d.mapUi }), BACK_LIST);
    case 'tree': {
      const tree = d.trees.find((t) => t.id === route.treeId);
      if (!tree) return wrap('<p class="note">That tree is not on your list. Go back and pick one from the list.</p>', BACK_LIST);
      return wrap(renderTreeSheet({ tree, status: d.status[tree.id] ?? 'untapped', role: d.role, lastAt: d.lastVisit[tree.id], now: d.now, photos: d.treePhotos, here: d.here }), BACK_LIST);
    }
    case 'outlook':
      return wrap(renderOutlook({ forecast: d.forecast, role: d.role, now: d.now }));
    case 'settings':
      return wrap(d.account && d.prefs ? renderSettings(d.account, d.prefs) : '<p class="note">Settings are still loading. Give it a moment.</p>', BACK_LIST);
    case 'guide':
      return wrap(renderGuide(), BACK_LIST);
    case 'updates':
      return wrap(renderUpdates(d.soon), BACK_LIST);
    case 'metrics':
      return wrap(d.metrics ? renderMetrics(d.metrics) : '<p class="note">Numbers are still loading. Give it a moment.</p>');
    case 'calc':
      return wrap(renderCalc(), BACK_LIST);
    case 'compass':
      return wrap(d.compass ? renderCompass(d.compass) : '<p class="note">Compass is still loading.</p>', BACK_LIST);
    case 'calendar':
      return wrap(d.calendar ? renderCalendar(d.calendar) : '<p class="note">The calendar is still loading. Give it a moment.</p>', BACK_LIST);
    case 'dashboard':
      return wrap(d.dashboard ? renderDashboard(d.dashboard) : '<p class="note">Dashboard is still loading. Give it a moment.</p>');
    case 'gaia':
      return wrap('<h1 class="owner-title">Gaia and research</h1>', BACK_LIST);
    case 'report':
      // The report is a whole page of its own, so it gets a sealed frame: no scripts, no reach into the app.
      return wrap(d.reportHtml
        ? `<iframe class="report-frame" title="Season report" sandbox="" srcdoc="${attr(d.reportHtml)}"></iframe>`
        : '<p class="note">Season report is still loading. Give it a moment.</p>');
  }
}
