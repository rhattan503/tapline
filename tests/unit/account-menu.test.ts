// The account button and menu, the Settings screen and Latest updates: what they say and what they never let through.
import { describe, expect, it } from 'vitest';
import { initialsOf, renderAppBar, type Account } from '../../src/ui/accountMenu';
import { renderSettings } from '../../src/ui/settings';
import { UPDATES, hasUnseenUpdate, latestUpdateId, renderUpdates } from '../../src/app/updates';
import { whoIs } from '../../src/auth/session';

const me: Account = { name: 'Robert Hattan', email: 'robert@example.org', role: 'owner' };
const shut = { open: false, unseen: false, theme: 'auto' as const };

describe('initials', () => {
  it('uses first and last name, one name, or the email', () => {
    expect(initialsOf('Robert Hattan', 'a@b.c')).toBe('RH');
    expect(initialsOf('  mary  ann  lee ', 'a@b.c')).toBe('ML');
    expect(initialsOf('Cher', 'a@b.c')).toBe('CH');
    expect(initialsOf(undefined, 'zed@x.org')).toBe('ZE');
    expect(initialsOf('', '')).toBe('?');
  });
});

describe('account button', () => {
  it('is a named button that says whether the menu is open, and has the initials when there is no picture', () => {
    const html = renderAppBar(me, shut);
    expect(html).toContain('aria-label="RH, account menu"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('>RH<');
    expect(html).not.toContain('class="avatar-photo"');
    expect(html).not.toContain('id="account-panel"');
  });
  it('shows the sign-in picture over the initials, with no referrer and no alt text to read twice', () => {
    const html = renderAppBar({ ...me, photo: 'https://lh3.googleusercontent.com/a/x=s96' }, shut);
    expect(html).toContain('src="https://lh3.googleusercontent.com/a/x=s96"');
    expect(html).toContain('referrerpolicy="no-referrer"');
    expect(html).toContain('alt=""');
    expect(html).toContain('>RH<'); // still there underneath, for when the picture cannot load
  });
  it('shows the date and time of every entry', () => {
    const html = renderUpdates();
    expect(html).toContain('December 17, 2026 · 10:17 AM Pacific');
    expect(UPDATES.every((u) => !!u.time)).toBe(true);
  });
  it('tells screen readers about new updates as well as showing the dot', () => {
    const html = renderAppBar(me, { ...shut, unseen: true });
    expect(html).toContain('aria-label="RH, account menu, new updates"');
    expect(html).toContain('avatar-dot');
  });
  it('escapes a name and email that carry markup', () => {
    const html = renderAppBar({ name: '<img src=x onerror=1>', email: '"><b>@x.org', role: 'operator' }, { ...shut, open: true });
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('"><b>');
    expect(html).toContain('&lt;img src=x onerror=1&gt;');
  });
});

describe('account menu', () => {
  const open = (a: Account, unseen = false) => renderAppBar(a, { open: true, unseen, theme: 'dark' });
  it('offers Install only when the browser can install', () => {
    expect(renderAppBar(me, { open: true, unseen: false, theme: 'dark', installable: true })).toContain('data-install="menu"');
    expect(open(me)).not.toContain('data-install');
  });
  it('holds colours, Settings, Latest updates and Sign out, with the current colour pressed', () => {
    const html = open(me);
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('id="account-panel"');
    expect(html).toContain('data-action="theme-dark" aria-pressed="true"');
    expect(html).toContain('data-action="theme-auto" aria-pressed="false"');
    expect(html).toContain('href="#/settings"');
    expect(html).toContain('href="#/updates"');
    expect(html).toContain('data-action="sign-out"');
    expect(html).toContain('robert@example.org');
    expect(html).toContain('Owner');
  });
  it('has a way out: a click outside closes it', () => expect(open(me)).toContain('class="menu-backdrop" data-action="menu-close"'));
  it('offers the owner dashboard to the owner only', () => {
    expect(open(me)).toContain('href="#/owner"');
    expect(open({ ...me, role: 'operator' })).not.toContain('href="#/owner"');
    expect(open({ ...me, role: 'expert' })).not.toContain('href="#/owner"');
  });
  it('marks Latest updates as new only while there is something new', () => {
    expect(open(me, true)).toContain('<span class="pill">New</span>');
    expect(open(me, false)).not.toContain('pill');
  });
});

describe('Settings', () => {
  it('shows the choices and who is signed in, with one heading', () => {
    const html = renderSettings(me, { theme: 'light', view: 'tablet', units: 'imperial' });
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('data-action="theme-light" aria-pressed="true"');
    expect(html).toContain('data-action="view-tablet" aria-pressed="true"');
    expect(html).toContain('robert@example.org');
    expect(html).toContain('href="/accessibility.html"');
    expect(html).toContain('data-action="sign-out"');
  });
});

describe('Latest updates', () => {
  it('lists newest first, each with a date and points, and renders one heading', () => {
    const html = renderUpdates();
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.indexOf(UPDATES[0]!.title)).toBeLessThan(html.indexOf(UPDATES[UPDATES.length - 1]!.title));
    for (const u of UPDATES) { expect(u.points.length).toBeGreaterThan(0); expect(u.date).toMatch(/2026/); }
  });
  it('has unique ids, and is unseen until the newest id is remembered', () => {
    expect(new Set(UPDATES.map((u) => u.id)).size).toBe(UPDATES.length);
    expect(hasUnseenUpdate(null)).toBe(true);
    expect(hasUnseenUpdate('patches')).toBe(true);
    expect(hasUnseenUpdate(latestUpdateId())).toBe(false);
  });
});

describe('who the sign-in provider says you are', () => {
  it('keeps a trimmed name and an https picture only', () => {
    expect(whoIs({ displayName: '  Robert Hattan ', photoURL: 'https://lh3.googleusercontent.com/a/x' })).toEqual({ name: 'Robert Hattan', photo: 'https://lh3.googleusercontent.com/a/x' });
    expect(whoIs({ displayName: null, photoURL: null })).toEqual({});
    expect(whoIs({ displayName: '   ', photoURL: 'http://insecure.example/p.png' })).toEqual({});
    expect(whoIs({ displayName: 'R', photoURL: 'javascript:alert(1)' })).toEqual({ name: 'R' });
  });
});

import { OSU_LINKS, renderOsuLinks } from '../../src/ui/settings';
describe('Oregon State links', () => {
  it('lists each source over https at an Oregon State or Oregon Tree Tappers address', () => {
    for (const l of OSU_LINKS) expect(l.href).toMatch(/^https:\/\/(extension\.oregonstate\.edu|blogs\.oregonstate\.edu|www\.oregontreetappers\.net)\//);
    expect(renderOsuLinks().match(/rel="noopener noreferrer"/g)).toHaveLength(OSU_LINKS.length);
  });
});

describe('coming soon', () => {
  it('lists the plan for more than one property, with its own weather', () => {
    const html = renderUpdates();
    expect(html).toContain('Coming soon');
    expect(html).toContain('More than one sugarbush');
    expect(html).toContain('weather at that property');
  });
});

describe('menu fits a phone', () => {
  it('keeps the menu short: settings, guide, updates, sign out; tools live on their own screens', () => {
    const html = renderAppBar({ email: 'a@x.test', role: 'owner' }, { open: true, unseen: false, theme: 'auto' });
    for (const w of ['Settings', 'User guide', 'Latest updates', 'Owner dashboard', 'Sign out']) expect(html).toContain(w);
    expect(html).not.toContain('menu-group');
  });
});

describe('version info', () => {
  it('numbers each update, shows the newest in the menu and lists what is coming', async () => {
    const { APP_VERSION, versionOf } = await import('../../src/app/updates');
    expect(versionOf(UPDATES.length - 1)).toBe('1.1');
    expect(APP_VERSION()).toBe(`1.${UPDATES.length}`);
    expect(renderUpdates()).toContain(`Tapline v${APP_VERSION()}`);
    expect(renderUpdates()).toContain('Tidy cleanup');
    expect(renderAppBar({ email: 'a@x.test', role: 'expert' }, { open: true, unseen: false, theme: 'auto' })).toContain(`Tapline v${APP_VERSION()}`);
  });
});

describe('top bar icons', () => {
  it('has compass, calculators, then the account button', () => {
    const h = renderAppBar({ email: 'a@x.test', role: 'owner' } as never, { open: false, unseen: false, theme: 'auto' } as never);
    const c = h.indexOf('href="#/compass"'), k = h.indexOf('href="#/calc"'), a = h.indexOf('class="avatar"');
    expect(c).toBeGreaterThan(0); expect(k).toBeGreaterThan(c); expect(a).toBeGreaterThan(k);
  });
});

describe('home link name', () => {
  it('names the logo link Tapline home', () => {
    expect(renderAppBar({ email: 'a@x.test', role: 'owner' } as never, { open: false, unseen: false, theme: 'auto' } as never)).toContain('aria-label="Tapline home"');
  });
});
