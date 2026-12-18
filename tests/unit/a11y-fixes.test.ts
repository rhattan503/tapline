import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderAppBar } from '../../src/ui/accountMenu';

const css = readFileSync('src/ui/theme.css', 'utf8');

describe('accessibility fixes', () => {
  it('the account button does not promise a menu role it does not have', () => {
    const html = renderAppBar({ name: 'Test Person', email: 'x@example.test' } as never, { open: false, unseen: false, theme: 'auto' } as never);
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('aria-haspopup');
  });
  it('the focus ring uses the ink color, which passes 3:1 in both themes', () => {
    expect(css).toMatch(/:focus-visible \{ outline: 3px solid var\(--ink\)/);
  });
  it('the Today weather line is not muted gray on the dark hero', () => {
    expect(css).toMatch(/\.hero-weather \{[^}]*color: var\(--peach\)/);
  });
  it('dark surfaces in the light theme get a light focus ring', () => {
    expect(css).toMatch(/\.hero :focus-visible, \.batch-bar :focus-visible \{ outline-color: var\(--peach\)/);
  });
  it('a full-screen map hides the controls under it from the keyboard', () => {
    expect(css).toMatch(/\.map-wrap\.is-full\) :is\([^)]*\.tabs[^)]*\) \{ visibility: hidden/);
  });
});

describe('second accessibility pass', () => {
  const css = readFileSync('src/ui/theme.css', 'utf8');
  it('keeps the people buttons apart by person and names them', async () => {
    const { renderPeopleCard } = await import('../../src/ui/owner/admin');
    const html = renderPeopleCard({ people: { users: [{ uid: 'u1', email: 'a@example.test', role: 'operator', disabled: false }, { uid: 'u2', email: 'b@example.test', role: 'operator', disabled: false }], invites: [] }, selfUid: 'u0', formKey: 'k' } as never);
    expect(html).toContain('aria-label="Turn off b@example.test"');
    expect(html).toContain('aria-label="Edit a@example.test"');
    expect(readFileSync('src/main.ts', 'utf8')).toContain('active.dataset.uid ?? active.dataset.email');
  });
  it('has one live region outside the app, and rollup headers and scroll', async () => {
    expect(readFileSync('index.html', 'utf8')).toMatch(/id="live"[^>]*role="status"/);
    const { renderRollup } = await import('../../src/ui/owner/rollup');
    const html = renderRollup('A & B', [{ name: 'House', trees: 2, tapped: 1, untapped: 1, paused: 0 }] as never);
    expect(html).toContain('A &amp; B rollup');
    expect(html).not.toContain('&amp;amp;');
    expect(html).toContain('class="table-scroll"');
    expect(html).toContain('<th scope="row">House</th>');
  });
  it('ties a sign-in error to its field', async () => {
    const { renderSignIn } = await import('../../src/ui/signIn');
    const html = renderSignIn({ why: 'Not invited' } as never);
    expect(html).toContain('aria-describedby="sign-in-why"');
    expect(html).toContain('id="sign-in-why"');
  });
  it('draws the guide marks in the theme colour and darkens the sign-in text', () => {
    expect(readFileSync('src/ui/guide.ts', 'utf8')).not.toContain('#2b2321');
    expect(css).toMatch(/\.login-foot \{[^}]*#5a2e0c/);
    expect(css).toMatch(/\.gf-icon svg \{[^}]*var\(--brown\)/);
  });
  it('an invite error sits beside the email field and is tied to it', async () => {
    const { renderPeopleCard } = await import('../../src/ui/owner/admin');
    const html = renderPeopleCard({ people: { users: [], invites: [] }, selfUid: 'u0', formKey: 1, inviteError: 'That email is already invited.' } as never);
    expect(html).toContain('<details class="dash-fold" open>');
    expect(html).toContain('id="invite-why"');
    expect(html).toContain('aria-describedby="invite-why"');
    expect(html).toContain('aria-invalid="true"');
    const clean = renderPeopleCard({ people: { users: [], invites: [] }, selfUid: 'u0', formKey: 1 } as never);
    expect(clean).not.toContain('invite-why');
  });
  it('every inline question that opens in place is marked so focus can follow it', async () => {
    const { renderTidyCard } = await import('../../src/ui/owner/admin');
    const drop = { id: 'd1', name: 'Maple 2' }, keep = { id: 'k1', name: 'Maple 1' };
    const tidy = { pairs: [{ drop, keep, metres: 2, dropEvents: 1, keepEvents: 3 }], orphanEvents: 0, noPlace: 0 } as never;
    const open = renderTidyCard({ tidy, tidyConfirm: 'd1' } as never);
    expect(open).toContain('data-ask="tidy-remove|d1"');
    expect(open).toContain('tabindex="-1"');
    expect(renderTidyCard({ tidy } as never)).not.toContain('data-ask');
    const src = readFileSync('src/app/updates.ts', 'utf8');
    expect(src).toContain('data-ask="soon-delete|');
    expect(src).toContain("'soon-add'");
    expect(readFileSync('src/ui/owner/admin.ts', 'utf8')).toContain('data-ask="edit-person|');
  });
  it('the page puts focus on the question, and back on the button that asked', () => {
    const main = readFileSync('src/main.ts', 'utf8');
    expect(main).toContain("querySelector<HTMLElement>('[data-ask]')");
    expect(main).toContain('submitKey');
    expect(main).toContain('details.dash-fold[open]');
  });
  it('picking a tree in the grid is announced', async () => {
    const { renderTreeGrid } = await import('../../src/ui/owner/treeTable');
    const tree = { id: 'a', kind: 'tree', name: 'Maple 1', species: 'Big leaf maple', lat: 44.1, lon: -121.5, tapPlan: 'yes', notes: '' };
    const html = renderTreeGrid({ trees: [tree], status: {}, lastVisit: {}, now: 0, sort: 'name', dir: 'asc', peek: 'a' } as never);
    expect(html).toContain('data-announce>Showing Maple 1');
  });
  it('the accessibility statement claims only what was checked', () => {
    const page = readFileSync('public/accessibility.html', 'utf8');
    expect(page).not.toMatch(/wcag2\.2AA-blue|Level AA conformance/);
    expect(page).toContain('Known issues');
    expect(page).toContain('Features added after both passes');
    expect(page).toContain('2026-12-18');
    expect(page).not.toMatch(/owner dashboard and the season report|no sideways scrolling/);
  });
});
