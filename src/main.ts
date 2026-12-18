// Browser wiring. Guarantee: the only file that touches the page; it decides nothing, it connects the
// sign-in, the data layer and the controller to taps, forms and the address bar. Copyright (c) Brass & Ember.
import { readZipPhotos } from './domain/zip';
import './ui/theme.css';
import { createController, type Controller } from './app/controller';
import { createSession, type Session } from './auth/session';
import { createAdmin } from './data/admin';
import { clearLocalRecords, initFirebase, loadConfig, sentOrWaiting } from './data/firebase';
import { shrinkPhoto } from './data/photos';
import { createStore } from './data/store';
import { fetchForecast, type SavedForecast } from './data/weather';
import { resolveLayout, parseView, VIEW_KEY, WIDE_QUERY, TABLET_QUERY } from './app/layout';
import { createLiveMap, type LiveMap } from './map/leafletMap';
import { heightsAt } from './map/terrainTiles';
import { keepStorage, removeTiles, saveTiles } from './map/offline';
import { BAR_COLOR, DARK_QUERY, THEME_KEY, parseTheme, resolveTheme } from './app/theme';
import { seasonOf } from './domain/season';
import { renderSignIn, signInProblem, type SignInState } from './ui/signIn';
import { setupInstall } from './install';
import { EXIF_READ_BYTES } from './domain/exif';
import { headingFromAbsolute } from './domain/compass';
import type { Here } from './domain/geo';
import { paintCompass } from './ui/field/compass';
import { paintCalc } from './ui/field/calc';
import { canonicalUrl } from './app/canonical';

declare global {
  interface Window { BrassEmberCopyGuard?: { blocked: boolean } }
}

const wide = window.matchMedia(WIDE_QUERY);
const tablet = window.matchMedia(TABLET_QUERY);
/** Sets <html data-layout>, which the styles key on. Runs at start, after every redraw and when the window resizes. */
function applyLayout(): void {
  let pref = controller?.viewPref();
  if (!pref) { try { pref = parseView(localStorage.getItem(VIEW_KEY)); } catch { pref = 'auto'; } }
  document.documentElement.dataset.layout = resolveLayout(pref, wide.matches, tablet.matches);
}

// Hidden marker (ship/README.md, Copy notices). It is here as well as in copy-guard.js, so a copy that strips the guard
// still carries it and a code search or alert finds it. Used for nothing else; a string literal survives the minifier.
document.documentElement.dataset.tlBuild = 'betl-b9855f2cc17b';

const FORECAST_KEY = 'tapline.forecast';
const MAX_GPX_BYTES = 5_000_000;

const app = document.getElementById('app')!;
let controller: Controller | undefined;
let current: Session | undefined;
let signIn: SignInState = {};
let lastHtml = '';

const dark = window.matchMedia(DARK_QUERY);
/** Sets <html data-theme> (light or dark) from the saved choice, and the phone's address-bar colour to match. */
function applyTheme(): void {
  let pref = controller?.themePref();
  if (!pref) { try { pref = parseTheme(localStorage.getItem(THEME_KEY)); } catch { pref = 'auto'; } }
  const theme = resolveTheme(pref, dark.matches);
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR_COLOR[theme]);
}
dark.addEventListener('change', applyTheme);
let live: LiveMap | undefined;
let repaintAfterMove = false;
let wasFull = false;
/** The one Leaflet map, made the first time a map screen needs it and moved into each redrawn screen. */
function liveMap(): LiveMap {
  live ??= createLiveMap({
    onTree: (id) => controller?.click('map-select', location.hash, { value: id }),
    onTank: () => { location.hash = '#/tank'; },
    onBlank: () => controller?.click('map-select', location.hash, {}),
    onPoint: (lat, lon) => controller?.click('measure-point', location.hash, { value: `${lat},${lon}` }),
    onDrag: () => controller?.click('map-unfollow', location.hash, {}),
    onIdle: () => { if (repaintAfterMove) { repaintAfterMove = false; paint(); } },
  });
  return live;
}
/** Puts the live map into the screen just drawn and tells it what to show. */
function syncMap(): void {
  const slot = app.querySelector<HTMLElement>('[data-map-slot]');
  const model = slot ? controller?.mapModel() : undefined;
  if (!slot || !model) return;
  const map = liveMap();
  map.mount(slot);
  const full = !!app.querySelector('.map-wrap.is-full');
  if (full !== wasFull) { wasFull = full; map.resized(); }
  map.update(model);
}

// Only after `controller` is declared: applyLayout() reads it, and a `let` read too early throws and blanks the app.
wide.addEventListener('change', applyLayout);
tablet.addEventListener('change', applyLayout);
applyLayout();
applyTheme();

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const fields = (): Field[] => [...app.querySelectorAll<Field>('[data-form] [name]:not([type=file])')];
const fieldKey = (f: Field): string => {
  const form = f.closest<HTMLElement>('[data-form]')!;
  return `${form.dataset.form}:${form.dataset.key ?? ''}:${f.name}`;
};

/** Redraw, keeping what is being typed: shared records can arrive in the middle of a sentence. */
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let lastLive = '';
function paint(): void {
  // A finger is moving the map: redrawing now would move it out from under the finger. Draw once it lifts.
  if (live?.busy()) { repaintAfterMove = true; return; }
  applyLayout();
  applyTheme();
  const html = controller ? controller.view(location.hash) : renderSignIn(signIn);
  if (html === lastHtml) { syncMap(); return; }
  lastHtml = html;
  // While someone is using the add-point form, a new GPS reading updates its status lines in place: redrawing the form
  // would close an open picker and interrupt typing.
  const addForm = app.querySelector<HTMLElement>('form[data-form="add-point"]');
  if (addForm && addForm.contains(document.activeElement) && html.includes('data-form="add-point"')) {
    const next = new DOMParser().parseFromString(html, 'text/html');
    for (const el of addForm.querySelectorAll<HTMLElement>('[data-patch]')) {
      const fresh = next.querySelector<HTMLElement>(`[data-patch="${el.dataset.patch}"]`);
      if (!fresh) continue;
      if (el.innerHTML !== fresh.innerHTML) el.innerHTML = fresh.innerHTML;
      if (el instanceof HTMLButtonElement && fresh instanceof HTMLButtonElement) el.disabled = fresh.disabled;
    }
    const here = app.querySelector<HTMLElement>('#map-end'), freshHere = next.querySelector<HTMLElement>('#map-end'); // a GPS problem must still show
    if (here && freshHere && here.innerHTML !== freshHere.innerHTML) here.innerHTML = freshHere.innerHTML;
    lastHtml = html;
    syncMap();
    return;
  }
  const typed = new Map(fields().map((f) => [fieldKey(f), f.value]));
  // A ticked box keeps its tick across a redraw (a checkbox's value is always "on", so its checked state is saved on its own).
  const ticks = new Map(fields().filter((f): f is HTMLInputElement => f instanceof HTMLInputElement && (f.type === 'checkbox' || f.type === 'radio')).map((f) => [`${fieldKey(f)}:${f.value}`, f.checked]));
  const active = document.activeElement;
  const focused = active instanceof HTMLElement && active.matches('[data-form] [name]') ? (active as Field) : undefined;
  const focusKey = focused && fieldKey(focused);
  const caret = focused && 'selectionStart' in focused ? focused.selectionStart : null;
  const hadEntry = !!app.querySelector('.entry');
  // The calculators and the compass point list keep their numbers and open cards across a redraw.
  const calcVals = [...app.querySelectorAll<Field>('form[data-calc] [name]')].map((f) => [`${f.closest<HTMLElement>('[data-calc]')!.dataset.calc}:${f.name}`, f.value] as const);
  const calcOpen = [...app.querySelectorAll<HTMLElement>('.calc-card')].map((c) => c.querySelector<HTMLElement>('[data-calc]')?.dataset.calc).filter((k) => k && app.querySelector(`[data-calc="${k}"]`)?.closest('details')?.open);
  const pickOpen = app.querySelector<HTMLDetailsElement>('.cp-choose')?.open;
  const search = app.querySelector<HTMLInputElement>('[data-filter]');
  const searchText = search?.value ?? '';
  const searchFocused = !!search && document.activeElement === search;
  const chipChoice = app.querySelector<HTMLElement>('[data-status-filter][aria-pressed="true"]')?.dataset.statusFilter;
  const planChoice = app.querySelector<HTMLSelectElement>('[data-plan-filter]')?.value;
  const planFocused = active instanceof HTMLElement && active.matches('[data-plan-filter]');
  const hadMenu = !!app.querySelector('.account-panel');
  const menuKeep = active instanceof HTMLElement && active.closest('.account-panel, .avatar') ? `${active.dataset.action}|${active.dataset.value ?? ''}|${active.getAttribute('href') ?? ''}` : '';
  // Any other action button keeps focus across the redraw (WCAG 2.4.3): found again by its action, value and id.
  const btnKey = active instanceof HTMLElement && active.dataset.action && !active.matches('.th-sort, .row-pick, .avatar') && !active.closest('.account-panel') ? [active.tagName, active.dataset.action, active.dataset.value ?? '', active.dataset.id ?? active.dataset.uid ?? active.dataset.email ?? ''] : null;
  const keep = active instanceof HTMLElement && active.matches('.th-sort, .row-pick') ? `${active.className}|${active.dataset.action}|${active.dataset.value}` : '';
  // A question that opens in place (Yes / No) takes focus; answering it puts focus back on the button that asked (WCAG 2.4.3).
  // Folds the owner opened stay open across a redraw, so nothing inside them (an error, a question, a button) is hidden.
  const openFolds = [...app.querySelectorAll<HTMLDetailsElement>('details.dash-fold[open]')].map((d) => d.querySelector('summary')?.textContent?.trim() ?? '');
  const askBefore = app.querySelector<HTMLElement>('[data-ask]')?.dataset.ask ?? '';
  const inAsk = active instanceof HTMLElement && !!active.closest('[data-ask]');
  const submitForm = active instanceof HTMLButtonElement && active.type === 'submit' ? active.closest<HTMLElement>('[data-form]') : null;
  const submitKey = submitForm ? [submitForm.dataset.form ?? '', submitForm.dataset.key ?? ''] : null;
  app.innerHTML = html;
  install.repainted(app);
  if (openFolds.length) for (const d of app.querySelectorAll<HTMLDetailsElement>('details.dash-fold')) if (openFolds.includes(d.querySelector('summary')?.textContent?.trim() ?? '')) d.open = true;
  // A finished popup goes by itself (a failure stays longer); one still working stays until it ends.
  { const t = app.querySelector<HTMLElement>('.toast[data-done]'); if (toastTimer) clearTimeout(toastTimer); toastTimer = t ? setTimeout(() => { app.querySelector<HTMLElement>('[data-action="dismiss-notice"]')?.click(); }, t.classList.contains('toast-bad') ? 12000 : 6000) : undefined; }
  // One live region outside #app: a notice that arrives already filled is not read by every screen reader (WCAG 4.1.3).
  { const msg = app.querySelector('.notice, .alert p, [data-announce]')?.textContent?.trim() ?? ''; const live = document.getElementById('live'); if (live && msg !== lastLive) { lastLive = msg; live.textContent = ''; if (msg) setTimeout(() => { live.textContent = msg; }, 50); } }
  for (const [k, v] of calcVals) { const [kind, name] = k.split(':'); const f = app.querySelector<Field>(`form[data-calc="${kind}"] [name="${name}"]`); if (f && f.value !== v) f.value = v; }
  for (const k of calcOpen) { const dt = app.querySelector<HTMLDetailsElement>(`[data-calc="${k}"]`)?.closest('details'); if (dt) dt.open = true; }
  for (const kind of new Set(calcVals.map(([k]) => k.split(':')[0]!))) { const f = app.querySelector<HTMLFormElement>(`form[data-calc="${kind}"]`); if (f) paintCalc(f); }
  const pick = app.querySelector<HTMLDetailsElement>('.cp-choose');
  if (pick && pickOpen !== undefined) pick.open = pickOpen;
  if (keep) { const [c, a, v] = keep.split('|'); [...app.querySelectorAll<HTMLElement>(`.${c}`)].find((e) => e.dataset.action === a && e.dataset.value === v)?.focus(); }
  // The account menu: opening moves focus into it, closing puts it back on the button, a choice inside keeps its place.
  const menuNow = !!app.querySelector('.account-panel');
  if (menuNow && !hadMenu) app.querySelector<HTMLElement>('.account-panel button, .account-panel a')?.focus();
  else if (!menuNow && hadMenu && menuKeep) app.querySelector<HTMLElement>('.avatar')?.focus();
  else if (menuKeep) {
    const [a, v, h] = menuKeep.split('|');
    [...app.querySelectorAll<HTMLElement>('.account-panel [data-action], .avatar')].find((e) => String(e.dataset.action) === a && (e.dataset.value ?? '') === v && (e.getAttribute('href') ?? '') === h)?.focus();
  }
  if (btnKey && !keep && !menuKeep) {
    [...app.querySelectorAll<HTMLElement>('[data-action]')].find((e) => e.tagName === btnKey[0] && e.dataset.action === btnKey[1] && (e.dataset.value ?? '') === btnKey[2] && (e.dataset.id ?? e.dataset.uid ?? e.dataset.email ?? '') === btnKey[3])?.focus();
  }
  const askEl = app.querySelector<HTMLElement>('[data-ask]');
  const askNow = askEl?.dataset.ask ?? '';
  if (askEl && askNow !== askBefore) (askEl.hasAttribute('tabindex') ? askEl : askEl.querySelector<HTMLElement>('input, select, textarea, button'))?.focus();
  else if (!askNow && askBefore && inAsk) {
    const [opener, id] = askBefore.split('|');
    const openers = [...app.querySelectorAll<HTMLElement>(`[data-action="${opener}"]`)];
    (openers.find((e) => (e.dataset.id ?? e.dataset.uid ?? e.dataset.email ?? '') === id) ?? openers[0])?.focus();
  }
  // After a submit the form is often redrawn: focus goes back on its button, not to the top of the page.
  if (submitKey && (!document.activeElement || document.activeElement === document.body)) {
    [...app.querySelectorAll<HTMLElement>('[data-form]')].find((f) => f.dataset.form === submitKey[0] && (f.dataset.key ?? '') === submitKey[1])?.querySelector<HTMLElement>('button[type="submit"]')?.focus();
  }
  if (speechCtor()) app.querySelectorAll<HTMLElement>('[data-voice]').forEach((b) => { b.hidden = false; });
  const box = app.querySelector<HTMLInputElement>('[data-filter]');
  if (box && searchText) box.value = searchText;
  if (chipChoice) app.querySelectorAll('[data-status-filter]').forEach((c) => c.setAttribute('aria-pressed', String((c as HTMLElement).dataset.statusFilter === chipChoice)));
  const planBox = app.querySelector<HTMLSelectElement>('[data-plan-filter]');
  if (planBox && planChoice) planBox.value = planChoice;
  if (planFocused) planBox?.focus();
  if ((box && searchText) || chipChoice || planChoice) filterRows(); // hide the rows that don't match again
  if (box && searchFocused) box.focus();
  for (const f of fields()) {
    const value = typed.get(fieldKey(f));
    if (f instanceof HTMLInputElement && (f.type === 'checkbox' || f.type === 'radio')) { const on = ticks.get(`${fieldKey(f)}:${f.value}`); if (on !== undefined) f.checked = on; }
    else if (value !== undefined) f.value = value;
    if (fieldKey(f) === focusKey) {
      f.focus();
      if (caret !== null && 'setSelectionRange' in f) f.setSelectionRange(caret, caret);
    }
  }
  if (!hadEntry) app.querySelector('.entry')?.scrollIntoView({ block: 'nearest' });
  syncMap();
}

/** A photo opened over the whole screen: pinch to zoom, tap, the Close button or Escape to go back, and focus returns to the photo. */
function openPhotoFull(opener: HTMLElement): void {
  const src = opener.querySelector('img');
  if (!src) return;
  const box = document.createElement('div');
  box.className = 'photo-full';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', src.alt || 'Photo');
  const big = document.createElement('img');
  big.src = src.src;
  big.alt = src.alt;
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'btn photo-full-close';
  close.textContent = 'Close';
  const done = (): void => { document.removeEventListener('keydown', onKey, true); box.remove(); opener.focus(); };
  const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); } else if (e.key === 'Tab') { e.preventDefault(); close.focus(); } };
  box.addEventListener('click', done);
  document.addEventListener('keydown', onKey, true);
  box.append(big, close);
  document.body.append(box);
  close.focus();
}

function download(name: string, text: string | Uint8Array, type = 'text/plain', keepMs = 60_000): void {
  const url = URL.createObjectURL(new Blob([text as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.hidden = true;
  document.body.appendChild(a); // Firefox and some phones only act on a link that is in the page
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), keepMs);
}

const forecastCache = {
  async load(): Promise<SavedForecast | null> {
    try { return JSON.parse(localStorage.getItem(FORECAST_KEY) ?? 'null') as SavedForecast | null; } catch { return null; }
  },
  async save(v: SavedForecast): Promise<void> { localStorage.setItem(FORECAST_KEY, JSON.stringify(v)); },
};

/** A new version installs in the background and takes over by itself, but the page already open keeps running the old code.
 *  Reload once when the new one takes over, unless an entry is open: then wait for the next screen change. */
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
  let reloading = false;
  const reloadNow = (): void => { if (!reloading) { reloading = true; location.reload(); } };
  // Nothing is lost by reloading only when no entry is open, nothing typed is waiting, and no save or owner job is running.
  const safeToReload = (): boolean => !app.querySelector('.entry') && !controller?.busy()
    && !fields().some((f) => f.name !== 'search' && f.value.trim() !== '' && f.type !== 'hidden' && f.type !== 'checkbox' && f.type !== 'radio');
  const tryReload = (): void => {
    if (safeToReload()) reloadNow();
    else window.addEventListener('hashchange', () => setTimeout(tryReload, 1500), { once: true });
  };
  navigator.serviceWorker.addEventListener('controllerchange', tryReload);
}

const install = setupInstall();
const showInstall = (on: boolean): void => install.setSignedIn(on);
// keel:allow-mem one page-lifetime listener, added once at start
document.addEventListener('click', (e) => { if (!app.contains(e.target as Node)) install.click(e.target as Element); });

/** Shows the tree rows that match the search box and the chosen status chip. */
/** Speech to text for a note. The phone's own recognizer does the listening; Tapline stores only the words, never the sound. */
type Recog = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
function speechCtor(): (new () => Recog) | undefined {
  const w = window as unknown as { SpeechRecognition?: new () => Recog; webkitSpeechRecognition?: new () => Recog };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}
let listening: Recog | undefined;
function speak(button: HTMLElement): void {
  if (listening) { listening.stop(); return; }
  const SpeechCtor = speechCtor();
  if (!SpeechCtor) return;
  const box = app.querySelector<HTMLTextAreaElement>('textarea[name="note"]');
  if (!box) return;
  const r = new SpeechCtor();
  r.lang = 'en-US'; r.interimResults = false; r.continuous = false;
  const idle = button.textContent;
  button.setAttribute('aria-pressed', 'true'); button.textContent = 'Listening… tap to stop';
  const done = (): void => { listening = undefined; button.removeAttribute('aria-pressed'); button.textContent = idle; };
  r.onresult = (e) => {
    const said = Array.from(e.results).map((x) => x[0]?.transcript ?? '').join(' ').trim();
    if (said) box.value = `${box.value}${box.value && !/\s$/.test(box.value) ? ' ' : ''}${said}`.slice(0, box.maxLength > 0 ? box.maxLength : 2000);
  };
  r.onend = done; r.onerror = done;
  listening = r;
  r.start();
}

function filterRows(): void {
  const q = (app.querySelector<HTMLInputElement>('[data-filter]')?.value ?? '').trim().toLowerCase();
  const status = app.querySelector<HTMLElement>('[data-status-filter][aria-pressed="true"]')?.dataset.statusFilter ?? 'all';
  // The plan list only shows in the wide layout; elsewhere nothing may stay filtered by it.
  const plan = document.documentElement.dataset.layout === 'wide' ? app.querySelector<HTMLSelectElement>('[data-plan-filter]')?.value ?? 'all' : 'all';
  let shown = 0;
  app.querySelectorAll<HTMLElement>('[data-search]').forEach((li) => {
    const hit = li.dataset.search!.includes(q) && (status === 'all' || li.dataset.status === status) && (plan === 'all' || li.dataset.plan === plan);
    li.hidden = !hit;
    if (hit) shown++;
  });
  app.querySelectorAll<HTMLElement>('[data-area-head]').forEach((h) => {
    h.hidden = !app.querySelector(`[data-area="${h.dataset.areaHead}"]:not([hidden])`);
  });
  const none = app.querySelector<HTMLElement>('[data-none]');
  if (none) none.hidden = shown > 0;
}

/** Follows the phone's GPS while the page is showing, which works with no signal; stops when the page is hidden to save the battery. */
function watchPosition(on: (h: Here) => void, onError: (why: string) => void): () => void {
  if (!('geolocation' in navigator)) { onError('This phone cannot share where it is.'); return () => undefined; }
  let id: number | undefined;
  const begin = (): void => {
    id = navigator.geolocation.watchPosition(
      (p) => on({ lat: p.coords.latitude, lon: p.coords.longitude, accuracyM: p.coords.accuracy, ...(p.coords.altitude !== null && Number.isFinite(p.coords.altitude) ? { altM: p.coords.altitude } : {}), ...(p.coords.altitudeAccuracy !== null && Number.isFinite(p.coords.altitudeAccuracy) ? { altAccM: p.coords.altitudeAccuracy } : {}), ...(p.coords.heading !== null && Number.isFinite(p.coords.heading) ? { headingDeg: p.coords.heading } : {}), ...(p.coords.speed !== null && Number.isFinite(p.coords.speed) ? { speedMps: p.coords.speed } : {}) }),
      (e) => {
        if (e.code === 3) return; // no fix yet; keep trying
        onError(e.code === 1 ? 'Location is off for Tapline. Turn it on in your phone settings, then tap Find me again.'
          : 'Could not find where you are. Try again out in the open.');
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 });
  };
  const end = (): void => { if (id !== undefined) navigator.geolocation.clearWatch(id); id = undefined; };
  const visibility = (): void => { if (document.hidden) end(); else if (id === undefined) begin(); };
  document.addEventListener('visibilitychange', visibility);
  begin();
  return () => { document.removeEventListener('visibilitychange', visibility); end(); };
}

/** The phone's compass, in magnetic degrees. Called straight from a tap, because iPhones ask permission on that tap. */
function watchHeading(on: (h: { deg: number; accuracy?: number }) => void, onError: (why: 'denied' | 'none' | 'unsupported') => void): () => void {
  if (typeof DeviceOrientationEvent === 'undefined') { onError('unsupported'); return () => undefined; }
  type Ev = DeviceOrientationEvent & { webkitCompassHeading?: number; webkitCompassAccuracy?: number };
  const turn = (): number => { const a = screen.orientation?.angle; return typeof a === 'number' ? a : 0; };
  let got = false, stopped = false;
  const handle = (e: Event): void => {
    const o = e as Ev;
    let deg: number | undefined, accuracy: number | undefined;
    if (typeof o.webkitCompassHeading === 'number' && Number.isFinite(o.webkitCompassHeading)) {
      deg = o.webkitCompassHeading;
      if (typeof o.webkitCompassAccuracy === 'number' && o.webkitCompassAccuracy >= 0) accuracy = Math.round(o.webkitCompassAccuracy);
    } else if ((o.absolute === true || e.type === 'deviceorientationabsolute') && o.alpha !== null && o.beta !== null && o.gamma !== null) {
      deg = headingFromAbsolute(o.alpha, o.beta, o.gamma);
    }
    if (deg === undefined) return;
    got = true;
    on({ deg: (deg + turn() + 360) % 360, accuracy });
  };
  const name = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'; // Safari has no absolute event; its plain one carries webkitCompassHeading
  let timer: number | undefined;
  const arm = (): void => { timer = window.setTimeout(() => { if (!got && !stopped) onError('none'); }, 3000); }; // starts once any permission prompt is answered
  const ask = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
  const begin = (): void => { if (!stopped) { window.addEventListener(name, handle); arm(); } };
  if (typeof ask === 'function') {
    ask.call(DeviceOrientationEvent).then((r) => { if (r === 'granted') begin(); else { onError('denied'); } }, () => { onError('denied'); });
  } else begin();
  return () => { stopped = true; window.clearTimeout(timer); window.removeEventListener(name, handle); };
}

async function boot(): Promise<void> {
  app.innerHTML = '<p class="eyebrow">Tapline</p><p>Starting…</p>';
  const config = await loadConfig({
    env: import.meta.env.VITE_FIREBASE_CONFIG as string | undefined,
    fetch: (input, init) => fetch(input, init),
    storage: localStorage,
  });
  const { auth, db } = initFirebase(config, import.meta.env.VITE_EMULATOR === '1');
  const session = createSession({ auth, db, storage: localStorage, continueUrl: `${location.origin}/` });
  // A sign-in link finishes where it was opened: moving it would carry a used code to the new address.
  if (!session.isSignInLink(location.href)) moveHome(db);

  const refused = (e: unknown): void => { signIn = { ...signIn, why: signInProblem(e), sentTo: undefined }; paint(); };
  const cleanAddress = (): void => history.replaceState(null, '', location.pathname);

  async function finishLink(email?: string): Promise<void> {
    try {
      await session.completeSignIn(location.href, email);
      signIn = {};
      cleanAddress();
      paint();
    } catch (e) {
      signIn = { finishing: true, why: signInProblem(e) };
      paint();
    }
  }

  function start(s: Session): void {
    const c: Controller = createController({
      session: s,
      store: createStore(db, { uid: s.uid, role: s.role, season: seasonOf(Date.now()) }, (m) => c.notify(m)),
      admin: createAdmin(db, s),
      storage: localStorage,
      photos: { shrink: shrinkPhoto },
      download,
      fetchImage: async (url: string) => {
        // A poor connection must not stall the PDF: each picture gets a few seconds, then the PDF goes without it.
        const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
        if (!r.ok) return null;
        const bytes = new Uint8Array(await r.arrayBuffer());
        if (bytes.length > 400_000 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
        let out = '';
        for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
        return out;
      },
      fetchForecast: (lat, lon) => fetchForecast(lat, lon, { cache: forecastCache }),
      now: Date.now,
      online: () => navigator.onLine,
      render: () => { if (controller === c) paint(); },
      saveOffline: saveTiles,
      removeOffline: removeTiles,
      keepStorage,
      watchPosition,
      terrain: { heights: heightsAt },
      watchHeading,
      paintCompass: (v) => paintCompass(document, v),
      paintHeading: (h) => live?.setHeading(h),
      canInstall: () => install.available(),
    });
    controller = c;
    showInstall(true);
    c.start();
    paint();
  }

  // Escape closes the account menu or leaves the full-screen map; turning the phone resizes it.
  window.addEventListener('keydown', (e) => {
  if (e.key === 'Tab' && controller?.menuIsOpen()) {
    // Tab stays inside the open account menu.
    const items = [...app.querySelectorAll<HTMLElement>('.account-panel a[href], .account-panel button:not([disabled]), .avatar')].filter((x) => x.offsetParent !== null || x.classList.contains('avatar'));
    const panel = items.filter((x) => x.closest('.account-panel'));
    if (!panel.length) return;
    const first = panel[0]!, last = panel[panel.length - 1]!;
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    else if (!app.querySelector('.account-panel')?.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    return;
  }
  if (e.key !== 'Escape') return;
  if (controller?.menuIsOpen()) { controller.click('menu-close', location.hash, {}); window.setTimeout(() => app.querySelector<HTMLElement>('.avatar')?.focus(), 0); }
  else if (app.querySelector('.map-wrap.is-full')) controller?.click('map-full', location.hash, {});
});
// A sign-in picture that cannot load (no signal) leaves the initials showing instead of a broken image.
app.addEventListener('error', (e) => { if ((e.target as Element | null)?.classList?.contains('avatar-photo')) (e.target as Element).remove(); }, true);
  window.addEventListener('resize', () => live?.resized());

  // Calculators repaint their answer in place as a person types; nothing is saved.
  const calcEvent = (e: Event): void => { const f = (e.target as Element | null)?.closest?.('form[data-calc]'); if (f) { if (e.type === 'submit') e.preventDefault(); else paintCalc(f as HTMLFormElement); } };
  app.addEventListener('input', calcEvent);
  app.addEventListener('change', calcEvent);
  app.addEventListener('submit', calcEvent);

  app.addEventListener('click', (event) => {
    const target = event.target as Element;
    const jump = target.closest<HTMLElement>('[data-jump]');
    if (jump) {
      event.preventDefault();
      const h = app.querySelector<HTMLElement>(`#guide-${jump.dataset.jump} h2`);
      if (h) { h.tabIndex = -1; h.scrollIntoView({ block: 'start' }); h.focus({ preventScroll: true }); }
      return;
    }
    const full = target.closest<HTMLElement>('[data-photo-full]');
    if (full) { event.preventDefault(); openPhotoFull(full); return; }
    const skip = target.closest<HTMLElement>('[data-skip]');
    if (skip) { event.preventDefault(); document.getElementById(skip.dataset.skip!)?.focus(); return; }
    const mic = target.closest<HTMLElement>('[data-voice]');
    if (mic) { event.preventDefault(); speak(mic); return; }
    if (target.closest('[data-install="menu"]')) {
      const words = install.run();
      controller?.notify(words ?? 'Tapline is already installed, or this browser does not offer installing.');
      return;
    }
    const chip = target.closest<HTMLElement>('[data-status-filter]');
    if (chip) {
      app.querySelectorAll('[data-status-filter]').forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      filterRows();
      return;
    }
    const copy = target.closest<HTMLElement>('[data-copy]');
    if (copy) {
      void navigator.clipboard?.writeText(copy.dataset.copy!).then(() => { copy.textContent = 'Copied'; }).catch(() => { copy.textContent = copy.dataset.copy!; });
      return;
    }
    const button = target.closest<HTMLElement>('[data-action]');
    if (!button) return;
    const name = button.dataset.action!;
    if (name === 'map-in' || name === 'map-out') {
      live?.zoomBy(name === 'map-in' ? 1 : -1);
    } else if (name === 'map-fit') {
      live?.fit();
    } else if (name === 'google-sign-in') {
      session.signInWithGoogle().catch(refused);
    } else if (name === 'sign-out') {
      if (!controller?.canSignOut()) return;
      controller.forgetWalk();
      controller.stop();
      controller = undefined;
      // The phone's copy of the records goes with the sign-out; the reload starts clean.
      void session.signOut().then(() => clearLocalRecords(db)).catch(() => console.warn('local records were not cleared'))
        .finally(() => location.reload());
    } else {
      // "Choose all shown" means the rows the search left visible, which only the page knows.
      const value = name === 'pick-shown'
        ? [...app.querySelectorAll<HTMLElement>('[data-search]:not([hidden])')].map((li) => li.dataset.id ?? '').join(',')
        : button.dataset.value;
      const go = controller?.click(name, location.hash, { value, uid: button.dataset.uid, email: button.dataset.email, id: button.dataset.id });
      // "Tap trees" / "Find a tree" lands on the list with the search box ready.
      if (name === 'find-tree') wantSearch = true;
      if (go && go !== location.hash) location.hash = go;
      else if (go) focusSearch();
    }
  });

  // The tree list search and the status chips only hide rows; no records change.
  app.addEventListener('input', (event) => { if ((event.target as HTMLInputElement).matches?.('[data-filter], [data-plan-filter]')) filterRows(); });

  app.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const values = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v)]));
    if (form.dataset.form !== 'sign-in') return controller?.submit(form.dataset.form!, values, location.hash);
    const email = (values.email ?? '').trim();
    if (!email) return refused(new Error('Type your email address.'));
    if (signIn.finishing) void finishLink(email);
    else session.sendSignInLink(email).then(() => { signIn = { sentTo: email }; paint(); }).catch(refused);
  });

  app.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement;
    if (input.dataset?.photo !== undefined) {
      const picked = input.files?.[0];
      input.value = '';
      if (picked) controller?.pickPhoto(picked, picked.name);
      return;
    }
    if (input.dataset?.import === 'photos') {
      const picked = [...(input.files ?? [])];
      const zip = picked.length === 1 && /\.zip$/i.test(picked[0]!.name) ? picked[0] : undefined;
      if (zip) {
        input.value = '';
        controller?.notify('Opening the zip…');
        void readZipPhotos(zip).then((r) => {
          if ('error' in r) { controller?.notify(r.error); return; }
          controller?.importPhotos(r.photos, { notPhotos: r.notPhotos, tooLarge: r.tooLarge, unreadable: r.unreadable });
        }).catch(() => controller?.notify('That zip could not be read. Unzip it and pick the photos instead.'));
        return;
      }
      const list = picked.slice(0, 60);
      if (picked.length > 60) controller?.notify(`${picked.length - 60} photos were left out. Pick at most 60 at a time and run it again for the rest.`);
      input.value = '';
      if (list.length) void Promise.all(list.map(async (f) => ({ blob: f as Blob, head: new Uint8Array(await f.slice(0, EXIF_READ_BYTES).arrayBuffer()) }))).then((p) => controller?.importPhotos(p)).catch(() => controller?.notify('Those photos could not be read. Try picking them again.'));
      return;
    }
    const file = input.dataset?.import === 'gpx' ? input.files?.[0] : undefined;
    if (!file) return;
    input.value = '';
    if (file.size > MAX_GPX_BYTES) return controller?.notify('That file is too big to be a Gaia waypoint export (5 MB limit).');
    void file.text().then((text) => controller?.importGpx(text, location.hash));
  });

  let wantSearch = false;
  const focusSearch = (): void => {
    if (!wantSearch) return;
    wantSearch = false;
    app.querySelector<HTMLInputElement>('#tree-search')?.focus({ preventScroll: false });
  };
  // A new screen gets its own title and focus on its heading (WCAG 2.4.2, 2.4.3), unless the search box takes focus.
  let lastScreen = location.hash.split('/')[1] ?? '';
  const announceScreen = (): void => {
    const h1 = app.querySelector<HTMLElement>('h1');
    const name = h1?.textContent?.trim();
    document.title = name && name !== 'Tapline' ? `${name} – Tapline` : 'Tapline';
    // Only a different screen moves focus: stepping the calendar's month keeps it on the arrows.
    const screen = location.hash.split('/')[1] ?? '';
    const changed = screen !== lastScreen;
    lastScreen = screen;
    if (h1 && changed && !wantSearch) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
  };
  addEventListener('hashchange', () => { controller?.routed(location.hash); paint(); scrollTo(0, 0); announceScreen(); focusSearch(); });
  addEventListener('online', paint);
  addEventListener('offline', paint);

  if (session.isSignInLink(location.href)) await finishLink();

  session.onSession((s, why) => {
    if (!s) {
      showInstall(false);
      controller?.stop();
      controller = undefined;
      current = undefined;
      if (why) signIn = { ...signIn, why };
      paint();
      return;
    }
    if (controller && current?.uid === s.uid && current.role === s.role) return;
    controller?.stop();
    current = s;
    signIn = {};
    start(s);
  });
}

/** Firebase's own default addresses send people on to tapline.brassandember.com, but only online and only once every log
 *  saved on this address has reached the server: the unsent ones live in this address's own storage and would stay behind. */
function moveHome(db: Parameters<typeof sentOrWaiting>[0]): void {
  const home = canonicalUrl(location);
  if (!home || !navigator.onLine) return;
  // Go only when everything is sent, and check again just before going: an entry opened or saved during the wait stays here.
  void sentOrWaiting(db, 10_000).then(async (sent) => {
    if (!sent || app.querySelector('.entry') || controller?.busy()) return;
    if (!(await sentOrWaiting(db, 2_000)) || app.querySelector('.entry')) return;
    location.replace(home);
  });
}

// On a copy the guard has already replaced the page with its notice: start nothing.
if (!window.BrassEmberCopyGuard?.blocked) boot().catch((e) => {
  app.innerHTML = '';
  const p = document.createElement('p');
  p.textContent = e instanceof Error ? e.message : "Tapline couldn't start.";
  app.append(p);
});
