// Owner admin markup: the Gaia round trip and who may sign in. Guarantee: pure string output, everything
// escaped, and no button that would turn off the person looking at it. Copyright (c) Brass & Ember.
import type { PatchInfo } from '../../domain/geo';
import type { TidyReport } from '../../domain/tidy';
import { lead, type IconName } from '../icons';
import type { InviteRow, UserRow } from '../../data/admin';

export interface AdminState {
  people?: { users: UserRow[]; invites: InviteRow[] };
  selfUid: string;
  formKey: number; // changes after a saved invite so the form comes back empty
  editing?: string; // email of the row open for editing
  patches?: PatchInfo[]; // the patches of woods, to name as properties
  tidy?: TidyReport; // what Tidy found
  tidyConfirm?: string; // id of the repeated site waiting on a yes
  inviteError?: string; // why the last invite did not work, shown beside the email field
  project?: string; // the name everything rolls up to, such as the name of the ridge
}

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const ROLE_OPTIONS: [string, string][] = [['operator', 'operator: logs taps and sap'], ['expert', 'expert: views, adds notes and measurements'], ['owner', 'owner: everything']];

/** The open row: name and role to change, Save, Cancel, and Remove (turns a signed-in person off, or takes back an unused invite). */
function editRow(email: string, name: string, role: string, signedIn: boolean, self = false): string {
  const opts = ROLE_OPTIONS.map(([v, l]) => `<option value="${v}"${v === role ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const remove = self ? ''
    : signedIn
    ? `<button type="button" class="btn btn-quiet" data-action="disable-user" data-uid="__UID__">Remove access</button>`
    : `<button type="button" class="btn btn-quiet" data-action="remove-invite" data-email="${esc(email)}">Remove invite</button>`;
  return `<li class="people-edit"><form data-form="edit-person" data-key="${esc(email)}" data-ask="edit-person|${esc(email)}" novalidate>` +
    `<p class="people-email">${esc(email)}</p>` +
    `<label><span class="lbl">${lead('user')}Name</span><input type="text" name="name" value="${esc(name)}" autocomplete="off" maxlength="60"></label>` +
    (self ? `<input type="hidden" name="role" value="${esc(role)}"><p class="soft">Your role stays ${esc(role)}. Only another owner can change it.</p>`
      : `<label><span class="lbl">${lead('shield')}Role</span><select name="role">${opts}</select></label>`) +
    `<div class="people-actions"><button type="submit" class="btn">Save</button>` +
    `<button type="button" class="btn btn-quiet" data-action="cancel-edit-person">Cancel</button>${remove}</div></form></li>`;
}

function peopleList({ people, selfUid, editing }: AdminState): string {
  if (!people) return '<p class="note">The list of people loads when you have signal.</p>';
  // The name is kept with the invite, so it shows for anyone who was invited with one.
  const names = new Map(people.invites.map((i) => [i.email, i.name ?? '']));
  const head = '<li class="people-head" aria-hidden="true"><span>Name</span><span>Role</span><span>Email</span><span>Status</span><span></span></li>';
  const users = people.users.map((u) => {
    if (u.email === editing) return editRow(u.email, names.get(u.email) ?? '', u.role, true, u.uid === selfUid).replace('__UID__', esc(u.uid));
    const button = u.uid === selfUid
      ? `<span class="people-buttons"><span class="soft">You</span><button type="button" class="btn btn-quiet" data-action="edit-person" data-email="${esc(u.email)}" aria-label="Edit your name">Edit</button></span>`
      : `<span class="people-buttons"><button type="button" class="btn btn-quiet" data-action="edit-person" data-email="${esc(u.email)}" aria-label="Edit ${esc(u.email)}">Edit</button>` +
        `<button type="button" class="btn btn-quiet" data-action="${u.disabled ? 'enable-user' : 'disable-user'}" data-uid="${esc(u.uid)}" aria-label="${u.disabled ? 'Turn on' : 'Turn off'} ${esc(u.email)}">` +
        `${u.disabled ? 'Turn on' : 'Turn off'}</button></span>`;
    return `<li><b class="people-name">${esc(names.get(u.email) || '—')}</b><span><span class="visually-hidden">Role: </span>${esc(u.role)}</span><span class="people-email"><span class="visually-hidden">Email: </span>${esc(u.email)}</span>`
      + `<span class="${u.disabled ? 'people-off' : 'people-on'}"><span class="visually-hidden">Status: </span>${u.disabled ? 'Turned off' : 'Active'}</span>${button}</li>`;
  });
  const signedIn = new Set(people.users.map((u) => u.email));
  const waiting = people.invites.filter((i) => !signedIn.has(i.email))
    .map((i) => i.email === editing ? editRow(i.email, i.name ?? '', i.role, false)
      : `<li><b class="people-name">${esc(i.name || '—')}</b><span><span class="visually-hidden">Role: </span>${esc(i.role)}</span><span class="people-email"><span class="visually-hidden">Email: </span>${esc(i.email)}</span><span><span class="visually-hidden">Status: </span>Invited</span><button type="button" class="btn btn-quiet" data-action="edit-person" data-email="${esc(i.email)}" aria-label="Edit ${esc(i.email)}">Edit</button></li>`);
  return `<ul class="people">${head}${[...users, ...waiting].join('')}</ul>`;
}

/** One owner section: the same fold, the same heading size, the same spacing as every other on the page. */
export function ownerFold(icon: IconName, title: string, body: string, open = false): string {
  return `<details class="dash-fold"${open ? ' open' : ''}><summary><h2>${lead(icon, 22)}${esc(title)}</h2></summary><div class="fold-body">${body}</div></details>`;
}

/** A titled group of owner folds. Empty when none of its parts has anything to show. */
export function ownerGroup(id: string, title: string, ...parts: string[]): string {
  const body = parts.join('');
  return body ? `<section class="owner-group" aria-labelledby="og-${id}"><p class="eyebrow group-title" id="og-${id}">${esc(title)}</p>${body}</section>` : '';
}

/** The Gaia round trip: import points, attach photos, export for Gaia. Owners and operators. */
export function renderGaiaCard(): string {
  return ownerFold('map', 'Trees from Gaia',
    `<label><span class="lbl">${lead('upload')}Import a GPX file</span><input type="file" data-import="gpx" accept=".gpx,application/gpx+xml"></label>` +
    `<label><span class="lbl">${lead('camera')}Attach Gaia photos to trees</span><input type="file" data-import="photos" accept="image/jpeg,.jpg,.jpeg,application/zip,.zip" multiple aria-describedby="photos-help"></label>` +
    '<p class="soft" id="photos-help">Pick photos, or one zip of photos. Each photo goes to the nearest tree within 25 m of where it was taken. Photos with no GPS position are skipped. A phone\'s photo picker can remove the position: pick the files from a computer, or from the Files app.</p>' +
    `<button type="button" class="btn" data-action="export-gaia">${lead('download')}Export a GPX file for Gaia</button>` +
    '<p class="soft">Gaia puts an imported file in a new folder. Delete the old folder there, or trees show twice.</p>');
}

export function renderPeopleCard(s: AdminState): string {
  return ownerFold('users', 'People',
    `<form data-form="invite" data-key="${s.formKey}" novalidate>` +
    `<label><span class="lbl">${lead('user')}Name</span><input type="text" name="name" autocomplete="off" maxlength="60"></label>` +
    `<label><span class="lbl">${lead('mail')}Email</span><input type="email" name="email" autocomplete="off"${s.inviteError ? ' aria-invalid="true" aria-describedby="invite-why"' : ''}></label>` +
    (s.inviteError ? `<p class="flag" id="invite-why" role="alert">${esc(s.inviteError)}</p>` : '') +
    `<label><span class="lbl">${lead('shield')}Role</span><select name="role"><option value="operator">operator: logs taps and sap</option>` +
    '<option value="expert">expert: views, adds notes and measurements</option>' +
    '<option value="owner">owner: everything</option></select></label>' +
    '<button type="submit" class="btn">Invite</button></form>' +
    '<p class="soft">Tapline sends no email here. Tell them the app address; they sign in with that email.</p>' +
    peopleList(s), !!s.editing || !!s.inviteError);
}

export function renderPropertiesCard(s: AdminState): string {
  const p = s.patches ?? [];
  if (!p.length) return '';
  const rows = p.map((x) => `<label><span class="lbl">${lead('tree')}${x.count} tree${x.count === 1 ? '' : 's'} (${esc(x.sample)})</span>`
    + `<input type="text" name="p:${esc(x.anchor)}" value="${esc(x.name)}" maxlength="40" placeholder="Patch ${x.letter}" autocomplete="off"></label>`).join('');
  return ownerFold('tree', 'Properties',
    `<p class="soft">Trees close together are one patch. Name each patch for its property, such as House or Barn, and the tree list groups by it.</p>`
    + `<form data-form="properties" novalidate><label><span class="lbl">${lead('flag')}Project name (the whole sugarbush)</span><input type="text" name="project" value="${esc(s.project ?? '')}" maxlength="40" placeholder="Name of the whole sugarbush" autocomplete="off"></label>${rows}<button type="submit" class="btn">Save names</button></form>`);
}

/** Tidy: repeated imports to remove, and counts of records to look at. Nothing is removed without a yes. */
export function renderTidyCard(s: AdminState): string {
  const t = s.tidy;
  if (!t) return '';
  const rows = t.pairs.map((p) => {
    const ask = s.tidyConfirm === p.drop.id
      ? `<span class="soft" data-ask="tidy-remove|${esc(p.drop.id)}" tabindex="-1" role="group" aria-label="Confirm removing ${esc(p.drop.name)}">Remove "${esc(p.drop.name)}"? Its ${p.dropEvents} logged event${p.dropEvents === 1 ? '' : 's'} stay in the record.</span> `
        + `<button type="button" class="btn" data-action="tidy-remove-yes" data-id="${esc(p.drop.id)}">Yes, remove</button> <button type="button" class="btn btn-quiet" data-action="tidy-cancel">No</button>`
      : `<button type="button" class="btn btn-quiet" data-action="tidy-remove" data-id="${esc(p.drop.id)}" aria-label="Remove the repeat ${esc(p.drop.name)}">Remove the repeat</button>`;
    return `<li><b>${esc(p.drop.name)}</b> is ${p.metres} m from <b>${esc(p.keep.name)}</b> (${p.dropEvents} and ${p.keepEvents} logged events). Keeping the one with more. ${ask}</li>`;
  }).join('');
  const notes = [t.orphanEvents ? `${t.orphanEvents} logged event${t.orphanEvents === 1 ? '' : 's'} belong to a tree that is gone. They are the season's record, so they stay.` : '',
    t.noPlace ? `${t.noPlace} tree${t.noPlace === 1 ? ' has' : 's have'} no place on the map.` : ''].filter(Boolean).map((n) => `<li>${esc(n)}</li>`).join('');
  const body = rows || notes ? `<ul class="tidy-list">${rows}${notes}</ul>` : '<p class="soft">Nothing to tidy.</p>';
  return ownerFold('check', 'Tidy', `<p class="soft">Finds repeats from importing the same file twice. Nothing is removed until you say yes.</p>${body}`, !!s.tidyConfirm);
}

/** Trees and land: folds in alphabetical order (Properties, Tidy, Trees from Gaia). */
export function renderLandGroup(s: AdminState): string {
  return ownerGroup('land', 'Trees and land', renderPropertiesCard(s), renderTidyCard(s), renderGaiaCard());
}

export function renderPeopleGroup(s: AdminState): string {
  return ownerGroup('people', 'People', renderPeopleCard(s));
}

export function renderAdmin(s: AdminState): string {
  return renderLandGroup(s) + renderPeopleGroup(s);
}
