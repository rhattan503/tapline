// The Settings screen: the choices that belong to this device, and the account they are signed in with.
// Guarantee: pure string output. Copyright (c) Brass & Ember.
import { renderThemePicker, type ThemePref } from '../app/theme';
import { renderViewPicker, type ViewPref } from '../app/layout';
import { UNIT_CHOICES, type UnitSystem } from '../domain/units';
import { ROLE_WORDS, type Account } from './accountMenu';

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Oregon State's bigleaf maple material, linked and not copied. Each address was opened and read on 2026-12-17. */
export const OSU_LINKS: { href: string; title: string; about: string }[] = [
  { href: 'https://extension.oregonstate.edu/catalog/em-9163-making-bigleaf-maple-syrup-hobbyists-guide', title: 'Making bigleaf maple syrup: a hobbyist\'s guide (EM 9163)', about: 'Choosing trees, tapping, collecting and boiling.' },
  { href: 'https://extension.oregonstate.edu/catalog/em-9588-procuring-processing-maple-walnut-syrup-compliance-oregons-farm-direct-marketing', title: 'Maple syrup and Oregon\'s Farm Direct Marketing Law (EM 9588)', about: 'What you need before you sell syrup.' },
  { href: 'https://www.oregontreetappers.net/research/osu-research-program', title: 'Oregon Tree Tappers: OSU research program', about: 'The team studying bigleaf maple sap.' },
  { href: 'https://blogs.oregonstate.edu/collegeofforestry/2022/11/18/tapping-into-oregons-maple-trees/', title: 'Tapping into Oregon\'s maple trees', about: 'Why vacuum tubing and reverse osmosis changed the numbers.' },
];

/** One Settings section: a native fold (button-like summary, keyboard and screen-reader ready). */
export function settingsFold(title: string, body: string, open = false): string {
  return `<details class="dash-fold settings-fold"${open ? ' open' : ''}><summary><h2>${esc(title)}</h2></summary><div class="fold-body">${body}</div></details>`;
}

export function renderOsuLinks(): string {
  return settingsFold('Oregon State University',
    '<p class="soft">Where the tap-size notes and the research files come from. Links open the source.</p><ul class="osu-links">'
    + OSU_LINKS.map((l) => `<li><a href="${l.href}" target="_blank" rel="noopener noreferrer">${l.title}<span class="visually-hidden"> (opens in a new tab)</span></a><br><span class="soft">${l.about}</span></li>`).join('')
    + '</ul>');
}

export function renderUnitsPicker(u: UnitSystem): string {
  const buttons = UNIT_CHOICES.map((c) => `<button type="button" class="btn btn-quiet" data-action="units-${c.id}" aria-pressed="${c.id === u}">${c.label}</button>`).join('');
  return `<div class="view-picker" role="group" aria-label="Units"><p class="eyebrow">Units on this device</p><div class="view-buttons">${buttons}</div>`
    + '<p class="soft">Distances, heights and temperatures. Saved data does not change.</p></div>';
}

/** Sections, most used first: this device's choices open, the rest folded away so the page stays short. */
export function renderSettings(a: Account, prefs: { theme: ThemePref; view: ViewPref; units: UnitSystem }): string {
  const account = '<div class="settings-account"><p class="eyebrow">Signed in as</p>'
    + (a.name ? `<p class="account-name">${esc(a.name)}</p>` : '')
    + `<p class="account-email">${esc(a.email)}</p><p class="account-role">${ROLE_WORDS[a.role]}</p></div>`
    + '<div class="btn-row"><button type="button" class="btn btn-quiet" data-action="sign-out">Sign out</button>'
    + '<a class="btn btn-quiet" href="/accessibility.html">Accessibility statement</a></div>';
  return '<section class="settings"><h1>Settings</h1>'
    + '<p class="note">These choices are kept on this device only.</p>'
    + settingsFold('On this device', renderThemePicker(prefs.theme) + renderViewPicker(prefs.view) + renderUnitsPicker(prefs.units), true)
    + settingsFold('Account', account)
    + renderOsuLinks()
    + '</section>';
}
