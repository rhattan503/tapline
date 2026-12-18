import '../../src/ui/theme.css';
import { renderScreen } from '../../src/app/shell';
import { renderSignIn } from '../../src/ui/signIn';
import { renderAppBar } from '../../src/ui/accountMenu';
import { mapModel } from '../../src/ui/field/map';
import { createLiveMap } from '../../src/map/leafletMap';
import { dashboardModel } from '../../src/ui/owner/dashboardModel';
import { renderSeasonReport } from '../../src/report/season';
const mk = (id: string, n: string, lat: number, lon: number) => ({ id, kind: 'tree' as const, name: n, species: 'Bigleaf maple', lat, lon, tapPlan: 'yes' as const, notes: '' });
const trees = [mk('a', 'Maple 1', 44.13, -121.53), mk('b', 'Maple 2', 44.131, -121.531), mk('c', 'Cherry 39', 44.132, -121.532)];
const tank = { id: 'tank', name: 'Driveway tank', lat: 44.129, lon: -121.529 };
const data: any = { role: 'owner', now: 1_700_000_000_000, trees, tank, status: { a: 'tapped', b: 'paused' }, totalGallons: 12, lastVisit: { a: 1_699_990_000_000 }, forecast: null, outlookScore: 6, lines: [],
  mapUi: { layer: 'satellite', watching: false, follow: false, hereNote: '', full: false, selected: 'a', offline: { phase: 'idle', done: 0, total: 0, failed: 0, online: true } } };
const sites = { trees, lines: [{ id: 'l1', name: 'Upper line', tankId: 'tank', route: [] }], tanks: [tank] };
const events = {
  treeEvents: [{ id: 'e1', treeId: 'a', season: '2026', kind: 'tap', at: 1_699_990_000_000, by: 'Robert', role: 'owner' }, { id: 'e2', treeId: 'c', season: '2026', kind: 'problem', at: 1_699_991_000_000, by: 'Robert', role: 'owner', note: 'Line leaking' }] as any[],
  tankEvents: [{ id: 'k1', tankId: 'tank', season: '2026', kind: 'collect', at: 1_699_992_000_000, by: 'Robert', role: 'owner', gallons: 12 }] as any[],
};
data.dashboard = dashboardModel(sites as any, events, '2026');
data.reportHtml = renderSeasonReport(sites as any, events, '2026');
data.account = { name: 'Robert Hattan', email: 'robert@example.org', role: 'owner' };
data.prefs = { theme: 'auto', view: 'auto' };
const w = window as any;
w.reportHtml = data.reportHtml;
w.show = (name: string) => {
  const app = document.getElementById('app')!;
  if (name === 'signin') app.innerHTML = renderSignIn({});
  else if (name === 'finish') app.innerHTML = renderSignIn({ finishing: true, why: 'That link was already used.' });
  else {
    // Every signed-in screen has the account button; "menu" is Today with the menu open and a new-updates badge.
    const open = name === 'menu';
    const screen = name === 'menu' ? 'home' : name;
    app.innerHTML = renderAppBar(data.account, { open, unseen: open, theme: 'auto' })
      + renderScreen(screen === 'tree' ? { screen: 'tree', treeId: 'a' } as any : { screen } as any, data);
  }
};

// The real Leaflet map (tiles are blocked by the test), so keyboard use of the map is tested on the code that ships.
w.picked = [] as string[];
w.showMap = () => {
  w.show('map');
  let live: ReturnType<typeof createLiveMap>;
  // Like the app: a pick repaints the page, which moves the map element and redraws it.
  const repaint = (sel: string): void => {
    const slot2 = document.querySelector<HTMLElement>('[data-map-slot]')!;
    const holder = document.createElement('div'); document.body.append(holder); holder.append(slot2.firstElementChild!);
    live.mount(slot2);
    live.update(mapModel({ trees, tank, lines: [{ id: 'l1', name: 'Upper line', tankId: 'tank', route: [{ lat: 44.129, lon: -121.529 }, { lat: 44.13, lon: -121.53 }] }], status: data.status, layer: 'satellite', selected: sel } as any));
    holder.remove();
  };
  live = createLiveMap({ onTree: (id) => { w.picked.push(id); repaint(id); }, onTank: () => w.picked.push('tank'), onBlank: () => {}, onPoint: () => {}, onDrag: () => {}, onIdle: () => {} });
  const slot = document.querySelector<HTMLElement>('[data-map-slot]')!;
  live.mount(slot);
  live.update(mapModel({ trees, tank, lines: [], status: data.status, layer: 'satellite' } as any));
  w.liveMap = live;
};
