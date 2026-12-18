// The account button at the top right of every screen and the menu it opens. Guarantee: pure string output; shows the
// sign-in picture when there is one and the initials otherwise (also when the picture cannot load, e.g. offline);
// the button says whether the menu is open and whether there are new updates, for screen readers too.
// Copyright (c) Brass & Ember.
import type { Role } from '../domain/types';
import { lead } from './icons';
import { APP_VERSION } from '../app/updates';
import { renderThemePicker, type ThemePref } from '../app/theme';

export interface Account { name?: string; email: string; photo?: string; role: Role }

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const ROLE_WORDS: Record<Role, string> = { owner: 'Owner', operator: 'Operator', expert: 'Expert' };

/** Two letters for the picture circle: first and last name, or the start of the email. */
export function initialsOf(name: string | undefined, email: string): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0]![0]! + words[words.length - 1]![0]!).toUpperCase();
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return (email.trim().slice(0, 2) || '?').toUpperCase();
}

function face(a: Account, big = false): string {
  const photo = a.photo ? `<img class="avatar-photo" src="${esc(a.photo)}" alt="" referrerpolicy="no-referrer" width="${big ? 56 : 40}" height="${big ? 56 : 40}">` : '';
  return `<span class="avatar-face${big ? ' avatar-big' : ''}"><span class="avatar-initials" aria-hidden="true">${esc(initialsOf(a.name, a.email))}</span>${photo}</span>`;
}

export function renderAppBar(a: Account, o: { open: boolean; unseen: boolean; theme: ThemePref; installable?: boolean }): string {
  // The visible initials start the name (WCAG 2.5.3 Label in Name).
  const label = `${esc(initialsOf(a.name, a.email))}, account menu${o.unseen ? ', new updates' : ''}`;
  const button = `<button type="button" class="avatar" data-action="menu-toggle" aria-expanded="${o.open}" aria-controls="account-panel" aria-label="${label}">`
    + `${face(a)}${o.unseen ? '<span class="avatar-dot" aria-hidden="true"></span>' : ''}</button>`;
  const bar = `<header class="appbar"><a class="appbar-name" href="#/" aria-label="Tapline home"><img class="appbar-logo" src="/icons/favicon-64.png" alt="" width="28" height="28">Tapline</a><span class="appbar-end"><a class="appbar-compass" href="#/compass" aria-label="Compass"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="m15.2 8.8-2 4.4-4.4 2 2-4.4z"/><path d="M12 2v1.6M12 20.4V22M2 12h1.6M20.4 12H22"/></svg></a><a class="appbar-compass" href="#/calc" aria-label="Calculators">${lead('calc', 24)}</a>${button}</span></header>`;
  if (!o.open) return `<div class="appbar-wrap">${bar}</div>`;
  const panel = '<button type="button" class="menu-backdrop" data-action="menu-close" tabindex="-1" aria-label="Close the account menu"></button>'
    + '<section class="account-panel" id="account-panel" aria-label="Account">'
    + `<div class="account-who">${face(a, true)}<div>${a.name ? `<p class="account-name">${esc(a.name)}</p>` : ''}`
    + `<p class="account-email">${esc(a.email)}</p><p class="account-role">${ROLE_WORDS[a.role]}</p></div></div>`
    + renderThemePicker(o.theme)
    + '<nav class="account-links" aria-label="Account links">'
    + `<a class="menu-link" href="#/settings" data-action="menu-close">${lead('sliders', 22)}<span>Settings</span></a>`
    + `<a class="menu-link" href="#/guide" data-action="menu-close">${lead('book', 22)}<span>User guide</span></a>`
    + `<a class="menu-link" href="#/updates" data-action="menu-close">${lead('bell', 22)}<span>Latest updates${o.unseen ? ' <span class="pill">New</span>' : ''}</span></a>`
    + (o.installable ? `<button type="button" class="menu-link" data-install="menu">${lead('download', 22)}<span>Install Tapline</span></button>` : '')
    + (a.role === 'owner' ? `<a class="menu-link" href="#/owner" data-action="menu-close">${lead('shield', 22)}<span>Owner dashboard</span></a>` : '')
    + (a.role === 'operator' ? `<a class="menu-link" href="#/gaia" data-action="menu-close">${lead('map', 22)}<span>Gaia and research</span></a>` : '')
    + `<button type="button" class="menu-link menu-out" data-action="sign-out">${lead('exit', 22)}<span>Sign out</span></button></nav>`
    + `<p class="menu-version"><a href="#/updates" data-action="menu-close">Tapline v${APP_VERSION()}</a></p></section>`;
  return `<div class="appbar-wrap">${bar}${panel}</div>`;
}
