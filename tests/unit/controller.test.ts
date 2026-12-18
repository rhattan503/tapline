// The app controller with fake store, admin and browser: what each tap and form does.
import { jpegWithGps } from '../helpers/jpeg';
import { describe, expect, it, vi } from 'vitest';
import { createController, type ControllerDeps } from '../../src/app/controller';
import type { TankEvent, TreeEvent } from '../../src/domain/types';

const NOW = Date.parse('2027-02-05T20:00:00Z');
const tree = { id: 't1', kind: 'tree' as const, name: 'Maple <1>', species: 'Bigleaf maple', lat: 44.1, lon: -121.5, tapPlan: 'yes' as const, notes: '' };
const tank = { id: 'tk', name: 'Driveway tank', lat: 44.09, lon: -121.51 };
const forecast = { days: [{ date: '2027-02-05', lowF: 24, highF: 44 }], fetchedAt: NOW, stale: false };

function setup(role: 'owner' | 'operator' | 'expert', seededTreeEvents: TreeEvent[] = [], preset: Record<string, string> = {}, extra: Partial<ControllerDeps> = {}) {
  const treeLog: unknown[] = [];
  const tankLog: unknown[] = [];
  const saved = new Map<string, string>(Object.entries(preset));
  const downloads: { name: string; text: string; data?: Uint8Array }[] = [];
  let pending: (n: number) => void = () => {};
  const stopped: string[] = [];
  const store = {
    logTreeEvent: vi.fn(async (e: unknown) => { treeLog.push(e); return e as TreeEvent; }),
    logTankEvent: vi.fn(async (e: unknown) => { tankLog.push(e); return e as TankEvent; }),
    watchSites: (cb: (s: any) => void) => { cb({ trees: [tree], lines: [], tanks: [tank] }); return () => { stopped.push('sites'); }; },
    watchEvents: (_s: string, cb: (e: any) => void) => { cb({ treeEvents: seededTreeEvents, tankEvents: [] }); return () => { stopped.push('events'); }; },
    watchWeather: (cb: (d: any) => void) => { cb([]); return () => { stopped.push('weather'); }; },
    setTrunk: vi.fn(async () => undefined),
    addTree: vi.fn(async () => undefined),
    watchSoon: (cb: (d: any) => void) => { cb([]); return () => { stopped.push('soon'); }; },
    watchProperties: (cb: (d: any) => void) => { cb([]); return () => { stopped.push('properties'); }; },
    pendingWriteCount: (cb: (n: number) => void) => { pending = cb; cb(0); return () => { stopped.push('pending'); }; },
    saveWeather: vi.fn(async () => {}),
    savePhoto: vi.fn(async () => 'ph1'),
    loadPhoto: vi.fn(async (id: string) => (id === 'ph1' ? PHOTO : undefined)),
  };
  const shrink = vi.fn(async (_b: Blob) => PHOTO);
  const admin = {
    importGaia: vi.fn(async () => ({ created: 46, updated: 0, photosLinked: 0 })),
    exportGaia: vi.fn(async () => '<gpx/>'),
    researchData: vi.fn(async (now: number) => ({
      exportedAt: now, trees: [tree], lines: [], tanks: [tank], treeEvents: [], tankEvents: [], weatherDays: [], auditLog: [], photos: [],
    })),
    updatePerson: vi.fn(async () => undefined),
    removeInvite: vi.fn(async () => undefined),
    removeTree: vi.fn(async () => undefined),
    saveSoon: vi.fn(async () => undefined),
    saveProperties: vi.fn(async () => undefined),
    removeSoon: vi.fn(async () => undefined),
    inviteUser: vi.fn(async () => {}),
    setDisabled: vi.fn(async () => {}),
    people: vi.fn(async () => ({
      users: [{ uid: 'me', email: 'me@x.org', role: 'owner' as const }, { uid: 'u2', email: '<b>@x.org', role: 'operator' as const }],
      invites: [],
    })),
    spendOldInvites: vi.fn(async () => 0),
    exportData: vi.fn(async (now: number) => ({
      exportedAt: now, trees: [tree], lines: [], tanks: [tank], treeEvents: [], tankEvents: [], weatherDays: [], auditLog: [], photos: [],
    })),
  };
  let online = true;
  const deps: ControllerDeps = {
    session: { uid: 'me', email: 'me@x.org', role }, store, admin, photos: { shrink },
    storage: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => void saved.set(k, v) },
    fetchImage: async () => null, wait: async () => {},
    download: (name, text) => void downloads.push({ name, text: typeof text === 'string' ? text : '(binary)', ...(typeof text === 'string' ? {} : { data: text }) }),
    fetchForecast: async () => forecast,
    now: () => NOW, online: () => online, render: vi.fn(), ...extra,
  };
  const c = createController(deps);
  return { c, store, admin, shrink, treeLog, tankLog, saved, downloads, stopped,
    setOnline: (v: boolean) => { online = v; }, setPending: (n: number) => pending(n) };
}
/** A controller for an operator with lines whose storage already holds a saved walk, as after a page reload. */
function setupWithStorage(walk: string, now: () => number, watch: (on: (h: any) => void) => void) {
  const base = setup('operator', [], { 'tapline.walk': walk });
  const addLine = vi.fn(async () => undefined);
  const store = { ...base.store, addLine, watchSites: (cb: (s: any) => void) => { cb({ trees: [tree], lines: [], tanks: [tank] }); return () => undefined; } };
  const s = setup('operator', [], { 'tapline.walk': walk }, { store: store as never, now, watchPosition: (on) => { watch(on as never); return () => undefined; } });
  return { ...s, addLine };
}
const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
const tick = () => new Promise((r) => setTimeout(r, 0));
const started = async (role: 'owner' | 'operator' | 'expert' = 'operator', seededTreeEvents: TreeEvent[] = []) => {
  const s = setup(role, seededTreeEvents);
  s.c.start();
  await tick();
  return s;
};

describe('guide PDF', () => {
  it('makes one PDF per tap, and still makes it when every picture fails or hangs up', async () => {
    const s = setup('expert', [], {}, { fetchImage: async () => { throw new Error('signal dropped'); } });
    s.c.start();
    await tick();
    s.c.click('download-guide', '#/guide');
    s.c.click('download-guide', '#/guide'); // a second tap while the first is working
    await tick();
    await tick();
    const pdfs = s.downloads.filter((d) => d.name.endsWith('.pdf'));
    expect(pdfs).toHaveLength(1);
    expect(pdfs[0]!.name).toMatch(/^Tapline User Guide v/);
    s.c.click('download-guide', '#/guide'); // once it is done, another is fine
    await tick();
    await tick();
    expect(s.downloads.filter((d) => d.name.endsWith('.pdf'))).toHaveLength(2);
  });
});

describe('screens', () => {
  it('shows home with status words, and the owner link only to the owner', async () => {
    const op = await started();
    expect(op.c.view('#/')).toContain('All sent');
    // The owner link and Sign out live in the account menu, which is shut until the button is tapped.
    expect(op.c.view('#/')).not.toContain('data-action="sign-out"');
    op.c.click('menu-toggle', '#/');
    expect(op.c.view('#/')).not.toContain('#/owner');
    expect(op.c.view('#/')).toContain('data-action="sign-out"');
    const owner = await started('owner');
    owner.c.click('menu-toggle', '#/');
    expect(owner.c.view('#/')).toContain('href="#/owner"');
  });
  it('opens and closes the account menu, and closes it when the screen changes', async () => {
    const s = await started();
    expect(s.c.view('#/')).toContain('aria-expanded="false"');
    s.c.click('menu-toggle', '#/');
    expect(s.c.menuIsOpen()).toBe(true);
    expect(s.c.view('#/')).toContain('id="account-panel"');
    s.c.click('theme-dark', '#/');
    expect(s.c.menuIsOpen()).toBe(true); // a colour choice keeps the menu open
    s.c.click('menu-close', '#/');
    expect(s.c.menuIsOpen()).toBe(false);
    s.c.click('menu-toggle', '#/');
    s.c.routed();
    expect(s.c.menuIsOpen()).toBe(false);
  });
  it('shows the new-updates badge until Latest updates is opened, then keeps it off', async () => {
    const s = await started();
    expect(s.c.view('#/')).toContain('avatar-dot');
    expect(s.c.view('#/updates')).toContain('Latest updates');
    expect(s.c.view('#/')).not.toContain('avatar-dot');
    expect(s.saved.get('tapline.updatesSeen')).toBeTruthy();
  });
  it('shows who is signed in on Settings, with the colour and layout choices', async () => {
    const s = await started();
    const html = s.c.view('#/settings');
    expect(html).toContain('<h1>Settings</h1>');
    expect(html).toContain('me@x.org');
    expect(html).toContain('data-action="theme-auto"');
    expect(html).toContain('data-action="view-auto"');
  });
  it('no longer puts the colour and layout choices at the bottom of Today', async () => {
    const s = await started();
    expect(s.c.view('#/')).not.toContain('home-more');
    expect(s.c.view('#/')).not.toContain('data-action="view-auto"');
  });
  it('names what is waiting, in plain words', async () => {
    const s = await started();
    s.setPending(3);
    expect(s.c.view('#/')).toContain('Sending 3 saved entries');
    s.setOnline(false);
    expect(s.c.view('#/')).toContain('Saved on this phone, will send when you have signal');
  });
  it('shares a fresh forecast and shows it', async () => {
    const s = await started();
    expect(s.store.saveWeather).toHaveBeenCalledWith(forecast.days);
    expect(s.c.view('#/outlook')).toContain('data-day="2027-02-05"');
  });
  it('stops listening when told to', async () => {
    const s = await started();
    s.c.stop();
    expect(s.stopped.sort()).toEqual(['events', 'pending', 'properties', 'sites', 'soon', 'weather']);
  });
});

describe('logging', () => {
  it('logs a tap at once with the season', async () => {
    const s = await started();
    s.c.click('tree-tap', '#/tree/t1');
    await tick();
    expect(s.treeLog).toEqual([{ id: expect.any(String), treeId: 't1', season: '2026-27', kind: 'tap' }]);
    expect(s.c.view('#/tree/t1')).toContain('Saved');
  });
  it('asks before removing a tap, because it cannot be undone', async () => {
    const s = await started();
    s.c.click('tree-remove', '#/tree/t1');
    expect(s.treeLog).toEqual([]);
    expect(s.c.view('#/tree/t1')).toContain('cannot be undone');
    s.c.submit('entry', {}, '#/tree/t1');
    await tick();
    expect(s.treeLog).toMatchObject([{ kind: 'remove' }]);
  });
  it('needs words for a note and keeps them', async () => {
    const s = await started('expert');
    s.c.click('tree-note', '#/tree/t1');
    s.c.submit('entry', { note: '  ' }, '#/tree/t1');
    expect(s.treeLog).toEqual([]);
    expect(s.c.view('#/tree/t1')).toContain('Type a few words or add a photo first');
    s.c.submit('entry', { note: ' split bark ' }, '#/tree/t1');
    await tick();
    expect(s.treeLog).toMatchObject([{ kind: 'note', note: 'split bark' }]);
  });
  it('saves tap details on a measurement, refuses nonsense, and needs something entered', async () => {
    const s = await started('operator');
    s.c.click('tree-measure', '#/tree/t1');
    s.c.submit('entry', { holes: '9' }, '#/tree/t1');
    expect(s.treeLog).toEqual([]);
    expect(s.c.view('#/tree/t1')).toContain('Tap holes');
    s.c.submit('entry', {}, '#/tree/t1');
    expect(s.treeLog).toEqual([]);
    s.c.submit('entry', { holes: '2', heightIn: '36', system: 'gravity', sapGal: '1.5' }, '#/tree/t1');
    await tick();
    expect(s.treeLog).toMatchObject([{ kind: 'measure', holes: 2, heightIn: 36, system: 'gravity', sapGal: 1.5 }]);
  });
  it('gives the owner the season timeline on the Tank screen, from the same data as Numbers', async () => {
    const ev = [{ id: 'e1', treeId: 't1', season: '2026-27', kind: 'tap' as const, at: Date.parse('2027-02-01T20:00:00Z'), by: 'u', role: 'owner' as const }];
    const owner = await started('owner', ev);
    expect(owner.c.view('#/tank')).toContain('First taps');
    const operator = await started('operator', ev);
    expect(operator.c.view('#/tank')).not.toContain('This season');
  });

  it('collects gallons at the tank and refuses a bad number', async () => {
    const s = await started();
    s.c.click('log-collect', '#/tank');
    expect(s.c.view('#/tank')).toContain('inputmode="decimal"');
    s.c.submit('entry', { gallons: 'lots' }, '#/tank');
    expect(s.tankLog).toEqual([]);
    s.c.submit('entry', { gallons: '12.5' }, '#/tank');
    await tick();
    expect(s.tankLog).toMatchObject([{ tankId: 'tk', kind: 'collect', gallons: 12.5 }]);
  });
  it('keeps a Brix reading on a collection, refuses a bad one, and leaves it off when blank', async () => {
    const s = await started();
    s.c.click('log-collect', '#/tank');
    s.c.submit('entry', { gallons: '3', brix: 'sweet' }, '#/tank');
    expect(s.tankLog).toEqual([]);
    s.c.submit('entry', { gallons: '3', brix: '1.45' }, '#/tank');
    expect(s.tankLog).toEqual([]);
    s.c.submit('entry', { gallons: '3', brix: '1.4' }, '#/tank');
    await tick();
    expect(s.tankLog).toMatchObject([{ kind: 'collect', gallons: 3, brix: 1.4 }]);
    s.c.click('log-collect', '#/tank');
    s.c.submit('entry', { gallons: '2', brix: '' }, '#/tank');
    await tick();
    expect(s.tankLog[1]).not.toHaveProperty('brix');
  });
  it('logs a boil: sap boiled and syrup made, and refuses syrup that is not less than the sap', async () => {
    const s = await started();
    s.c.click('log-boil', '#/tank');
    expect(s.c.view('#/tank')).toContain('name="syrup"');
    s.c.submit('entry', { gallons: '40', syrup: '' }, '#/tank');
    s.c.submit('entry', { gallons: '40', syrup: '40' }, '#/tank');
    s.c.submit('entry', { gallons: 'lots', syrup: '1' }, '#/tank');
    expect(s.tankLog).toEqual([]);
    s.c.submit('entry', { gallons: '40', syrup: '1', note: 'Evaporator, good run' }, '#/tank');
    await tick();
    expect(s.tankLog).toMatchObject([{ tankId: 'tk', kind: 'boil', gallons: 40, syrup: 1, note: 'Evaporator, good run' }]);
  });
  it('saves one entry when the button is hit twice', async () => {
    const s = await started();
    s.c.click('log-collect', '#/tank');
    s.c.submit('entry', { gallons: '1' }, '#/tank');
    s.c.submit('entry', { gallons: '1' }, '#/tank');
    await tick();
    expect(s.tankLog).toHaveLength(1);
  });
  it('drops an open form when the screen changes', async () => {
    const s = await started();
    s.c.click('log-collect', '#/tank');
    s.c.routed();
    expect(s.c.view('#/tank')).not.toContain('data-form="entry"');
  });
  it("records spot on with today's score, and asks for a number when not", async () => {
    const s = await started();
    s.c.click('flow-spot-on', '#/outlook');
    await tick();
    expect(s.tankLog).toMatchObject([{ kind: 'flow', flow: 10, forecastMatch: 'spot' }]);
    s.c.click('flow-not-so-much', '#/outlook');
    expect(s.c.view('#/outlook')).toContain('data-action="flow-pick"');
    s.c.click('flow-pick', '#/outlook', { value: '3' });
    await tick();
    expect(s.tankLog[1]).toMatchObject({ kind: 'flow', flow: 3, forecastMatch: 'off' });
  });
  it('tells the person when the server refuses an entry', async () => {
    const s = await started();
    s.c.notify('The server refused an entry.');
    expect(s.c.view('#/')).toContain('The server refused an entry.');
  });
});

describe('safety', () => {
  it('refuses to sign out while entries are still waiting', async () => {
    const s = await started();
    expect(s.c.canSignOut()).toBe(true);
    s.setPending(1);
    expect(s.c.canSignOut()).toBe(false);
    expect(s.c.view('#/')).toContain('not been sent');
  });
  it('keeps a refusal on screen across screens until it is dismissed', async () => {
    const s = await started();
    s.c.notify('The server refused an entry.');
    s.c.routed();
    expect(s.c.view('#/tank')).toContain('The server refused an entry.');
    s.c.click('dismiss', '#/tank');
    expect(s.c.view('#/tank')).not.toContain('refused');
  });
  it('counts a double tap on a one-tap button once', async () => {
    const s = await started();
    s.c.click('tree-tap', '#/tree/t1');
    s.c.click('tree-tap', '#/tree/t1');
    await tick();
    expect(s.treeLog).toHaveLength(1);
  });
});

describe('owner', () => {
  it('downloads the export, remembers the day, and only then stops nagging', async () => {
    const s = await started('owner');
    expect(s.c.view('#/owner')).toContain('Time to save a copy');
    s.c.click('export-all', '#/owner');
    await tick();
    expect(s.downloads.map((d) => d.name)).toContain('tapline-2027-02-05.json');
    expect(s.downloads.map((d) => d.name)).toContain('tapline-2027-02-05-trees.csv');
    expect(s.downloads).toHaveLength(9);
    expect(s.saved.get('tapline.lastExportAt')).toBe(String(NOW));
    expect(s.c.view('#/owner')).not.toContain('Time to save a copy');
  });
  it('the owner opening People closes old invites once; others never do', async () => {
    const o = await started('owner');
    o.c.view('#/owner');
    await tick();
    o.c.view('#/owner');
    await tick();
    expect(o.admin.spendOldInvites).toHaveBeenCalledTimes(1);
    const op = await started('operator');
    op.c.view('#/');
    await tick();
    expect(op.admin.spendOldInvites).not.toHaveBeenCalled();
  });
  it('makes the anonymous research files as one zip and does not count them as the backup', async () => {
    const s = await started('owner');
    s.c.submit('research-files', { units: 'imperial' }, '#/owner');
    await tick();
    expect(s.downloads.map((d) => d.name)).toEqual(['tapline-research-2027-02-05.zip']);
    const zip = Buffer.from(s.downloads[0]!.data!);
    for (const f of ['README.txt', 'collections.csv', 'readings.csv', 'taps.csv', 'trees.csv']) expect(zip.includes(Buffer.from(f))).toBe(true);
    expect(s.saved.has('tapline.lastExportAt')).toBe(false);
    expect(s.c.view('#/owner')).toContain('tapline-research-2027-02-05.zip');
  });
  it('exports photos a page at a time in their own files and lists them by size only', async () => {
    const s = await started('owner');
    const jpeg = (n: number) => `data:image/jpeg;base64,${'A'.repeat(n)}`;
    s.admin.exportData.mockImplementationOnce(async (now: number, onPage?: (p: unknown[], n: number) => void) => {
      onPage?.([{ id: 'p1', at: 1, by: 'u', role: 'operator', data: jpeg(8) }], 1);
      onPage?.([{ id: 'p2', at: 2, by: 'u', role: 'operator', data: jpeg(8) }], 2);
      return { exportedAt: now, trees: [], lines: [], tanks: [], treeEvents: [], tankEvents: [], weatherDays: [], auditLog: [], photos: [],
        photoSummaries: [{ id: 'p1', at: 1, by: 'u', role: 'operator', bytes: 6 }, { id: 'p2', at: 2, by: 'u', role: 'operator', bytes: 6 }] };
    });
    s.c.click('export-all', '#/owner');
    await tick();
    const names = s.downloads.map((d) => d.name);
    expect(names).toContain('tapline-2027-02-05-photos-1.json');
    expect(names).toContain('tapline-2027-02-05-photos-2.json');
    const main = JSON.parse(s.downloads.find((d) => d.name === 'tapline-2027-02-05.json')!.text);
    expect(main.photos).toEqual([expect.objectContaining({ id: 'p1', bytes: 6 }), expect.objectContaining({ id: 'p2', bytes: 6 })]);
    expect(JSON.stringify(main)).not.toContain('base64');
  });
  it('does not claim a copy when the export failed', async () => {
    const s = await started('owner');
    s.admin.exportData.mockRejectedValueOnce(new Error('denied'));
    s.c.click('export-all', '#/owner');
    await tick();
    expect(s.saved.has('tapline.lastExportAt')).toBe(false);
    expect(s.c.view('#/owner')).toContain('did not work');
  });
  it('says admin needs signal instead of waiting forever', async () => {
    const s = await started('owner');
    s.setOnline(false);
    s.c.click('export-all', '#/owner');
    s.c.submit('invite', { email: 'a@b.co', role: 'expert' }, '#/owner');
    await tick();
    expect(s.admin.exportData).not.toHaveBeenCalled();
    expect(s.admin.inviteUser).not.toHaveBeenCalled();
    expect(s.c.view('#/owner')).toContain('need signal');
  });
  it('lists people without a button to turn yourself off, names escaped', async () => {
    const s = await started('owner');
    s.c.view('#/owner');
    await tick();
    const html = s.c.view('#/owner');
    expect(html).toContain('&lt;b&gt;@x.org');
    expect(html.match(/data-action="disable-user"/g)).toHaveLength(1);
    s.c.click('disable-user', '#/owner', { uid: 'u2' });
    await tick();
    expect(s.admin.setDisabled).toHaveBeenCalledWith('u2', true);
  });
  it('edits a person: opens their row, saves name and role, and a non-owner cannot', async () => {
    const s = await started('owner');
    s.c.view('#/owner');
    await tick();
    s.c.click('edit-person', '#/owner', { email: 'u2@x.org' });
    s.c.submit('edit-person', { name: 'Sam', role: 'expert' }, '#/owner');
    await tick();
    expect(s.admin.updatePerson).toHaveBeenCalledWith('u2@x.org', { name: 'Sam', role: 'expert' });
    const op = await started('operator');
    op.c.click('edit-person', '#/owner', { email: 'u2@x.org' });
    op.c.submit('edit-person', { name: 'Sam', role: 'owner' }, '#/owner');
    await tick();
    expect(op.admin.updatePerson).not.toHaveBeenCalled();
  });
  it('Coming soon: the owner adds, edits and deletes (delete asks first); others cannot', async () => {
    const s = await started('owner');
    expect(s.c.view('#/updates')).toContain('data-action="soon-add"');
    s.c.click('soon-add', '#/updates');
    expect(s.c.view('#/updates')).toContain('data-form="soon"');
    s.c.submit('soon', { title: 'New thing', about: 'Soon.' }, '#/updates');
    await tick();
    expect(s.admin.saveSoon).toHaveBeenCalledWith({ id: undefined, at: undefined, title: 'New thing', about: 'Soon.' }, expect.any(Array));
    s.c.click('soon-delete-yes', '#/updates', { id: 'tidy' });
    await tick();
    expect(s.admin.removeSoon).not.toHaveBeenCalled(); // no yes asked for yet
    s.c.click('soon-delete', '#/updates', { id: 'tidy' });
    expect(s.c.view('#/updates')).toContain('Delete this entry for good?');
    s.c.click('soon-delete-yes', '#/updates', { id: 'tidy' });
    await tick();
    expect(s.admin.removeSoon).toHaveBeenCalledWith('tidy', expect.any(Array));
    const op = await started('operator');
    expect(op.c.view('#/updates')).not.toContain('soon-add');
    op.c.click('soon-add', '#/updates');
    op.c.submit('soon', { title: 'x', about: 'y' }, '#/updates');
    await tick();
    expect(op.admin.saveSoon).not.toHaveBeenCalled();
  });
  it('an operator imports, attaches photos and makes research files; owner-only work stays refused', async () => {
    const s = await started('operator');
    s.c.importGpx('<gpx/>', '#/gaia');
    await tick();
    s.c.submit('research-files', { units: 'imperial' }, '#/gaia');
    await tick();
    expect(s.admin.importGaia).toHaveBeenCalled();
    expect(s.admin.researchData).toHaveBeenCalled();
    s.c.click('export-all', '#/gaia');
    s.c.submit('invite', { email: 'a@b.co', role: 'expert' }, '#/gaia');
    await tick();
    expect(s.admin.exportData).not.toHaveBeenCalled();
    expect(s.admin.inviteUser).not.toHaveBeenCalled();
    expect(s.c.view('#/gaia')).toContain('Make research files');
    expect(s.c.view('#/gaia')).not.toContain('data-action="export-all"');
  });
  it('invites, imports and exports for Gaia', async () => {
    const s = await started('owner');
    s.c.submit('invite', { email: 'a@b.co', role: 'expert' }, '#/owner');
    await tick();
    expect(s.admin.inviteUser).toHaveBeenCalledWith('a@b.co', 'expert', '');
    s.c.importGpx('<gpx/>', '#/owner');
    await tick();
    expect(s.c.view('#/owner')).toContain('46 new');
    s.c.click('export-gaia', '#/owner');
    await tick();
    expect(s.downloads.map((d) => d.name)).toContain('tapline-2027-02-05.gpx');
    expect(s.c.view('#/owner')).toContain('new folder');
  });
  it('attaches Gaia photos to the nearest tree, skipping ones with no position, far ones and repeats', async () => {
    const s = await started('owner');
    const near = new Blob(['x']);
    const head = (lat: number, lon: number) => jpegWithGps(lat, lon);
    s.c.importPhotos([
      { head: head(44.10001, 121.5), blob: near }, // a few metres from the tree at 44.1, -121.5
      { head: head(44.2, 121.5), blob: near }, // far away
      { head: Uint8Array.from([1, 2, 3]), blob: near }, // no EXIF
    ]);
    await tick();
    expect(s.treeLog).toHaveLength(1);
    expect(s.treeLog[0]).toMatchObject({ treeId: 't1', kind: 'note', photoIds: ['ph1'], note: 'Gaia photo 2026-08-16 10:32:46' });
    expect(s.c.view('#/owner')).toContain('Attached 1 photo to 1 tree. Skipped 2: 1 had no GPS position, 1 was not within 25 m of a tree.');
  });
  it('does not attach a Gaia photo twice', async () => {
    const s = await started('owner', [{ id: 'e1', treeId: 't1', season: '2026-27', kind: 'note', at: 1, by: 'me', role: 'owner', note: 'Gaia photo 2026-08-16 10:32:46' } as TreeEvent]);
    s.c.importPhotos([{ head: jpegWithGps(44.10001, 121.5), blob: new Blob(['x']) }]);
    await tick();
    expect(s.treeLog).toHaveLength(0);
    expect(s.c.view('#/owner')).toContain('Attached 0 photos to 0 trees. Skipped 1: 1 was already attached.');
  });
  it('keeps going when one photo cannot be saved, and says how many failed', async () => {
    const s = await started('owner');
    s.shrink.mockRejectedValueOnce(new Error('bad file'));
    s.c.importPhotos([
      { head: jpegWithGps(44.10001, 121.5, '2026:08:16 10:00:00'), blob: new Blob(['x']) },
      { head: jpegWithGps(44.10001, 121.5, '2026:08:16 10:00:05'), blob: new Blob(['y']) },
    ]);
    await tick(); await tick();
    expect(s.treeLog).toHaveLength(1);
    expect(s.c.view('#/owner')).toContain('Attached 1 photo to 1 tree. 1 photo could not be read or saved.');
  });
  it('adds the zip reader\'s own skips (not photos, too large, damaged) to the final line', async () => {
    const s = await started('owner');
    s.c.importPhotos([{ head: jpegWithGps(44.10001, 121.5), blob: new Blob(['x']) }], { notPhotos: 2, tooLarge: 1, unreadable: 1 });
    await tick(); await tick();
    expect(s.c.view('#/owner')).toContain('Attached 1 photo to 1 tree. Skipped 3: 2 files were not a JPEG photo, 1 was over 40 MB. 1 photo could not be read or saved.');
  });
  it('lets only the owner and the operator attach photos', async () => {
    const s = await started('expert');
    s.c.importPhotos([{ head: jpegWithGps(44.10001, 121.5), blob: new Blob(['x']) }]);
    await tick();
    expect(s.treeLog).toHaveLength(0);
  });
  it('shows the season report with a download', async () => {
    const s = await started('owner');
    expect(s.c.view('#/owner/report')).toContain('<iframe'); // keel:allow-rule asserts the frame is present
    s.c.click('download-report', '#/owner/report');
    expect(s.downloads[0]!.name).toBe('tapline-season-2026-27.html');
  });
  it('is not reachable by an operator, even by address or action', async () => {
    const s = await started();
    expect(s.c.view('#/owner')).toContain('field-home');
    s.c.click('export-all', '#/');
    await tick();
    expect(s.admin.exportData).not.toHaveBeenCalled();
  });
});

describe('photos', () => {
  const pic = new Blob(['x'], { type: 'image/jpeg' });
  const withForm = async (role: 'owner' | 'operator' | 'expert' = 'operator', action = 'tree-problem') => {
    const s = await started(role);
    s.c.click(action, '#/tree/t1');
    return s;
  };
  it('shrinks and saves the photo, then logs the entry with its id', async () => {
    const s = await withForm();
    s.c.pickPhoto(pic, 'bark.jpg');
    expect(s.c.view('#/tree/t1')).toContain('Photo ready: bark.jpg');
    s.c.submit('entry', { note: 'split' }, '#/tree/t1');
    await tick();
    expect(s.shrink).toHaveBeenCalledTimes(1);
    expect(s.store.savePhoto).toHaveBeenCalledWith(PHOTO);
    expect(s.treeLog).toMatchObject([{ kind: 'problem', note: 'split', photoIds: ['ph1'] }]);
    expect(s.c.view('#/tree/t1')).not.toContain('data-form="entry"');
  });
  it('lets an expert add a photo to a note with no words', async () => {
    const s = await withForm('expert', 'tree-note');
    s.c.pickPhoto(pic, 'a.jpg');
    s.c.submit('entry', { note: '' }, '#/tree/t1');
    await tick();
    expect(s.treeLog).toMatchObject([{ kind: 'note', photoIds: ['ph1'] }]);
  });
  it('a double press saves one photo and one entry', async () => {
    const s = await withForm();
    s.c.pickPhoto(pic, 'a.jpg');
    s.c.submit('entry', { note: 'x' }, '#/tree/t1');
    s.c.submit('entry', { note: 'x' }, '#/tree/t1');
    await tick();
    expect(s.store.savePhoto).toHaveBeenCalledTimes(1);
    expect(s.treeLog).toHaveLength(1);
  });
  it('keeps the form open and says why when the photo cannot be shrunk', async () => {
    const s = await withForm();
    s.shrink.mockRejectedValueOnce(new Error('That photo is too big, even shrunk. Try another one.'));
    s.c.pickPhoto(pic, 'huge.jpg');
    s.c.submit('entry', { note: 'x' }, '#/tree/t1');
    await tick();
    expect(s.treeLog).toEqual([]);
    expect(s.c.view('#/tree/t1')).toContain('too big, even shrunk');
    expect(s.c.view('#/tree/t1')).toContain('data-form="entry"');
    s.c.submit('entry', { note: 'x' }, '#/tree/t1'); // and a second try is allowed
    await tick();
    expect(s.treeLog).toHaveLength(1);
  });
  it('turns away something that is not a picture, or is huge', async () => {
    const s = await withForm();
    s.c.pickPhoto(new Blob(['x'], { type: 'text/html' }), 'a.html');
    expect(s.c.view('#/tree/t1')).toContain('not a picture');
    s.c.pickPhoto({ type: 'image/jpeg', size: 41_000_000 } as Blob, 'big.jpg');
    expect(s.c.view('#/tree/t1')).toContain('too big');
    expect(s.c.view('#/tree/t1')).not.toContain('Photo ready');
  });
  it('lets the person choose a different photo', async () => {
    const s = await withForm();
    s.c.pickPhoto(pic, 'a.jpg');
    s.c.click('photo-clear', '#/tree/t1');
    expect(s.c.view('#/tree/t1')).toContain('type="file"');
  });
  it('has no photo field on the remove form', async () => {
    const s = await withForm('operator', 'tree-remove');
    expect(s.c.view('#/tree/t1')).not.toContain('type="file"');
  });
  it("shows a tree's photos on its sheet once they load, and says so while they do not", async () => {
    const ev = (id: string, at: number, photoIds: string[]): TreeEvent => ({ id, treeId: 't1', season: '2026-27', kind: 'problem', at, by: 'u', role: 'operator', photoIds });
    const s = await started('operator', [ev('e1', 1, ['ph1']), ev('e2', 2, ['not-here']), ev('e3', 3, ['other-tree'])].map((e) => (e.id === 'e3' ? { ...e, treeId: 't9' } : e)));
    expect(s.c.view('#/tree/t1')).toContain('Loading photo');
    await tick();
    const html = s.c.view('#/tree/t1');
    expect(html).toContain(`<img src="${PHOTO}"`);
    expect(html).toContain('Loading photo'); // 'not-here' has not reached this phone
    expect(s.store.loadPhoto).toHaveBeenCalledWith('ph1');
    expect(s.store.loadPhoto).not.toHaveBeenCalledWith('other-tree');
  });
  it('does not fetch photos for screens that do not show them', async () => {
    const s = await started('operator', [{ id: 'e1', treeId: 't1', season: '2026-27', kind: 'problem', at: 1, by: 'u', role: 'operator', photoIds: ['ph1'] }]);
    s.c.view('#/map');
    expect(s.store.loadPhoto).not.toHaveBeenCalled();
  });
});

describe('saving the map for offline', () => {
  const saveOk = () => vi.fn(async (urls: string[], onProgress: (p: { done: number; total: number; failed: number }) => void) => {
    onProgress({ done: urls.length, total: urls.length, failed: 0 });
    return { saved: urls.length, failed: 0, bytes: 123_456 };
  });
  it('saves Satellite and Topo tiles for the trees, shows the saved note, and remembers it', async () => {
    const saveOffline = saveOk();
    const s = setup('operator', [], {}, { saveOffline });
    s.c.start(); await tick();
    expect(s.c.view('#/map')).toContain('Save map for offline');
    s.c.click('offline-save', '#/map');
    await tick();
    const urls = saveOffline.mock.calls[0]![0] as string[];
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.some((u) => u.startsWith('https://imagery.oregonexplorer.info/'))).toBe(true);
    expect(urls.some((u) => u.startsWith('https://basemap.nationalmap.gov/'))).toBe(true);
    expect(urls.some((u) => u.includes('openstreetmap'))).toBe(false); // Street's server forbids bulk saving
    expect(s.c.view('#/map')).toContain('Works with no signal');
    expect(s.saved.get('tapline.offline')).toContain('"tiles":' + urls.length);
  });
  it('does not start with no signal, and says why', async () => {
    const saveOffline = saveOk();
    const s = setup('operator', [], {}, { saveOffline });
    s.c.start(); await tick();
    s.setOnline(false);
    s.c.click('offline-save', '#/map');
    await tick();
    expect(saveOffline).not.toHaveBeenCalled();
    expect(s.c.view('#/map')).toContain('Get signal to save the map.');
  });
  it('says some pictures failed when more than a tenth are missing, and keeps nothing recorded as complete', async () => {
    const s = setup('operator', [], {}, { saveOffline: vi.fn(async (urls: string[]) => ({ saved: 0, failed: urls.length, bytes: 0 })) });
    s.c.start(); await tick();
    s.c.click('offline-save', '#/map');
    await tick();
    expect(s.c.view('#/map')).toContain('Some pictures did not save');
  });
  it('removes the saved map and forgets the note', async () => {
    const removeOffline = vi.fn(async () => undefined);
    const s = setup('operator', [], { 'tapline.offline': JSON.stringify({ at: NOW, tiles: 10, bytes: 1000, layers: [] }) }, { removeOffline });
    s.c.start(); await tick();
    expect(s.c.view('#/map')).toContain('Works with no signal');
    s.c.click('offline-remove', '#/map');
    await tick();
    expect(removeOffline).toHaveBeenCalledTimes(1);
    expect(s.c.view('#/map')).toContain('Save map for offline');
  });
  it('stops when told: no note of a finished save', async () => {
    let seen: AbortSignal | undefined;
    const s = setup('operator', [], {}, { saveOffline: vi.fn((_u: string[], _p: unknown, signal: AbortSignal) => { seen = signal; return new Promise<{ saved: number; failed: number; bytes: number }>((r) => signal.addEventListener('abort', () => r({ saved: 3, failed: 0, bytes: 9 }))); }) });
    s.c.start(); await tick();
    s.c.click('offline-save', '#/map');
    expect(s.c.view('#/map')).toContain('offline-bar');
    s.c.click('offline-cancel', '#/map');
    await tick();
    expect(seen?.aborted).toBe(true);
    expect(s.saved.get('tapline.offline')).toBeUndefined();
  });
});

describe('changing several trees', () => {
  it('shows the Change several button to operators, not to experts', async () => {
    expect((await started('operator')).c.view('#/')).toContain('data-action="select-start"');
    expect((await started('expert')).c.view('#/')).not.toContain('select-start');
  });
  it('chooses a tree, taps it, and leaves choosing mode when everything saved', async () => {
    const s = await started('operator');
    s.c.click('select-start', '#/');
    s.c.click('pick-tree', '#/', { value: 't1' });
    expect(s.c.view('#/')).toContain('1 tree chosen');
    s.c.click('batch-tap', '#/');
    await tick();
    expect(s.treeLog).toHaveLength(1);
    expect(s.treeLog[0]).toMatchObject({ treeId: 't1', kind: 'tap' });
    const html = s.c.view('#/');
    expect(html).toContain('Tapped 1 tree.');
    expect(html).not.toContain('batch-bar');
  });
  it('ignores ids that are not trees, and a second press while saving', async () => {
    const s = await started('operator');
    s.c.click('select-start', '#/');
    s.c.click('pick-tree', '#/', { value: 'nope' });
    expect(s.c.view('#/')).toContain('Tap trees to choose them');
    s.c.click('pick-tree', '#/', { value: 't1' });
    s.c.click('batch-tap', '#/');
    s.c.click('batch-tap', '#/');
    await tick();
    expect(s.treeLog).toHaveLength(1);
  });
  it('writes nothing for a step that does not fit, and says so', async () => {
    const s = await started('operator');
    s.c.click('select-start', '#/');
    s.c.click('pick-tree', '#/', { value: 't1' });
    s.c.click('batch-pause', '#/'); // an untapped tree cannot be paused
    await tick();
    expect(s.treeLog).toHaveLength(0);
    expect(s.c.view('#/')).toContain('Nothing to do');
  });
  it('keeps the unsaved trees chosen when a save fails', async () => {
    const s = await started('operator');
    s.store.logTreeEvent.mockRejectedValueOnce(new Error('network'));
    s.c.click('select-start', '#/');
    s.c.click('pick-tree', '#/', { value: 't1' });
    s.c.click('batch-tap', '#/');
    await tick();
    const html = s.c.view('#/');
    expect(html).toContain('1 not saved');
    expect(html).toContain('1 tree chosen');
  });
  it('experts cannot start choosing even by sending the action', async () => {
    const s = await started('expert');
    s.c.click('select-start', '#/');
    s.c.click('pick-tree', '#/', { value: 't1' });
    s.c.click('batch-tap', '#/');
    await tick();
    expect(s.treeLog).toHaveLength(0);
  });
  it('leaves choosing mode when you go to another screen', async () => {
    const s = await started('operator');
    s.c.click('select-start', '#/');
    s.c.routed();
    expect(s.c.view('#/')).not.toContain('batch-bar');
  });
});

describe('layout choice on this device', () => {
  it('saves the choice, shows it, and keeps it for the next visit', async () => {
    const s = await started('operator');
    expect(s.c.viewPref()).toBe('auto');
    s.c.click('view-tablet', '#/');
    expect(s.c.viewPref()).toBe('tablet');
    expect(s.saved.get('tapline.view')).toBe('tablet');
    s.c.click('view-desktop', '#/');
    expect(s.c.viewPref()).toBe('desktop');
    expect(s.saved.get('tapline.view')).toBe('desktop');
    expect(s.c.view('#/settings')).toContain('data-action="view-desktop" aria-pressed="true"');
  });
  it('starts from the saved choice', () => {
    expect(setup('operator', [], { 'tapline.view': 'phone' }).c.viewPref()).toBe('phone');
    expect(setup('operator', [], { 'tapline.view': 'junk' }).c.viewPref()).toBe('auto');
  });
});

describe('colour choice on this device', () => {
  it('saves Auto, Light or Dark, shows it, and ignores junk', async () => {
    const s = await started('operator');
    expect(s.c.themePref()).toBe('auto');
    s.c.click('theme-dark', '#/');
    expect(s.c.themePref()).toBe('dark');
    expect(s.saved.get('tapline.theme')).toBe('dark');
    expect(s.c.view('#/settings')).toContain('data-action="theme-dark" aria-pressed="true"');
    expect(setup('operator', [], { 'tapline.theme': 'light' }).c.themePref()).toBe('light');
    expect(setup('operator', [], { 'tapline.theme': 'neon' }).c.themePref()).toBe('auto');
  });
});

describe('map: zoom, full screen and where you are', () => {
  const here = { lat: 44.1001, lon: -121.5, accuracyM: 8 };
  it('starts on Satellite, remembers the base map you pick, and ignores a name it does not know', async () => {
    const s = await started('operator');
    expect(s.c.view('#/map')).toContain('data-value="satellite" aria-pressed="true"');
    s.c.click('map-layer', '#/map', { value: 'topo' });
    expect(s.c.view('#/map')).toContain('data-value="topo" aria-pressed="true"');
    expect(s.saved.get('tapline.layer')).toBe('topo');
    s.c.click('map-layer', '#/map', { value: 'bogus' });
    expect(s.c.view('#/map')).toContain('data-value="topo" aria-pressed="true"');
    expect(s.c.mapModel()?.layer).toBe('topo');
  });
  it('picks a tree for the sheet (distance, directions, open) and closes it', async () => {
    const s = await started('operator');
    s.c.click('map-select', '#/map', { value: 't1' });
    const html = s.c.view('#/map');
    expect(html).toContain('map-sheet');
    expect(html).toContain('href="#/tree/t1"');
    expect(html).toContain('google.com/maps/dir/?api=1&destination=44.1,-121.5');
    expect(s.c.mapModel()?.selected).toBe('t1');
    s.c.click('map-select', '#/map', {});
    expect(s.c.view('#/map')).not.toContain('map-sheet');
    s.c.click('map-select', '#/map', { value: 'nope' });
    expect(s.c.mapModel()?.selected).toBeUndefined();
  });
  it('Next picks the nearest tree still to tap, and says so when all are done', async () => {
    const s = await started('operator');
    s.c.click('map-next', '#/map');
    expect(s.c.mapModel()?.selected).toBe('t1');
    const done = await started('operator', [{ id: 'e1', treeId: 't1', season: '2026-27', kind: 'tap', at: 1, by: 'u', role: 'operator' }]);
    done.c.click('map-next', '#/map');
    expect(done.c.view('#/map')).toContain('Every tree on the list is tapped.');
  });
  it('goes full screen and leaves it when the screen changes', async () => {
    const s = await started('operator');
    s.c.click('map-full', '#/map');
    expect(s.c.view('#/map')).toContain('map-wrap is-full');
    s.c.routed();
    expect(s.c.view('#/map')).not.toContain('is-full');
  });
  it('follows the phone, shows the blue dot and the distance, and stops on a second tap', async () => {
    let onFix: (h: typeof here) => void = () => {};
    const stopWatch = vi.fn();
    const s = setup('operator', [], {}, { watchPosition: (on) => { onFix = on; return stopWatch; } });
    s.c.start(); await tick();
    s.c.click('here-toggle', '#/map');
    expect(s.c.view('#/map')).toContain('Finding where you are');
    onFix(here);
    const map = s.c.view('#/map');
    expect(s.c.mapModel()?.here).toEqual(here);
    expect(s.c.mapModel()?.follow).toBe(true);
    expect(map).toContain('Nearest: Maple &lt;1&gt;');
    expect(s.c.view('#/trees')).toContain('tree-row-away');
    expect(s.c.view('#/tree/t1')).toContain('of you');
    s.c.click('here-toggle', '#/map');
    expect(stopWatch).toHaveBeenCalledTimes(1);
    expect(s.c.mapModel()?.here).toBeUndefined();
  });
  it('a drag takes the map off you; Find me follows again; the next press stops', async () => {
    let onFix: (h: typeof here) => void = () => {};
    const stopWatch = vi.fn();
    const s = setup('operator', [], {}, { watchPosition: (on) => { onFix = on; return stopWatch; } });
    s.c.start(); await tick();
    s.c.click('here-toggle', '#/map');
    onFix(here);
    s.c.click('map-unfollow', '#/map');
    expect(s.c.mapModel()?.follow).toBe(false);
    expect(s.c.mapModel()?.here).toEqual(here);
    s.c.click('here-toggle', '#/map');
    expect(s.c.mapModel()?.follow).toBe(true);
    expect(stopWatch).not.toHaveBeenCalled();
    s.c.click('here-toggle', '#/map');
    expect(stopWatch).toHaveBeenCalledTimes(1);
  });
  it('says so in words when the phone will not share where it is, and stops following', async () => {
    let fail: (why: string) => void = () => {};
    const stopWatch = vi.fn();
    const s = setup('operator', [], {}, { watchPosition: (_on, onError) => { fail = onError; return stopWatch; } });
    s.c.start(); await tick();
    s.c.click('here-toggle', '#/map');
    fail('Location is off for Tapline.');
    expect(s.c.view('#/map')).toContain('Location is off for Tapline.');
    expect(stopWatch).toHaveBeenCalled();
  });
  it('stops following when the app stops', async () => {
    const stopWatch = vi.fn();
    const s = setup('operator', [], {}, { watchPosition: () => stopWatch });
    s.c.start(); await tick();
    s.c.click('here-toggle', '#/map');
    s.c.stop();
    expect(stopWatch).toHaveBeenCalledTimes(1);
  });
});

describe('desktop tree table', () => {
  it('shows the picked tree in the panel and ignores a tree that is not on the list', async () => {
    const s = await started('operator');
    expect(s.c.view('#/trees')).toContain('Pick a tree');
    s.c.click('tree-peek', '#/trees', { value: 'nope' });
    expect(s.c.view('#/trees')).toContain('Pick a tree');
    s.c.click('tree-peek', '#/trees', { value: 't1' });
    expect(s.c.view('#/trees')).toContain('Open this tree');
  });
  it('sorts by a column, flips on a second tap, and ignores junk keys', async () => {
    const s = await started('operator');
    s.c.click('tree-sort', '#/trees', { value: 'ele' });
    expect(s.c.view('#/trees')).toMatch(/aria-sort="ascending"[^>]*><button[^>]*data-value="ele"/);
    s.c.click('tree-sort', '#/trees', { value: 'ele' });
    expect(s.c.view('#/trees')).toMatch(/aria-sort="descending"[^>]*><button[^>]*data-value="ele"/);
    s.c.click('tree-sort', '#/trees', { value: '<script>' });
    expect(s.c.view('#/trees')).toMatch(/aria-sort="descending"[^>]*><button[^>]*data-value="ele"/);
  });
});

describe('add a point where you stand', () => {
  const fix = { lat: 44.1002, lon: -121.5003, accuracyM: 6, altM: 812.4 };
  it('saves a point at the phone GPS spot with the same fields as an imported one', async () => {
    let onFix: (h: typeof fix) => void = () => {};
    const s = setup('operator', [], {}, { watchPosition: (on) => { onFix = on as never; return () => undefined; } });
    s.c.start(); await tick();
    expect(s.c.view('#/map')).toContain('data-action="add-point-open"');
    s.c.click('add-point-open', '#/map');
    expect(s.c.view('#/map')).toContain('Finding where you are');
    expect(s.c.view('#/map')).toContain('data-form="add-point"');
    onFix(fix);
    s.c.submit('add-point', { name: ' ', species: '', tapPlan: 'yes', dbh: '14.5', notes: ' by the gate ' }, '#/map');
    expect(s.store.addTree).toHaveBeenCalledTimes(1);
    const saved = (s.store.addTree as unknown as { mock: { calls: [Record<string, unknown>][] } }).mock.calls[0]![0];
    expect(saved).toMatchObject({ kind: 'tree', species: 'Big leaf maple', tapPlan: 'yes', dbhIn: 14.5, notes: 'by the gate', lat: 44.1002, lon: -121.5003, eleM: 812 });
    expect(String(saved.name)).toMatch(/^Point \d+$/);
    expect(typeof saved.id).toBe('string');
    expect(s.c.view('#/map')).not.toContain('data-form="add-point"');
  });
  it('will not save without a GPS fix, and keeps the form open with the reason', async () => {
    const s = setup('operator', [], {}, { watchPosition: () => () => undefined });
    s.c.start(); await tick();
    s.c.click('add-point-open', '#/map');
    s.c.submit('add-point', { name: 'Gate maple' }, '#/map');
    expect(s.store.addTree).not.toHaveBeenCalled();
    expect(s.c.view('#/map')).toContain('has not found where you are');
  });
  it('is for owners and operators only', async () => {
    const s = setup('expert', [], {}, { watchPosition: () => () => undefined });
    s.c.start(); await tick();
    expect(s.c.view('#/map')).not.toContain('add-point');
    s.c.click('add-point-open', '#/map');
    s.c.submit('add-point', { name: 'x' }, '#/map');
    expect(s.store.addTree).not.toHaveBeenCalled();
  });
  it('averages the readings taken while the form is open', async () => {
    let onFix: (h: typeof fix) => void = () => {};
    const s = setup('operator', [], {}, { watchPosition: (on) => { onFix = on as never; return () => undefined; } });
    s.c.start(); await tick();
    s.c.click('add-point-open', '#/map');
    onFix({ lat: 44.1, lon: -121.5, accuracyM: 3, altM: 800 });
    onFix({ lat: 44.10005, lon: -121.5, accuracyM: 3, altM: 804 });
    onFix({ lat: 44.10008, lon: -121.5, accuracyM: 80, altM: 900 });
    expect(s.c.view('#/map')).toContain('3 readings, good to about');
    s.c.submit('add-point', { name: 'Gate maple', eleFt: '' }, '#/map');
    const saved = (s.store.addTree as unknown as { mock: { calls: [Record<string, number>][] } }).mock.calls[0]![0];
    expect(saved.lat).toBeCloseTo(44.10003, 4);
    expect(saved.eleM).toBeGreaterThanOrEqual(800);
    expect(saved.eleM).toBeLessThanOrEqual(804);
  });
  it('counts seconds from the first reading and stops its timer when closed', async () => {
    vi.useFakeTimers();
    try {
      let t = NOW; let onFix: (h: typeof fix) => void = () => {};
      const s = setup('operator', [], {}, { now: () => t, watchPosition: (on) => { onFix = on as never; return () => undefined; } });
      s.c.start(); await vi.advanceTimersByTimeAsync(0);
      s.c.click('add-point-open', '#/map');
      onFix(fix);
      t += 9000; await vi.advanceTimersByTimeAsync(1000);
      expect(s.c.view('#/map')).toContain('value="9"');
      t += 30000;
      expect(s.c.view('#/map')).toContain('Steady. Ready to save.');
      s.c.click('add-point-cancel', '#/map');
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });
  it('keeps only readings from where you stand now: old ones and ones from before you walked are dropped', async () => {
    let t = NOW; let onFix: (h: { lat: number; lon: number; accuracyM: number; altM?: number }) => void = () => {};
    const s = setup('operator', [], {}, { now: () => t, watchPosition: (on) => { onFix = on as never; return () => undefined; } });
    s.c.start(); await tick();
    s.c.click('add-point-open', '#/map');
    onFix({ lat: 44.1, lon: -121.5, accuracyM: 3 });
    t += 2600; onFix({ lat: 44.1, lon: -121.5, accuracyM: 3 });
    expect(s.c.view('#/map')).toContain('2 readings');
    t += 2600; onFix({ lat: 44.1010, lon: -121.5, accuracyM: 3 }); // about 110 m away: they walked
    expect(s.c.view('#/map')).toContain('1 reading,');
    s.c.submit('add-point', { name: 'Far maple' }, '#/map');
    const saved = (s.store.addTree as unknown as { mock: { calls: [Record<string, number>][] } }).mock.calls[0]![0];
    expect(saved.lat).toBeCloseTo(44.101, 4);
  });
  it('will not save from stale readings once the GPS has been turned off', async () => {
    let onFix: (h: { lat: number; lon: number; accuracyM: number; altM?: number }) => void = () => {};
    const s = setup('operator', [], {}, { watchPosition: (on) => { onFix = on as never; return () => undefined; } });
    s.c.start(); await tick();
    s.c.click('add-point-open', '#/map');
    onFix(fix);
    s.c.click('here-toggle', '#/map'); // stops the GPS
    s.c.submit('add-point', { name: 'Ghost' }, '#/map');
    expect(s.store.addTree).not.toHaveBeenCalled();
  });
  it('closes the form when you leave the map', async () => {
    const s = setup('operator', [], {}, { watchPosition: () => () => undefined });
    s.c.start(); await tick();
    s.c.click('add-point-open', '#/map');
    s.c.routed('#/trees');
    expect(s.c.view('#/map')).not.toContain('data-form="add-point"');
  });
  it('warns once when the GPS height disagrees with the trees beside it, and a second Save keeps it', async () => {
    let onFix: (h: { lat: number; lon: number; accuracyM: number; altM?: number }) => void = () => {};
    const s = setup('operator', [], {}, { watchPosition: (on) => { onFix = on as never; return () => undefined; } });
    (s.store as unknown as { watchSites: unknown }).watchSites = (cb: (x: unknown) => void) => { cb({ trees: [{ ...tree, eleM: 800 }], lines: [], tanks: [tank] }); return () => undefined; };
    s.c.start(); await tick();
    const t0 = s.c.mapModel()!.trees[0]!;
    s.c.click('add-point-open', '#/map');
    onFix({ lat: t0.lat, lon: t0.lon, accuracyM: 3, altM: 9000 }); // far above any tree here
    s.c.submit('add-point', { name: 'High' }, '#/map');
    expect(s.store.addTree).not.toHaveBeenCalled();
    expect(s.c.view('#/map')).toContain('Press Save again to keep it');
    s.c.submit('add-point', { name: 'High' }, '#/map');
    expect(s.store.addTree).toHaveBeenCalledTimes(1);
  });
  it('will not save readings that went stale while the phone was asleep', async () => {
    let t = NOW; let onFix: (h: { lat: number; lon: number; accuracyM: number }) => void = () => {};
    const s = setup('operator', [], {}, { now: () => t, watchPosition: (on) => { onFix = on as never; return () => undefined; } });
    s.c.start(); await tick();
    s.c.click('add-point-open', '#/map');
    onFix({ lat: 44.1, lon: -121.5, accuracyM: 3 });
    t += 120_000; // the page was hidden for two minutes and no fresh reading has come
    s.c.submit('add-point', { name: 'Old spot' }, '#/map');
    expect(s.store.addTree).not.toHaveBeenCalled();
    expect(s.c.view('#/map')).toContain('has not found where you are');
  });
});

describe('the research report card keeps its choices', () => {
  it('keeps unticked sections and the Prepared for text after the report is made', async () => {
    const s = await started('owner');
    const all = s.c.view('#/owner');
    expect(all).toContain('name="sec_sugar" checked');
    s.c.submit('research-report', { sec_key: 'on', sec_bush: 'on', preparedFor: 'A "team" <b>' }, '#/owner');
    await tick(); await tick();
    const after = s.c.view('#/owner');
    expect(after).toContain('name="sec_key" checked');
    expect(after).not.toContain('name="sec_sugar" checked');
    expect(after).toContain('name="sec_sugar"');
    expect(after).toContain('value="A &quot;team&quot; &lt;b>"');
  });
});

describe('units, slope, measure, walk a line and the downhill check', () => {
  const line = { id: 'l1', name: 'Upper line', tankId: 'tk', route: [{ lat: 44.1, lon: -121.5 }, { lat: 44.1005, lon: -121.5 }, { lat: 44.101, lon: -121.5 }] };
  const withLines = (extra: Partial<ControllerDeps>) => {
    const base = setup('operator');
    const addLine = vi.fn(async () => undefined);
    const store = { ...base.store, addLine, watchSites: (cb: (s: any) => void) => { cb({ trees: [tree], lines: [line], tanks: [tank] }); return () => undefined; } };
    const s = setup('operator', [], {}, { store: store as never, ...extra });
    return { ...s, addLine };
  };
  describe('rename, delete and save one line', () => {
    const edited = (role: 'operator' | 'expert' = 'operator') => {
      const base = setup(role);
      const renameLine = vi.fn(async () => undefined);
      const removeLine = vi.fn(async () => undefined);
      const store = { ...base.store, addLine: vi.fn(async () => undefined), renameLine, removeLine, watchSites: (cb: (s: any) => void) => { cb({ trees: [tree], lines: [line], tanks: [tank] }); return () => undefined; } };
      const s = setup(role, [], {}, { store: store as never });
      return { ...s, renameLine, removeLine };
    };
    it('renames a line from its own row', async () => {
      const s = edited(); s.c.start(); await tick();
      s.c.click('line-rename', '#/map', { value: 'l1' });
      expect(s.c.view('#/map')).toContain('data-form="line-rename"');
      s.c.submit('line-rename', { id: 'l1', name: '  Lower line  ' }, '#/map');
      expect(s.renameLine).toHaveBeenCalledWith('l1', 'Lower line');
      expect(s.c.view('#/map')).not.toContain('data-form="line-rename"');
    });
    it('refuses an empty name', async () => {
      const s = edited(); s.c.start(); await tick();
      s.c.click('line-rename', '#/map', { value: 'l1' });
      s.c.submit('line-rename', { id: 'l1', name: '   ' }, '#/map');
      expect(s.renameLine).not.toHaveBeenCalled();
    });
    it('deletes only after a yes, and Keep it changes nothing', async () => {
      const s = edited(); s.c.start(); await tick();
      s.c.click('line-delete-yes', '#/map', { value: 'l1' });
      expect(s.removeLine).not.toHaveBeenCalled(); // no confirm asked yet
      s.c.click('line-delete', '#/map', { value: 'l1' });
      expect(s.c.view('#/map')).toContain('Yes, delete it');
      s.c.click('line-delete-cancel', '#/map', {});
      s.c.click('line-delete-yes', '#/map', { value: 'l1' });
      expect(s.removeLine).not.toHaveBeenCalled();
      s.c.click('line-delete', '#/map', { value: 'l1' });
      s.c.click('line-delete-yes', '#/map', { value: 'l1' });
      expect(s.removeLine).toHaveBeenCalledWith('l1');
    });
    it('shows an expert no edit buttons and ignores the actions', async () => {
      const s = edited('expert'); s.c.start(); await tick();
      expect(s.c.view('#/map')).not.toContain('data-action="line-delete"');
      s.c.click('line-delete', '#/map', { value: 'l1' });
      s.c.click('line-delete-yes', '#/map', { value: 'l1' });
      expect(s.removeLine).not.toHaveBeenCalled();
    });
    it('drops a half-open rename or delete when the screen changes', async () => {
      const s = edited(); s.c.start(); await tick();
      s.c.click('line-rename', '#/map', { value: 'l1' });
      s.c.routed('#/home');
      expect(s.c.view('#/map')).not.toContain('data-form="line-rename"');
      s.c.click('line-delete', '#/map', { value: 'l1' });
      s.c.routed('#/home');
      expect(s.c.view('#/map')).not.toContain('Yes, delete it');
    });
    it('drops the rename form and the yes when someone else removes that line', async () => {
      const base = setup('operator');
      let push: (x: any) => void = () => {};
      const store = { ...base.store, addLine: vi.fn(async () => undefined), renameLine: vi.fn(async () => undefined), removeLine: vi.fn(async () => undefined), watchSites: (cb: (s: any) => void) => { push = cb; cb({ trees: [tree], lines: [line], tanks: [tank] }); return () => undefined; } };
      const s = setup('operator', [], {}, { store: store as never });
      s.c.start(); await tick();
      s.c.click('line-rename', '#/map', { value: 'l1' });
      push({ trees: [tree], lines: [], tanks: [tank] });
      push({ trees: [tree], lines: [line], tanks: [tank] }); // it comes back under the same id
      expect(s.c.view('#/map')).not.toContain('data-form="line-rename"');
      s.c.click('line-delete', '#/map', { value: 'l1' });
      push({ trees: [tree], lines: [], tanks: [tank] });
      push({ trees: [tree], lines: [line], tanks: [tank] });
      expect(s.c.view('#/map')).not.toContain('Yes, delete it');
    });
    it('saves one line as its own GPX track', async () => {
      const s = edited(); s.c.start(); await tick();
      s.c.click('line-export', '#/map', { value: 'l1' });
      const f = s.downloads.at(-1)!;
      expect(f.name).toMatch(/^tapline-line-\d{4}-\d{2}-\d{2}-upper-line\.gpx$/);
      expect(f.text).toContain('<name>Upper line</name>');
      expect(f.text.match(/<trkpt /g)).toHaveLength(3);
      expect(f.text).not.toContain('<wpt');
    });
  });
  it('keeps the units choice on this device, defaults to imperial, and shows distances in it', async () => {
    const s = await started('operator');
    expect(s.c.view('#/settings')).toContain('data-action="units-imperial" aria-pressed="true"');
    s.c.click('units-metric', '#/settings');
    expect(s.saved.get('tapline.units')).toBe('metric');
    expect(s.c.view('#/settings')).toContain('data-action="units-metric" aria-pressed="true"');
    expect(s.c.mapModel()?.metric).toBe(true);
    s.c.click('units-imperial', '#/settings');
    expect(s.c.mapModel()?.metric).toBe(false);
  });
  it('turns slope shading on and off and remembers it', async () => {
    const s = await started('operator');
    expect(s.c.mapModel()?.slope).toBe(false);
    s.c.click('map-slope', '#/map');
    expect(s.c.mapModel()?.slope).toBe(true);
    expect(s.saved.get('tapline.slope')).toBe('on');
    expect(s.c.view('#/map')).toContain('Slope shading');
  });
  it('measures two places with the distance at once and the height difference when the ground heights arrive', async () => {
    const heights = vi.fn(async () => [120, 108]);
    const s = withLines({ terrain: { heights } });
    s.c.start(); await tick();
    s.c.click('map-measure', '#/map');
    s.c.click('measure-point', '#/map', { value: '44.1,-121.5' });
    expect(s.c.view('#/map')).toContain('Now tap the second place');
    s.c.click('measure-point', '#/map', { value: '44.101,-121.5' });
    await tick();
    const html = s.c.view('#/map');
    expect(html).toContain('apart');
    expect(html).toContain('39 ft lower');
    expect(s.c.mapModel()?.measure).toHaveLength(2);
    s.c.click('measure-clear', '#/map');
    expect(s.c.mapModel()?.measure).toHaveLength(0);
  });
  it('says the height difference needs signal when the ground heights cannot load', async () => {
    const s = withLines({ terrain: { heights: async () => null } });
    s.c.start(); await tick();
    s.c.click('map-measure', '#/map');
    s.c.click('measure-point', '#/map', { value: '44.1,-121.5' });
    s.c.click('measure-point', '#/map', { value: '44.101,-121.5' });
    await tick();
    expect(s.c.view('#/map')).toContain('needs signal');
  });
  it('checks a hose line for a climb and draws its profile', async () => {
    // far end low, sap end (nearer the tank) high: the tank is where the route ends in the test data, so heights rise along it only when asked to
    const s = withLines({ terrain: { heights: async (pts) => pts.map((_p, i) => 100 + (i === 3 ? 6 : 0) - i) } });
    s.c.start(); await tick();
    expect(s.c.view('#/map')).toContain('Check the downhill');
    s.c.click('line-check', '#/map', { value: 'l1' });
    await tick();
    const html = s.c.view('#/map');
    expect(html).toContain('line-chart');
    expect(html).toMatch(/Climbs about|Downhill the whole way|Nearly level/);
    expect(html).toContain('Walk it to be sure');
  });
  it('says so when the ground heights are not available', async () => {
    const s = withLines({ terrain: { heights: async () => null } });
    s.c.start(); await tick();
    s.c.click('line-check', '#/map', { value: 'l1' });
    await tick();
    expect(s.c.view('#/map')).toContain('Could not get the ground heights');
  });
  it('records a walked line from steady GPS fixes and saves it, and refuses a line that is too short', async () => {
    let onFix: (h: { lat: number; lon: number; accuracyM: number }) => void = () => {};
    let t = NOW;
    const s = withLines({ now: () => t, watchPosition: (on) => { onFix = on as never; return () => undefined; } });
    s.c.start(); await tick();
    s.c.click('record-toggle', '#/map');
    onFix({ lat: 44.1, lon: -121.5, accuracyM: 6 });
    onFix({ lat: 44.1, lon: -121.5, accuracyM: 6 }); // same place: not kept twice
    onFix({ lat: 44.1002, lon: -121.5, accuracyM: 80 }); // too unsteady: dropped
    expect(s.c.mapModel()?.track).toHaveLength(1);
    s.c.submit('record-line', { name: 'Walked' }, '#/map');
    expect(s.c.view('#/map')).toContain('Walk a little further');
    expect(s.addLine).not.toHaveBeenCalled();
    t += 60_000; onFix({ lat: 44.1005, lon: -121.5, accuracyM: 6 });
    t += 60_000; onFix({ lat: 44.101, lon: -121.5, accuracyM: 6 });
    s.c.submit('record-line', { name: 'Walked' }, '#/map');
    expect(s.addLine).toHaveBeenCalledTimes(1);
    const saved = (s.addLine.mock.calls[0] as unknown as [any])[0];
    expect(saved).toMatchObject({ name: 'Walked', tankId: 'tk' });
    expect(saved.route).toHaveLength(3);
    expect(saved.id).toMatch(/^line-/);
    expect(s.c.mapModel()?.track).toHaveLength(0);
  });
  it('drops a GPS jump no walker could make, and keeps the walk when the GPS drops or Hide me is pressed', async () => {
    let onFix: (h: { lat: number; lon: number; accuracyM: number }) => void = () => {};
    let onErr: (why: string) => void = () => {};
    const stop = vi.fn();
    let t = NOW;
    const s = withLines({ now: () => t, watchPosition: (on, err) => { onFix = on as never; onErr = err as never; return stop; } });
    s.c.start(); await tick();
    s.c.click('record-toggle', '#/map');
    onFix({ lat: 44.1, lon: -121.5, accuracyM: 5 });
    t += 5_000; onFix({ lat: 44.1002, lon: -121.5, accuracyM: 5 }); // 22 m in 5 s: a brisk walk, kept
    t += 1_000; onFix({ lat: 44.103, lon: -121.5, accuracyM: 5 }); // 300 m in 1 s: a glitch, dropped
    expect(s.c.mapModel()?.track).toHaveLength(2);
    s.c.click('here-toggle', '#/map'); // Hide me during a walk must not switch the GPS off
    expect(stop).not.toHaveBeenCalled();
    t += 10_000; onFix({ lat: 44.1006, lon: -121.5, accuracyM: 5 });
    expect(s.c.mapModel()?.track).toHaveLength(3);
    s.c.click('record-toggle', '#/map'); // pressing the button mid-walk must not throw the walk away
    expect(s.c.mapModel()?.track).toHaveLength(3);
    expect(s.c.view('#/map')).toContain('still walking');
    onErr('Location is blocked.');
    expect(s.c.mapModel()?.track).toHaveLength(3); // the points are kept
    expect(s.c.view('#/map')).toContain('so far are kept');
    s.c.click('record-toggle', '#/map'); // resumes, does not end the walk
    expect(s.c.mapModel()?.track).toHaveLength(3);
    t += 600_000; onFix({ lat: 44.102, lon: -121.5, accuracyM: 5 }); // a long pause then a far point is fine: first point after resuming
    expect(s.c.mapModel()?.track).toHaveLength(4);
  });
  it('Hide me during a walk hides the marker but keeps recording, and Find me brings it back', async () => {
    let onFix: (h: { lat: number; lon: number; accuracyM: number }) => void = () => {};
    const stop = vi.fn();
    let t = NOW;
    const s = withLines({ now: () => t, watchPosition: (on) => { onFix = on as never; return stop; } });
    s.c.start(); await tick();
    s.c.click('record-toggle', '#/map');
    onFix({ lat: 44.1, lon: -121.5, accuracyM: 5 });
    expect(s.c.mapModel()?.hideMe).toBe(false);
    s.c.click('map-unfollow', '#/map'); // dragging the map only stops following: the dot stays and the page still knows where you are
    expect(s.c.mapModel()?.hideMe).toBe(false);
    expect(s.c.mapModel()?.here).toBeDefined();
    s.c.click('here-toggle', '#/map'); // follow is off, so this one is Find me
    s.c.click('here-toggle', '#/map'); // this one hides the dot
    expect(s.c.mapModel()?.hideMe).toBe(true);
    expect(s.c.mapModel()?.here).toBeDefined(); // the fix itself is kept for Add a point and the status line
    t += 20_000; onFix({ lat: 44.1004, lon: -121.5, accuracyM: 5 });
    expect(s.c.mapModel()?.track).toHaveLength(2);
    expect(stop).not.toHaveBeenCalled();
    s.c.click('here-toggle', '#/map'); // Find me
    expect(s.c.mapModel()?.hideMe).toBe(false);
  });
  it('a walk comes back after the page reloads, with its points, and carries on from Walk a line', async () => {
    let onFix: (h: { lat: number; lon: number; accuracyM: number }) => void = () => {};
    let t = NOW;
    const a = withLines({ now: () => t, watchPosition: (on) => { onFix = on as never; return () => undefined; } });
    a.c.start(); await tick();
    a.c.click('record-toggle', '#/map');
    onFix({ lat: 44.1, lon: -121.5, accuracyM: 5 });
    t += 20_000; onFix({ lat: 44.1004, lon: -121.5, accuracyM: 5 });
    const kept = a.saved.get('tapline.walk')!;
    expect(JSON.parse(kept).pts).toHaveLength(2);
    // The page reloads: a new controller on the same storage.
    const c = setupWithStorage(kept, () => t + 60_000, (on) => { onFix = on as never; });
    c.c.start(); await tick();
    expect(c.c.mapModel()?.track).toHaveLength(2);
    expect(c.c.view('#/map')).toContain('Your walk was kept: 2 points');
    c.c.click('here-toggle', '#/map'); // Find me alone does not add to the waiting walk
    onFix({ lat: 44.2, lon: -121.5, accuracyM: 5 });
    expect(c.c.mapModel()?.track).toHaveLength(2);
    c.c.click('here-toggle', '#/map');
    c.c.click('record-toggle', '#/map'); // resumes
    onFix({ lat: 44.1009, lon: -121.5, accuracyM: 5 });
    expect(c.c.mapModel()?.track).toHaveLength(3);
    c.c.click('record-cancel', '#/map');
    expect(JSON.parse(c.saved.get('tapline.walk')!).pts).toHaveLength(0);
  });
  it('signing out wipes the saved walk points from the phone', async () => {
    let onFix: (h: { lat: number; lon: number; accuracyM: number }) => void = () => {};
    let t = NOW;
    const a = withLines({ now: () => t, watchPosition: (on) => { onFix = on as never; return () => undefined; } });
    a.c.start(); await tick();
    a.c.click('record-toggle', '#/map');
    onFix({ lat: 44.1, lon: -121.5, accuracyM: 5 });
    t += 20_000; onFix({ lat: 44.1004, lon: -121.5, accuracyM: 5 });
    expect(JSON.parse(a.saved.get('tapline.walk')!).pts).toHaveLength(2);
    a.c.forgetWalk();
    expect(JSON.parse(a.saved.get('tapline.walk')!).pts).toHaveLength(0);
    const again = setupWithStorage(a.saved.get('tapline.walk')!, () => t, () => undefined);
    again.c.start(); await tick();
    expect(again.c.view('#/map')).not.toContain('Your walk was kept');
  });
  it('a GPS drop while the dot is hidden does not leave it hidden: Find me shows it again', async () => {
    let onFix: (h: { lat: number; lon: number; accuracyM: number }) => void = () => {};
    let fail: (why: string) => void = () => {};
    const s = withLines({ now: () => NOW, watchPosition: (on, onError) => { onFix = on as never; fail = onError as never; return () => undefined; } });
    s.c.start(); await tick();
    s.c.click('record-toggle', '#/map');
    onFix({ lat: 44.1, lon: -121.5, accuracyM: 5 });
    s.c.click('here-toggle', '#/map'); // follow on, walking: this hides the dot
    expect(s.c.mapModel()?.hideMe).toBe(true);
    fail('The GPS lost the signal.');
    expect(s.c.mapModel()?.hideMe).toBe(false);
    s.c.click('here-toggle', '#/map'); // Find me
    onFix({ lat: 44.1002, lon: -121.5, accuracyM: 5 });
    expect(s.c.mapModel()?.hideMe).toBe(false);
    expect(s.c.mapModel()?.here).toBeDefined();
  });
  it('does not bring back a walk saved by someone else', async () => {
    const other = JSON.stringify({ at: NOW, uid: 'someone-else', pts: [{ lat: 44.1, lon: -121.5 }, { lat: 44.101, lon: -121.5 }] });
    const s = setupWithStorage(other, () => NOW, () => undefined);
    s.c.start(); await tick();
    expect(s.c.mapModel()?.track).toHaveLength(0);
  });
  it('does not bring back a walk older than 12 hours', async () => {
    const old = JSON.stringify({ at: NOW - 13 * 3_600_000, uid: 'me', pts: [{ lat: 44.1, lon: -121.5 }, { lat: 44.101, lon: -121.5 }] });
    const stale = setupWithStorage(old, () => NOW, () => undefined);
    stale.c.start(); await tick();
    expect(stale.c.mapModel()?.track).toHaveLength(0);
  });
  it('a bad first point does not freeze the walk: two fixes that agree on a new place are trusted', async () => {
    let onFix: (h: { lat: number; lon: number; accuracyM: number }) => void = () => {};
    let t = NOW;
    const s = withLines({ now: () => t, watchPosition: (on) => { onFix = on as never; return () => undefined; } });
    s.c.start(); await tick();
    s.c.click('record-toggle', '#/map');
    onFix({ lat: 44.2, lon: -121.5, accuracyM: 5 }); // a bounced first fix, 11 km off
    t += 2_000; onFix({ lat: 44.1, lon: -121.5, accuracyM: 5 }); // the real place: looks like a jump, waits
    expect(s.c.mapModel()?.track).toHaveLength(1);
    t += 2_000; onFix({ lat: 44.10001, lon: -121.5, accuracyM: 5 }); // the next fix agrees: the first point was the bad one
    expect(s.c.mapModel()?.track).toEqual([{ lat: 44.10001, lon: -121.5 }]);
  });
  it('puts a measure point where you stand, with no tap on the map', async () => {
    let onFix: (h: { lat: number; lon: number; accuracyM: number }) => void = () => {};
    const s = withLines({ watchPosition: (on) => { onFix = on as never; return () => undefined; }, terrain: { heights: async () => [10, 10] } });
    s.c.start(); await tick();
    s.c.click('here-toggle', '#/map'); onFix({ lat: 44.1, lon: -121.5, accuracyM: 5 });
    s.c.click('map-measure', '#/map');
    expect(s.c.view('#/map')).toContain('data-action="measure-here"');
    s.c.click('measure-here', '#/map');
    expect(s.c.mapModel()?.measure).toHaveLength(1);
  });
  it('keeps only the newest answer for a line, and turns the GPS off again after a walk it started', async () => {
    const stop = vi.fn();
    let release: (v: number[] | null) => void = () => {};
    let calls = 0;
    const s = withLines({ watchPosition: () => stop, terrain: { heights: (pts) => (++calls === 1 ? new Promise((r) => { release = r; }) : Promise.resolve(pts.map(() => 5))) } });
    s.c.start(); await tick();
    s.c.click('line-check', '#/map', { value: 'l1' });
    s.c.click('line-check', '#/map', { value: 'l1' });
    await tick();
    release(null); await tick();
    expect(s.c.view('#/map')).toContain('line-chart'); // the late failure did not replace the good answer
    s.c.click('record-toggle', '#/map');
    s.c.click('record-cancel', '#/map');
    expect(stop).toHaveBeenCalledTimes(1);
  });
  it('does not offer walking a line to an expert', async () => {
    const s = await started('expert');
    expect(s.c.view('#/map')).not.toContain('Walk a line');
  });
});

describe('map: facing arrow and photo pins', () => {
  const here = { lat: 44.1001, lon: -121.5, accuracyM: 8 };
  const withPhoto = (): TreeEvent => ({ id: 'e1', treeId: 't1', season: '2026-27', kind: 'problem', at: 1, by: 'u', role: 'operator', photoIds: ['ph1'] });
  it('marks a tree with a photo and loads a photo only for the selected tree', async () => {
    const s = await started('operator', [withPhoto()]);
    expect(s.c.mapModel()?.badges).toEqual(['t1']);
    s.c.view('#/map');
    expect(s.store.loadPhoto).not.toHaveBeenCalled(); // nothing selected: nothing fetched
    s.c.click('map-select', '#/map', { value: 't1' });
    expect(s.c.view('#/map')).toContain('Loading photo');
    await tick();
    expect(s.store.loadPhoto).toHaveBeenCalledTimes(1);
    expect(s.store.loadPhoto).toHaveBeenCalledWith('ph1');
    expect(s.c.view('#/map')).toContain(`<img src="${PHOTO}"`);
  });
  it('shows no badge and no thumbnail for a tree without a photo', async () => {
    const s = await started('operator');
    expect(s.c.mapModel()?.badges).toEqual([]);
    s.c.click('map-select', '#/map', { value: 't1' });
    expect(s.c.view('#/map')).not.toContain('map-sheet-photo');
  });
  it('turns the arrow from the compass when still, from the GPS when moving, and hides it when nothing is known', async () => {
    let onFix: (h: Record<string, number>) => void = () => {};
    let onTurn: (h: { deg: number }) => void = () => {};
    const stopCompass = vi.fn();
    const paint = vi.fn();
    let t = 1_000_000;
    const s = setup('operator', [], {}, { now: () => t, watchPosition: (on) => { onFix = on as never; return () => undefined; }, watchHeading: (on) => { onTurn = on; return stopCompass; }, paintHeading: paint });
    s.c.start(); await tick();
    s.c.click('here-toggle', '#/map');
    onFix(here);
    expect(s.c.mapModel()?.heading).toBeUndefined(); // no compass reading yet, not moving
    expect(s.c.view('#/map')).not.toContain('Facing');
    t += 3000; onTurn({ deg: 90 });
    const dec = s.c.mapModel()?.heading;
    expect(dec).toBeDefined();
    expect(Math.abs(dec!.deg - 90)).toBeLessThan(25); // the declination here is under 25 degrees
    expect(s.c.view('#/map')).toMatch(/Facing (north-east|east|south-east)\./);
    // Moving: the GPS heading wins.
    t += 3000; onFix({ ...here, headingDeg: 180, speedMps: 2 });
    expect(s.c.mapModel()?.heading?.deg).toBe(180);
    expect(s.c.view('#/map')).toContain('Facing south.');
    // Hide me / stop ends the compass and the arrow.
    s.c.click('here-toggle', '#/map');
    expect(stopCompass).toHaveBeenCalled();
    expect(s.c.mapModel()?.heading).toBeUndefined();
  });
  it('draws a small turn in place, without a redraw of the page, and skips a tiny one', async () => {
    let onFix: (h: Record<string, number>) => void = () => {};
    let onTurn: (h: { deg: number }) => void = () => {};
    const paint = vi.fn();
    let t = 1_000_000;
    const s = setup('operator', [], {}, { now: () => t, watchPosition: (on) => { onFix = on as never; return () => undefined; }, watchHeading: (on) => { onTurn = on; return () => undefined; }, paintHeading: paint });
    s.c.start(); await tick();
    s.c.click('here-toggle', '#/map');
    onFix(here);
    t += 3000; onTurn({ deg: 100 });
    paint.mockClear();
    t += 400; onTurn({ deg: 101 }); // under 6 degrees
    expect(paint).not.toHaveBeenCalled();
    t += 400; onTurn({ deg: 140 });
    expect(paint).toHaveBeenCalledTimes(1);
  });
  it('shows nothing when the phone has no compass or refuses it', async () => {
    let onFix: (h: Record<string, number>) => void = () => {};
    let fail: (why: 'denied' | 'none' | 'unsupported') => void = () => {};
    const s = setup('operator', [], {}, { watchPosition: (on) => { onFix = on as never; return () => undefined; }, watchHeading: (_on, err) => { fail = err; return () => undefined; } });
    s.c.start(); await tick();
    s.c.click('here-toggle', '#/map');
    onFix(here);
    fail('denied');
    expect(s.c.mapModel()?.heading).toBeUndefined();
    expect(s.c.view('#/map')).not.toContain('Facing');
    expect(s.c.view('#/map')).toContain('Nearest:'); // the dot and the status line still work
  });
  it('stops the compass when the map is left', async () => {
    const stopCompass = vi.fn();
    const s = setup('operator', [], {}, { watchPosition: () => () => undefined, watchHeading: () => stopCompass });
    s.c.start(); await tick();
    s.c.click('here-toggle', '#/map');
    s.c.routed('#/trees');
    expect(stopCompass).toHaveBeenCalledTimes(1);
  });
});
