// Bottom tab bar for the field screens. Guarantee: pure string output, five large tabs with words as well as pictures,
// the current one marked for screen readers. Copyright (c) Brass & Ember.
import type { Route } from '../../app/router';

export { ICONS, icon } from '../icons';
import { icon, type IconName } from '../icons';

const TABS: { screen: string; href: string; label: string; icon: IconName; group: string }[] = [
  { screen: 'home', href: '#/', label: 'Today', icon: 'home', group: 'Field' },
  { screen: 'map', href: '#/map', label: 'Map', icon: 'map', group: 'Field' },
  { screen: 'tank', href: '#/tank', label: 'Tank', icon: 'tank', group: 'Field' },
  { screen: 'outlook', href: '#/outlook', label: 'Outlook', icon: 'sun', group: 'Season' },
  { screen: 'metrics', href: '#/metrics', label: 'Numbers', icon: 'chart', group: 'Season' },
];

/** A small count shown on a tab: Today's open jobs, the Map's trees still to tap. Zero or none shows nothing. */
export type TabCounts = Partial<Record<'home' | 'map', number>>;

/** The tab bar for field screens; none for the owner's dashboard and report, which have their own way back. */
/** The "N need you" bar, floating above the tabs on every screen but Today, which lists them itself. None when nothing needs a person. */
export function renderNeedsBar(route: Route, n: number): string {
  if (n <= 0 || !['map', 'tank', 'outlook', 'metrics', 'tree', 'trees'].includes(route.screen)) return '';
  return `<a class="needs-bar" href="#/"><b>${n} need${n === 1 ? 's' : ''} you</b><span>Review <span aria-hidden="true">›</span></span></a>`;
}

export function renderTabs(route: Route, counts: TabCounts = {}): string {
  if (route.screen === 'dashboard' || route.screen === 'report') return '';
  const here = route.screen === 'tree' || route.screen === 'trees' ? 'home' : route.screen;
  let lastGroup = '';
  const tabs = TABS.map((t) => {
    const n = (counts as Record<string, number | undefined>)[t.screen] ?? 0;
    // The badge is in the link's name, so a screen reader hears "Today, 2 open".
    const badge = n > 0 ? `<b class="tab-badge" aria-hidden="true">${n}</b><span class="visually-hidden">, ${n} open</span>` : '';
    // Group headings show on the desktop rail only (CSS); they are not links, so the bar is still five tabs.
    const head = t.group !== lastGroup ? `<span class="tab-group" aria-hidden="true">${t.group}</span>` : '';
    lastGroup = t.group;
    return `${head}<a class="tab" href="${t.href}"${t.screen === here ? ' aria-current="page"' : ''}>${icon(t.icon)}<span>${t.label}</span>${badge}</a>`;
  }).join('');
  return `<nav class="tabs" aria-label="Main">${tabs}</nav>`;
}
