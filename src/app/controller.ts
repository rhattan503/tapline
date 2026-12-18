// App controller: holds what is loaded and turns taps and forms into log entries and admin work.
// Guarantee: no DOM and no Firebase in here; a double tap saves one entry; owner work runs only for the
// owner and only with signal; a failure is said in words and never counted as done. Copyright (c) Brass & Ember.
import { photoImportSummary, type ZipLeftOut } from '../domain/importReport';
import type { Admin } from '../data/admin';
import type { Events, Sites, Store } from '../data/store';
import { renderRollup } from '../ui/owner/rollup';
import { seasonCsv, seasonTotals } from '../domain/seasonLog';
import { findTidy } from '../domain/tidy';
import { buildPdf, pdfBytes, type PdfImage } from '../domain/pdf';
import { ALL_SECTIONS, buildResearchReport } from '../report/researchReport';
import { guideBlocks } from '../ui/guide';
import { buildFeedbackEvent, buildTankEvent, buildTreeEvent, type TapDetail } from '../domain/events';
import { batchWords, isBatchAction, planBatch, type BatchAction } from '../domain/batch';
import { buildExport } from '../domain/export';
import { buildResearchExport } from '../domain/research';
import { flowScore, type DayForecast } from '../domain/outlook';
import { seasonOf } from '../domain/season';
import { deriveTreeStatus } from '../domain/status';
import type { Role, TreeStatus } from '../domain/types';
import { metricsModel } from '../ui/field/metricsModel';
import { renderSeasonReport } from '../report/season';
import { MAX_NOTE, renderEntry, type Entry } from '../ui/field/entry';
import { validateBrix, validateSyrup, validateTankLog, validateTapDetail } from '../ui/field/logform';
import { exportGpx } from '../domain/gaia';
import { mapModel, offlineEstimate, type MapModel, type MapState, type OfflineView } from '../ui/field/map';
import { CAPTURE_SECS, heightCheck, SAMPLE_MAX_AGE_MS, averageFixes, buildPoint, nextPointName } from '../domain/newPoint';
import { makeZip } from '../domain/zipWrite';
import { emptyWalk, readWalk, saveWalk, stepWalk, WALK_MAX, type WalkState } from '../domain/walk';
import { arrowRotation, chooseHeading, facingWords, smoothDeg, worthDrawing } from '../domain/heading';
import { declination } from '../domain/compass';
import { latestPhotoId, treesWithPhotos } from '../domain/pins';
import { distanceM, distanceWords, patchInfo, propertyRollup, type Here } from '../domain/geo';
import { LAYERS, LAYER_KEY, layerById, type MapLayer } from '../domain/tiles';
import { OFFLINE_KEY, readRecord, type OfflineRecord, type Progress } from '../map/offline';
import { renderToast } from '../ui/toast';
import { THEME_KEY, parseTheme, type ThemePref } from './theme';
import { MODE_KEY, parseMode, type ModePref } from './mode';
import type { OutlookForecast } from '../ui/field/outlook';
import { readPhotoFix } from '../domain/exif';
import { nearestTree } from '../domain/photo';
import { renderGaiaCard, renderLandGroup, renderPeopleGroup, ownerGroup } from '../ui/owner/admin';
import { dashboardModel, pacificDate } from '../ui/owner/dashboardModel';
import { renderExportCard, renderResearchCard } from '../ui/owner/exportCard';
import { resolveAction } from './actions';
import { buildAppData } from './appData';
import { resolveRoute } from './router';
import type { CompassView } from '../ui/field/compass';
import { parseView, VIEW_KEY, type ViewPref } from './layout';
import { renderAppBar } from '../ui/accountMenu';
import { APP_VERSION, UPDATES, SEEN_KEY, hasUnseenUpdate, latestUpdateId, soonList, type SoonRow } from './updates';
import { renderScreen } from './shell';
import { analyzeProfile, sampleRoute, towardTank, pathLength } from '../domain/terrain';
import type { LineCheck } from '../ui/field/mapTools';
import { UNITS_KEY, parseUnits, setUnits, heightWords, lengthWords, isMetric, FT, type UnitSystem } from '../domain/units';

export interface ControllerDeps {
  session: { uid: string; email: string; role: Role; name?: string; photo?: string };
  /** Ground height in metres for each point from free elevation tiles, or null with no signal. */
  terrain?: { heights(points: { lat: number; lon: number }[]): Promise<number[] | null> };
  store: Partial<Pick<Store, 'addLine' | 'renameLine' | 'removeLine'>> & Pick<Store, 'logTreeEvent' | 'logTankEvent' | 'watchSites' | 'watchEvents' | 'watchWeather' | 'watchSoon' | 'watchProperties' | 'setTrunk' | 'addTree' | 'pendingWriteCount' | 'saveWeather' | 'savePhoto' | 'loadPhoto'>;
  photos: { shrink(file: Blob): Promise<string> };
  admin: Pick<Admin, 'importGaia' | 'exportGaia' | 'researchData' | 'inviteUser' | 'updatePerson' | 'removeInvite' | 'removeTree' | 'saveSoon' | 'saveProperties' | 'removeSoon' | 'setDisabled' | 'people' | 'exportData' | 'spendOldInvites'>;
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  /** `keepMs`: how long the file's address stays valid; a big export's pages use a short one so they don't pile up in memory. */
  download(name: string, text: string | Uint8Array, type?: string, keepMs?: number): void;
  /** A pause between a big export's pages; the real one waits, tests don't. */
  wait?(ms: number): Promise<void>;
  /** A picture from this site as one-byte characters, or null when it cannot be fetched. */
  fetchImage(url: string): Promise<string | null>;
  fetchForecast(lat: number, lon: number): Promise<OutlookForecast>;
  /** Whether the browser can install this app right now; the account menu then offers Install. */
  canInstall?: () => boolean;
  now(): number;
  online(): boolean;
  render(): void;
  /** Downloads map pictures into the phone's saved copy; resolves with how many saved and failed. Rejects only if stopped. */
  saveOffline?(urls: string[], onProgress: (p: Progress) => void, signal: AbortSignal): Promise<{ saved: number; failed: number; bytes: number }>;
  /** Deletes the saved map pictures. */
  removeOffline?(): Promise<void>;
  /** Asks the browser to keep the saved map when the phone is short of space. */
  keepStorage?(): Promise<boolean>;
  /** Follows this phone's GPS (it works with no signal). Returns the way to stop. */
  watchPosition?(on: (here: Here) => void, onError: (why: string) => void): () => void;
  /** Follows the phone's compass (magnetic degrees). Must be called straight from a tap: iPhones ask permission then. Returns the way to stop. */
  watchHeading?(on: (h: { deg: number; accuracy?: number }) => void, onError: (why: 'denied' | 'none' | 'unsupported') => void): () => void;
  /** Moves the dial in place, so a turning phone does not redraw the page. Returns false when the dial is not on screen. */
  paintCompass?(view: CompassView): boolean;
  /** Turns the arrow on the map's blue dot in place. */
  paintHeading?(h: { deg: number; rot: number } | undefined): void;
}

const NORTH_KEY = 'tapline.north';
const EXPORT_KEY = 'tapline.lastExportAt';
const DOUBLE_TAP_MS = 2000;
const REFETCH_MS = 30 * 60_000;
const MAX_PICK_BYTES = 40_000_000; // a phone camera file, before it is shrunk
const SHOWN_PHOTOS = 6;

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Our own errors are already plain words; Firebase's carry a code and are not. */
const reason = (e: unknown): string =>
  e instanceof Error && !('code' in e) ? e.message : 'Check your signal and try again.';

const PHOTO_CACHE_MAX = 24;

export function createController(d: ControllerDeps) {
  const { uid, role } = d.session;
  const season = seasonOf(d.now());
  let sites: Sites | undefined;
  let events: Events = { treeEvents: [], tankEvents: [] };
  let weather: DayForecast[] = [];
  let forecast: OutlookForecast | null = null;
  let forecastTried: number | undefined;
  let pending: number | undefined;
  let entry: Entry | undefined;
  let entryError = '';
  let notice = '';
  let alert = '';
  let people: Awaited<ReturnType<Admin['people']>> | undefined;
  let peopleAsked = false;
  let formKey = 0;
  let soon: SoonRow[] | null = null; // the owner's saved Coming soon list, once loaded
  let soonEditing: string | undefined; // an entry's id, or 'new'
  let properties: { id: string; name: string }[] = []; // names the owner gave the patches of woods
  let inviteError: string | undefined; // why the last invite failed, shown beside the email field
  let adding = false; // the Add a point here form is open
  let addError = '';
  let addTimer: ReturnType<typeof setInterval> | undefined; // redraws once a second so the capture bar moves
  let addFirstFixAt: number | undefined;
  const OUTLINE_KEY = 'tapline.outline';
  let outlineOn = readStored(OUTLINE_KEY) !== 'off'; // on unless this phone turned it off
  const SLOPE_KEY = 'tapline.slope';
  let slopeOn = readStored(SLOPE_KEY) === 'on';
  let measuring = false;
  let measurePts: { lat: number; lon: number }[] = [];
  let measureNote = '';
  let measureToken = 0;
  let recording = false;
  let recPts: { lat: number; lon: number }[] = [];
  let recError = '';
  let rec: WalkState = emptyWalk(); // the walk's filter state; recPts mirrors rec.pts
  const REC_MAX = WALK_MAX;
  let recPaused = false; // a walk waiting to be resumed from Walk a line: other GPS use does not add to it
  let hideMark = false; // Hide me was pressed during a walk: the dot is not drawn, the walk and the fixes carry on
  const keepWalk = (): void => saveWalk(d.storage, recPts, d.now(), uid);
  // A walk the page lost (reload, phone sleep, a crash) comes back with its points; the GPS has to be started again from Walk a line.
  if (role !== 'expert' && d.store.addLine) {
    const saved = readWalk(d.storage, d.now(), uid);
    if (saved.length) { recording = true; recPaused = true; recPts = saved; rec = { pts: saved, lastAt: 0 }; recError = `Your walk was kept: ${saved.length} point${saved.length === 1 ? '' : 's'} so far. Press Walk a line to carry on from where you are, or Cancel to throw it away.`; }
  }
  /** One more place for the measure tool; the second one gives the distance now and the height difference when the ground heights arrive. */
  function addMeasurePoint(la: number, lo: number): void {
    if (measurePts.length >= 2) measurePts = [];
    measurePts = [...measurePts, { lat: la, lon: lo }];
    const token = ++measureToken;
    if (measurePts.length < 2) { measureNote = 'Now tap the second place.'; d.render(); return; }
    const [a, b] = measurePts as [{ lat: number; lon: number }, { lat: number; lon: number }];
    const far = distanceWords(distanceM(a, b));
    measureNote = `${far} apart. Looking up the heights…`;
    d.render();
    void (d.terrain?.heights([a, b]) ?? Promise.resolve(null)).then((h) => {
      if (token !== measureToken) return;
      measureNote = h ? `${far} apart. The second place is ${heightWords(Math.abs(h[1]! - h[0]!))} ${h[1]! < h[0]! ? 'lower' : 'higher'} than the first, from a ground model good to about ${lengthWords(4)}.` : `${far} apart. The height difference needs signal.`;
      d.render();
    });
  }
  const lineChecks: Record<string, LineCheck> = {};
  const checkToken: Record<string, number> = {};
  let recStartedWatch = false; // the walk turned the GPS on, so ending it turns it off again
  function endRecording(): void {
    recording = false; recPaused = false; hideMark = false; recPts = []; rec = emptyWalk(); recError = ''; keepWalk();
    if (recStartedWatch && stopWatching && !adding && !compassWatch) { endMapCompass(); stopWatching(); stopWatching = undefined; here = undefined; follow = false; }
    recStartedWatch = false;
  }
  function openAdd(): void {
    if (role === 'expert') return;
    adding = true; addError = ''; addSamples = []; addFirstFixAt = undefined; // a fresh reading starts it: the last one may be from before you walked here
    if (!addTimer) addTimer = setInterval(() => { if (adding) d.render(); }, 1000);
    if (!stopWatching) toggleHere(); // the spot comes from the GPS, so start finding it
    d.render();
  }
  let addWarned = false; // the height warning was shown once for this form, so the next Save keeps the point
  const closeAdd = (): void => { adding = false; addError = ''; addSamples = []; addFirstFixAt = undefined; addWarned = false; if (addTimer) { clearInterval(addTimer); addTimer = undefined; } };
  let addSamples: { h: Here; at: number }[] = []; // readings taken while the form is open, averaged when saved
  let lineRenaming: string | undefined; // the line whose name is being changed
  let lineConfirm: string | undefined; // the line waiting on a yes to be deleted
  let tidyConfirm: string | undefined; // the repeated site waiting on a yes to be removed
  let soonConfirm: string | undefined; // the entry waiting on a yes to delete
  let editingPerson: string | undefined; // the email of the person whose row is open for editing
  let busy = false;
  let photo: { name: string; blob: Blob } | undefined;
  let sending = false;
  const photoCache = new Map<string, string>();
  const photoAsked = new Set<string>();
  let stops: (() => void)[] = [];
  const tapped = new Map<string, number>();
  let viewPref: ViewPref = parseView(readPref());
  let unitsPref: UnitSystem = parseUnits(readStored(UNITS_KEY));
  setUnits(unitsPref);
  let themePref: ThemePref = parseTheme(readStored(THEME_KEY));
  let modePref: ModePref = parseMode(readStored(MODE_KEY));
  let layer: MapLayer['id'] = layerById(readStored(LAYER_KEY)).id;
  let selected: string | undefined;
  let follow = false;
  let offline: { phase: OfflineView['phase']; done: number; total: number; failed: number } = { phase: 'idle', done: 0, total: 0, failed: 0 };
  let offlineStop: AbortController | undefined;
  let mapFull = false;
  let here: Here | undefined;
  let hereNote = '';
  let stopWatching: (() => void) | undefined;
  let stopHeading: (() => void) | undefined;
  let compassWatch = false; // the location follow was started by the compass, so it stops with it
  let heading: { deg: number; accuracy?: number } | undefined;
  let compassErr: CompassView['err'];
  // The arrow on the blue dot: the compass runs only while the dot is on the map, and the arrow is drawn at most every 250 ms.
  let stopMapCompass: (() => void) | undefined;
  let mapCompassDeg: number | undefined; // magnetic, smoothed
  let arrow: { deg: number; rot: number } | undefined;
  let arrowAt = -Infinity;
  let arrowWords = '';
  let arrowRenderAt = -Infinity;
  let compassTarget: string | undefined;
  let trueNorth = readStored(NORTH_KEY) !== 'mag';
  let deskSort: 'name' | 'ele' | 'plan' | 'status' = 'name';
  let deskDir: 'asc' | 'desc' = 'asc';
  let peek: string | undefined;
  let selecting = false;
  let picked: string[] = [];
  let batching = false;
  let menuOpen = false;

  function readStored(key: string): string | null {
    try { return d.storage.getItem(key); } catch { return null; }
  }
  function readPref(): string | null { return readStored(VIEW_KEY); }

  const statusMap = (): Record<string, TreeStatus> => {
    const out: Record<string, TreeStatus> = {};
    for (const t of sites?.trees ?? []) out[t.id] = deriveTreeStatus(events.treeEvents.filter((e) => e.treeId === t.id && e.season === season), season);
    return out;
  };
  const mapState = (): MapState => ({
    trees: sites?.trees ?? [], tank: sites?.tanks[0], lines: sites?.lines ?? [], area: sites?.areas?.[0], outlineOn, status: statusMap(), layer, here, heading: here ? arrow : undefined, hideMe: hideMark, follow,
    photoBadges: treesWithPhotos(events.treeEvents), photo: selectedPhoto(),
    watching: !!stopWatching, hereNote, full: mapFull, selected,
    add: role === 'expert' ? undefined : { open: adding, error: addError || undefined, readings: addSamples.length, secs: addFirstFixAt === undefined ? 0 : Math.min(CAPTURE_SECS, Math.floor((d.now() - addFirstFixAt) / 1000)), goal: CAPTURE_SECS, suggested: nextPointName(sites?.trees ?? []) },
    offline: { ...offline, saved: readRecord(d.storage) ?? undefined, online: d.online() },
    slope: slopeOn, measuring, measure: measurePts, measureNote,
    record: role === 'expert' || !d.store.addLine ? undefined : { on: recording, pts: recPts, error: recError || undefined, suggested: `Line ${(sites?.lines.length ?? 0) + 1}` },
    checks: lineChecks,
    lineEdit: role === 'expert' || !d.store.renameLine ? undefined : { can: true, renaming: lineRenaming, confirm: lineConfirm },
  });
  /** The selected tree's newest photo: only that one is ever loaded for the map. */
  function selectedPhoto(): { id: string; at: number; src?: string } | undefined {
    if (!selected) return undefined;
    const id = latestPhotoId(events.treeEvents, selected);
    if (!id) return undefined;
    return { id, at: events.treeEvents.find((e) => e.treeId === selected && e.photoIds?.[0] === id)?.at ?? 0, src: photoCache.get(id) };
  }
  /** Works out which way to draw the arrow. True when it moved enough to draw. */
  function refreshArrow(): boolean {
    if (!here) { const had = !!arrow; arrow = undefined; arrowWords = ''; return had; }
    const decl = declination(here.lat, here.lon, (here.altM ?? 0) / 1000) ?? 0;
    const deg = chooseHeading({ gpsDeg: here.headingDeg, speedMps: here.speedMps, compassDeg: mapCompassDeg, declDeg: decl });
    if (deg === undefined) { const had = !!arrow; arrow = undefined; arrowWords = ''; return had; }
    if (arrow && !worthDrawing(arrow.deg, deg, arrowAt, d.now())) return false;
    arrow = { deg, rot: arrowRotation(arrow?.rot, deg) };
    arrowAt = d.now();
    return true;
  }
  function startMapCompass(): void {
    if (stopMapCompass || !d.watchHeading) return;
    stopMapCompass = d.watchHeading((h) => {
      mapCompassDeg = smoothDeg(mapCompassDeg, h.deg);
      if (!refreshArrow()) return;
      const w = arrow ? facingWords(arrow.deg) : '';
      // The words in the status line change only when the facing word does, and not more than every 1.5 s, so a screen reader is not read to.
      if (w !== arrowWords && d.now() - arrowRenderAt >= 1500) { arrowWords = w; arrowRenderAt = d.now(); d.render(); } else d.paintHeading?.(arrow);
    }, () => { stopMapCompass?.(); stopMapCompass = undefined; mapCompassDeg = undefined; refreshArrow(); d.render(); }); // no compass or no permission: the arrow simply stays away
  }
  function endMapCompass(): void { stopMapCompass?.(); stopMapCompass = undefined; mapCompassDeg = undefined; arrow = undefined; arrowWords = ''; }
  /** The nearest tree still to tap, from where this phone is (or the first one when there is no fix). */
  function nextToTap(): string | undefined {
    const open = (sites?.trees ?? []).filter((t) => t.kind === 'tree' && t.tapPlan !== 'no' && (statusMap()[t.id] ?? 'untapped') === 'untapped');
    if (!open.length) return undefined;
    if (!here) return open[0]!.id;
    return open.reduce((a, b) => (distanceM(here!, b) < distanceM(here!, a) ? b : a)).id;
  }
  async function saveOffline(): Promise<void> {
    if (!d.saveOffline || !sites || offline.phase === 'saving') return;
    if (!d.online()) { say('Get signal to save the map.'); return; }
    const plan = offlineEstimate({ trees: sites.trees, tank: sites.tanks[0] });
    if (!plan.urls.length) return;
    offlineStop = new AbortController();
    offline = { phase: 'saving', done: 0, total: plan.urls.length, failed: 0 };
    d.render();
    void d.keepStorage?.();
    try {
      const r = await d.saveOffline(plan.urls, (p) => { offline = { phase: 'saving', ...p }; d.render(); }, offlineStop.signal);
      if (offlineStop.signal.aborted) { offline = { phase: 'idle', done: 0, total: 0, failed: 0 }; }
      else {
        const rec: OfflineRecord = { at: d.now(), tiles: r.saved, bytes: r.bytes, layers: ['satellite', 'topo'] };
        try { d.storage.setItem(OFFLINE_KEY, JSON.stringify(rec)); } catch { /* the pictures are saved; only the note of when is lost */ }
        // More than one picture in ten missing means the signal dropped, not the edge of the server's coverage.
        offline = { phase: r.failed > plan.urls.length / 10 ? 'failed' : 'idle', done: 0, total: 0, failed: r.failed };
      }
    } catch { offline = { phase: 'failed', done: 0, total: 0, failed: 0 }; }
    offlineStop = undefined;
    d.render();
  }
  // A new GPS fix redraws at most every 2.5 seconds, so the list does not reorder under a finger and the compass picker keeps its place.
  let lastFixDraw = -Infinity;
  let fixTimer: ReturnType<typeof setTimeout> | undefined;
  function onFix(h: Here): void {
    here = h; hereNote = '';
    if (refreshArrow()) arrowWords = arrow ? facingWords(arrow.deg) : '';
    if (recording && !recPaused) {
      const r = stepWalk({ ...rec, pts: recPts }, h, d.now());
      if (r.full) recError = `That is the longest line Tapline keeps (${REC_MAX} points). Save it now, then walk the rest as a second line.`;
      else if (r.state.pts !== recPts) { rec = r.state; recPts = r.state.pts; keepWalk(); }
      else rec = r.state;
    }
    if (adding) {
      // Only readings from where the person stands now: old ones, or ones from before they walked, are dropped.
      const now = d.now();
      addSamples = addSamples.filter((x) => now - x.at <= SAMPLE_MAX_AGE_MS);
      const centre = averageFixes(addSamples.map((x) => x.h));
      if (centre && distanceM(centre, h) > 10 + h.accuracyM + centre.accuracyM) { addSamples = []; addFirstFixAt = undefined; }
      addFirstFixAt ??= now;
      addSamples.push({ h, at: now });
      if (addSamples.length > 60) addSamples.shift();
    }
    if (d.now() - lastFixDraw < 2500) {
      // Draw the newest fix once the pause is over, so the last position is never left unshown.
      if (!fixTimer) fixTimer = setTimeout(() => { fixTimer = undefined; lastFixDraw = d.now(); d.render(); }, 2500 - (d.now() - lastFixDraw));
      return;
    }
    lastFixDraw = d.now();
    d.render();
  }

  /** First press finds where you are and follows; pressed again while you have wandered off it follows again; then it stops. */
  function toggleHere(): void {
    if (recording && stopWatching && follow && !hideMark) { follow = false; hideMark = true; d.render(); return; } // a walk in progress keeps the GPS on; only the marker hides
    if (stopWatching && follow) { endMapCompass(); stopWatching(); stopWatching = undefined; here = undefined; addSamples = []; addFirstFixAt = undefined; hereNote = ''; follow = false; d.render(); return; }
    if (stopWatching) { follow = true; hideMark = false; d.render(); return; }
    if (!d.watchPosition) { hereNote = 'This phone cannot share where it is.'; d.render(); return; }
    hereNote = '';
    follow = true;
    startMapCompass(); // straight from the tap: iPhones ask for the compass here
    stopWatching = d.watchPosition(onFix, (why) => {
      endMapCompass(); stopWatching?.(); stopWatching = undefined; here = undefined; addSamples = []; addFirstFixAt = undefined; follow = false; hereNote = why;
      hideMark = false; // no dot to hide once the GPS is gone: Find me after this shows it
      if (recording) recPaused = true;
      if (recording) recError = `The GPS stopped (${why.replace(/[.\s]+$/, '')}). Your ${recPts.length} point${recPts.length === 1 ? '' : 's'} so far are kept. Press Walk a line to carry on from where you are.`;
      d.render();
    });
    d.render();
  }
  const compassView = (): CompassView => ({
    on: !!stopHeading || compassWatch, heading: heading?.deg, accuracy: heading?.accuracy, err: compassErr, trueNorth, here, hereNote,
    points: [...(sites?.trees.filter((t) => t.kind === 'tree') ?? []).map((t) => ({ id: t.id, name: t.name, lat: t.lat, lon: t.lon, kind: 'tree' as const })),
      ...(sites?.tanks ?? []).map((t) => ({ id: t.id, name: t.name || 'Tank', lat: t.lat, lon: t.lon, kind: 'tank' as const }))],
    targetId: compassTarget, now: d.now(),
  });
  function startCompass(): void {
    compassErr = undefined; heading = undefined;
    if (d.watchHeading) {
      stopHeading = d.watchHeading((h) => {
        const first = heading === undefined;
        const prev = heading?.deg;
        // smoothed the short way round, so 359 to 1 does not spin
        const deg = prev === undefined ? h.deg : (prev + ((((h.deg - prev + 540) % 360) - 180) * 0.35) + 360) % 360;
        heading = { deg, accuracy: h.accuracy };
        if (first || !d.paintCompass?.(compassView())) d.render();
      }, (why) => { compassErr = why; stopHeading?.(); stopHeading = undefined; d.render(); });
    } else compassErr = 'unsupported';
    if (!stopWatching && d.watchPosition) {
      compassWatch = true;
      stopWatching = d.watchPosition(onFix, (why) => {
        stopWatching?.(); stopWatching = undefined; here = undefined; addSamples = []; addFirstFixAt = undefined; compassWatch = false; hereNote = why; d.render();
      });
    } else compassWatch = false;
    d.render();
  }
  function stopCompass(): void {
    stopHeading?.(); stopHeading = undefined; heading = undefined; compassErr = undefined;
    if (compassWatch) { stopWatching?.(); stopWatching = undefined; here = undefined; addSamples = []; addFirstFixAt = undefined; compassWatch = false; }
    d.render();
  }
  const say = (message: string): void => { notice = message; d.render(); };
  const todayForecast = (): DayForecast | undefined => forecast?.days.find((day) => day.date === pacificDate(d.now()));

  function loadForecast(): void {
    const at = sites?.tanks[0] ?? sites?.trees[0];
    if (!at || (forecastTried !== undefined && d.now() - forecastTried < REFETCH_MS)) return;
    forecastTried = d.now();
    d.fetchForecast(at.lat, at.lon).then((f) => {
      forecast = { ...f, source: { lat: at.lat, lon: at.lon, what: sites?.tanks[0] ? 'the tank' : 'the first tree' } };
      if (!f.stale) void d.store.saveWeather(f.days);
      d.render();
    }).catch(() => { forecastTried = undefined; }); // the outlook screen already says there is none
  }

  function loadPeople(): void {
    if (peopleAsked || !d.online()) return;
    peopleAsked = true;
    sweepInvites().then(() => d.admin.people()).then((p) => { people = p; d.render(); })
      .catch((e) => say(`The list of people did not load. ${reason(e)}`));
  }

  function saved(write: Promise<unknown>, words: string): void {
    write.then(() => say(words)).catch((e) => say(`That was not saved. ${reason(e)}`));
  }

  const stamp = () => ({ id: crypto.randomUUID(), season, at: d.now(), by: uid, role });

  function logTree(treeId: string, action: string, note?: string, photoIds?: string[], brix?: number, detail?: TapDetail): void {
    const e = buildTreeEvent({ ...stamp(), treeId, action, note, photoIds, brix, detail });
    if (!e) return say("Your role can't do that.");
    const { at, by, role: as, ...input } = e; // the store stamps these itself
    saved(d.store.logTreeEvent(input), 'Saved.');
  }

  function logTank(tankId: string, action: string, extra: { gallons?: number; syrup?: number; brix?: number; note?: string; lineId?: string } = {}): void {
    const e = buildTankEvent({ ...stamp(), tankId, action, gallons: extra.gallons, syrup: extra.syrup, brix: extra.brix, note: extra.note });
    if (!e) return say("Your role can't do that.");
    const { at, by, role: as, ...input } = e;
    saved(d.store.logTankEvent(extra.lineId ? { ...input, lineId: extra.lineId } : input), 'Saved.');
  }

  function logFlow(spotOn: boolean, flow: number): void {
    const tank = sites?.tanks[0];
    if (!tank) return say('There is no tank yet, so there is nowhere to record this.');
    const e = buildFeedbackEvent({ ...stamp(), tankId: tank.id, spotOn, flow });
    if (!e) return say("Your role can't do that.");
    const { at, by, role: as, ...input } = e;
    saved(d.store.logTankEvent(input), 'Saved. Thanks for checking the forecast.');
  }

  /** Each tree's step right now, from what is saved, so a batch is judged on the latest records. */
  function batchStatus(): Record<string, TreeStatus> {
    const out: Record<string, TreeStatus> = {};
    for (const t of sites?.trees ?? []) out[t.id] = deriveTreeStatus(events.treeEvents.filter((e) => e.treeId === t.id && e.season === season), season);
    return out;
  }

  /** One saved entry per tree, in order, so a lost signal leaves each one queued like any other entry. */
  function logBatch(action: BatchAction, status: Record<string, TreeStatus>): void {
    if (batching || role === 'expert') return;
    const { apply, skipped } = planBatch(action, picked, status);
    if (apply.length === 0) return say(batchWords(action, 0, skipped, 0));
    batching = true;
    const writes = apply.map((treeId) => {
      const e = buildTreeEvent({ ...stamp(), treeId, action });
      if (!e) return Promise.reject(new Error('role'));
      const { at, by, role: as, ...input } = e;
      return d.store.logTreeEvent(input);
    });
    Promise.allSettled(writes).then((r) => {
      const failed = r.filter((x) => x.status === 'rejected').length;
      // Keep only the trees that did not save, so "try those again" is one tap.
      picked = apply.filter((_, i) => r[i]!.status === 'rejected');
      if (failed === 0) { selecting = false; picked = []; }
      say(batchWords(action, apply.length - failed, skipped, failed));
    }).finally(() => { batching = false; });
  }

  function firstTap(key: string): boolean {
    const last = tapped.get(key);
    if (last !== undefined && d.now() - last < DOUBLE_TAP_MS) return false;
    tapped.set(key, d.now());
    return true;
  }

  const photoRetryAt = new Map<string, number>();
  function wantPhoto(id: string): void {
    if (photoCache.has(id) || photoAsked.has(id)) return;
    // A photo that is not on this phone yet is asked for again after a pause, not on every redraw.
    if ((photoRetryAt.get(id) ?? 0) > d.now()) return;
    photoAsked.add(id);
    const later = (): void => { photoAsked.delete(id); photoRetryAt.set(id, d.now() + 5 * 60_000); };
    d.store.loadPhoto(id).then((src) => {
      if (!src) { later(); return; }
      photoCache.set(id, src);
      // Keep the pictures on screen, not every one ever seen: the oldest go first.
      if (photoCache.size > PHOTO_CACHE_MAX) { const old = photoCache.keys().next().value as string; photoCache.delete(old); photoAsked.delete(old); }
      d.render();
    }).catch(later);
  }

  function open(next: Entry): void {
    entry = next;
    photo = undefined;
    entryError = '';
    notice = '';
    d.render();
  }

  function fail(message: string): void {
    entryError = message;
    d.render();
  }

  /** Owner work: needs signal, one at a time, and says what happened. */
  const projectName = (): string => properties.find((p) => p.id === '_project')?.name ?? '';
  let guideBusy = false;
  /** A job with a known size shows a bar in the popup: what it is doing, how many are done, out of how many. */
  let progress: { label: string; done: number; total: number } | undefined;
  async function ownerWork(work: () => Promise<string>, staff = false, onError?: (why: string) => void): Promise<void> {
    if (role !== 'owner' && !(staff && role === 'operator')) return;
    if (!d.online()) return say('You need signal for this.');
    if (busy) return say('Still working on the last one. Try again in a moment.');
    busy = true;
    say('Working on it…');
    try {
      notice = await work();
    } catch (e) {
      progress = undefined;
      if (onError) { notice = ''; onError(reason(e)); } else notice = `That did not work. ${reason(e)}`;
    }
    busy = false;
    progress = undefined;
    d.render();
  }

  let invitesSwept = false;
  /** Once per visit, owner only: an invite that has been used is stamped, so it can't make the account again (see firestore.rules). */
  async function sweepInvites(): Promise<void> {
    if (role !== 'owner' || invitesSwept) return;
    invitesSwept = true;
    await d.admin.spendOldInvites().catch(() => 0);
  }
  async function reloadPeople(): Promise<void> {
    peopleAsked = true;
    await sweepInvites();
    people = await d.admin.people();
  }

  function setDisabled(target: string | undefined, off: boolean): void {
    if (!target || target === uid) return;
    void ownerWork(async () => {
      await d.admin.setDisabled(target, off);
      await reloadPeople();
      return off ? 'Turned off. They can no longer read or log.' : 'Turned back on.';
    });
  }

  const exportAll = () => ownerWork(async () => {
    const now = d.now();
    const base = `tapline-${pacificDate(now)}`;
    // Pictures go out a page at a time in their own files, so a big library never sits in memory whole.
    const input = await d.admin.exportData(now, async (page, n) => {
      d.download(`${base}-photos-${n}.json`, JSON.stringify(page), 'application/json', 30_000);
      await (d.wait ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms))))(2000); // about fifteen pages are ever held by the browser
    });
    const out = buildExport(input, input.photoSummaries);
    d.download(`${base}.json`, out.json, 'application/json');
    for (const [name, csv] of Object.entries(out.csv)) d.download(`${base}-${name}.csv`, csv, 'text/csv');
    d.storage.setItem(EXPORT_KEY, String(now));
    return input.photoSummaries?.length ? 'Saved a copy to your downloads, with the photos in numbered files. Move it all somewhere safe.' : 'Saved a copy to your downloads. Move it somewhere safe.';
  });

  // An anonymous data set for a university team (see domain/research.ts). The owner chooses who gets it.
  const exportResearch = (fields: Record<string, string>) => ownerWork(async () => {
    reportUnits = parseUnits(fields.units);
    const now = d.now();
    const i = await d.admin.researchData(now);
    const out = buildResearchExport({ ...i, dateOf: pacificDate }, reportUnits);
    const base = `tapline-research-${pacificDate(now)}`;
    const files = [...Object.entries(out.csv).map(([name, csv]) => ({ name: `${name}.csv`, text: csv })), { name: 'README.txt', text: out.readme }];
    d.download(`${base}.zip`, makeZip(files), 'application/zip'); // one file: a browser may block several downloads in a row
    return `Saved ${base}.zip to your downloads, with ${files.length - 1} spreadsheet files and a README inside. It holds no names, notes or photos.`;
  }, true);

  let reportUnits: UnitSystem | undefined; // the units chosen for the report and files; the screen's own unit until one is chosen
  let reportOff: ReadonlySet<string> = new Set();
  let reportFor = '';
  const exportReport = (fields: Record<string, string>) => {
    const sections = ALL_SECTIONS.filter((id) => fields[`sec_${id}`] !== undefined);
    reportUnits = parseUnits(fields.units);
    reportOff = new Set(ALL_SECTIONS.filter((id) => !sections.includes(id))); reportFor = (fields.preparedFor ?? '').slice(0, 80); // kept, so the report's choices survive the redraw while it works
    return ownerWork(async () => {
      const now = d.now();
      const i = await d.admin.researchData(now);
      const pdf = buildResearchReport({ ...i, dateOf: pacificDate }, { sections, preparedFor: fields.preparedFor, units: reportUnits });
      d.download(`Tapline Research Report ${pacificDate(now)}.pdf`, pdfBytes(pdf), 'application/pdf');
      return 'Saved the research report to your downloads. It holds no names, notes or photos.';
    }, true);
  };

  const exportGaia = () => ownerWork(async () => {
    d.download(`tapline-${pacificDate(d.now())}.gpx`, await d.admin.exportGaia(), 'application/gpx+xml');
    return 'Saved a GPX file. Gaia will import it as a new folder.';
  }, true);

  function status(): string {
    if (pending === undefined) return '';
    const words = pending === 0 ? 'All sent'
      : d.online() ? `Sending ${pending} saved ${pending === 1 ? 'entry' : 'entries'}`
      : 'Saved on this phone, will send when you have signal';
    // Nothing waiting is not worth a line of its own on every page: it is said to screen readers and shown only when something waits.
    return `<p class="sync${pending === 0 ? ' visually-hidden' : ''}" role="status">${words}</p>`;
  }

  function view(hash: string): string {
    // Opening Latest updates is what clears the badge on the account button.
    if (resolveRoute(hash, role).screen === 'updates' && hasUnseenUpdate(readStored(SEEN_KEY))) {
      try { d.storage.setItem(SEEN_KEY, latestUpdateId()); } catch { /* private mode: the badge returns next time */ }
    }
    const account = { name: d.session.name, email: d.session.email, photo: d.session.photo, role };
    const top = renderAppBar(account, { open: menuOpen, unseen: hasUnseenUpdate(readStored(SEEN_KEY)), theme: themePref, installable: d.canInstall?.() ?? false })
      + status()
      + (alert ? `<div class="alert" role="alert"><p>${esc(alert)}</p><button type="button" class="btn btn-quiet" data-action="dismiss">OK</button></div>` : '')
      + (notice ? renderToast(notice, busy, progress) : '');
    if (!sites) return `${top}<p class="note">Loading your trees…</p>`;

    const route = resolveRoute(hash, role);
    const today = todayForecast();
    const data = buildAppData({
      role, now: d.now(), season, trees: sites.trees, tank: sites.tanks[0],
      treeEvents: events.treeEvents, tankEvents: events.tankEvents,
      forecast, outlookScore: today ? flowScore(today).score : NaN,
    });
    data.here = here;
    data.properties = properties;
    data.mode = modePref;
    if (route.screen === 'settings') { data.account = account; data.prefs = { theme: themePref, view: viewPref, units: unitsPref }; }
    if (route.screen === 'map') {
      const m = mapState();
      data.lines = m.lines;
      data.area = m.area;
      const sp = m.photo; if (sp) wantPhoto(sp.id);
      data.mapUi = { heading: m.heading, photoBadges: m.photoBadges, photo: m.photo, outlineOn: m.outlineOn, layer: m.layer, watching: m.watching, follow: m.follow, hereNote: m.hereNote, full: m.full, selected: m.selected, offline: m.offline, add: m.add, slope: m.slope, measuring: m.measuring, measure: m.measure, measureNote: m.measureNote, record: m.record, checks: m.checks, lineEdit: m.lineEdit };
    }
    if (route.screen === 'updates') data.soon = { stored: soon, owner: role === 'owner', editing: soonEditing, confirm: soonConfirm };
    if (route.screen === 'compass') { compassTarget = route.targetId; data.compass = compassView(); }
    data.desk = { sort: deskSort, dir: deskDir, peek };
    data.select = route.screen === 'home' && role !== 'expert' ? { on: selecting, picked } : undefined;
    if (route.screen === 'metrics' || (route.screen === 'tank' && role === 'owner')) data.metrics = metricsModel(sites.trees, events, season, weather, d.now());
    if (route.screen === 'calendar') {
      const today = pacificDate(d.now());
      const gallonsByDay: Record<string, number> = {};
      for (const e of new Map(events.tankEvents.filter((x) => x.kind === 'collect' && x.gallons).map((x) => [x.id, x])).values()) {
        const day = pacificDate(e.at);
        gallonsByDay[day] = (gallonsByDay[day] ?? 0) + (e.gallons ?? 0);
      }
      // Saved days first; the live forecast replaces them for the days it covers.
      const days = [...new Map([...weather, ...(forecast?.days ?? [])].map((w) => [w.date, w])).values()];
      data.calendar = { month: route.month ?? today.slice(0, 7), today, days, gallonsByDay };
    }
    if (route.screen === 'dashboard') data.dashboard = dashboardModel(sites, events, season, weather);
    if (route.screen === 'report') data.reportHtml = renderSeasonReport(sites, events, season, weather);

    let after = '';
    if (route.screen === 'dashboard') {
      loadPeople();
      const last = Number(d.storage.getItem(EXPORT_KEY)) || undefined;
      const adminState = { people, selfUid: uid, formKey, editing: editingPerson, tidy: findTidy(sites?.trees ?? [], events.treeEvents), tidyConfirm, inviteError, patches: patchInfo((sites?.trees ?? []).filter((t) => t.kind === 'tree'), properties), project: projectName() };
      after = '<div class="owner-tools">'
        + ownerGroup('season', 'This season', '<div class="btn-row"><a class="btn" href="#/owner/report">Season report</a></div>'
          + renderRollup(projectName(), propertyRollup(sites?.trees ?? [], statusMap(), properties), seasonTotals(events.tankEvents).find((s) => s.season === season)))
        + renderLandGroup(adminState)
        + ownerGroup('share', 'Copies and sharing', renderExportCard(last, d.now(), { off: reportOff, preparedFor: reportFor, units: reportUnits ?? unitsPref }))
        + renderPeopleGroup(adminState) + '</div>';
    } else if (route.screen === 'gaia') {
      after = '<div class="owner-tools">' + renderGaiaCard() + renderResearchCard({ off: reportOff, preparedFor: reportFor, units: reportUnits ?? unitsPref }) + '</div>';
    } else if (route.screen === 'report') {
      after = '<button type="button" class="btn" data-action="download-report">Download the report</button>';
    }
    if (route.screen === 'tree') {
      const seen = new Set<string>();
      data.treePhotos = events.treeEvents
        .filter((e) => e.treeId === route.treeId && e.photoIds?.length)
        .sort((a, b) => b.at - a.at)
        .flatMap((e) => e.photoIds!.map((id) => ({ id, at: e.at })))
        .filter((p) => !seen.has(p.id) && seen.add(p.id))
        .slice(0, SHOWN_PHOTOS)
        .map((p) => ({ ...p, src: photoCache.get(p.id) }));
      data.treePhotos.forEach((p) => wantPhoto(p.id));
    }
    const form = entry ? renderEntry(entry, sites.lines, entryError, photo?.name) : '';
    return top + form + renderScreen(route, data) + after;
  }

  return {
    view,

    /** Whether the account menu is open, so the page can move the focus into it and back. */
    menuIsOpen: (): boolean => menuOpen,
    /** The layout choice for this device, so the page can apply it. */
    viewPref: (): ViewPref => viewPref,
    /** The colour choice for this device, so the page can apply it. */
    themePref: (): ThemePref => themePref,
    /** True while a save or owner job is running, so a page reload waits. */
    busy(): boolean { return busy || sending; },
    /** What the live map should be drawing right now. */
    mapModel(): MapModel | undefined { return sites?.trees.some((t) => t.kind === 'tree') ? mapModel(mapState()) : undefined; },

    start(): void {
      stops = [
        d.store.watchSites((s) => { sites = s; if (lineRenaming && !s.lines.some((l) => l.id === lineRenaming)) lineRenaming = undefined; if (lineConfirm && !s.lines.some((l) => l.id === lineConfirm)) lineConfirm = undefined; loadForecast(); d.render(); }),
        d.store.watchEvents(season, (e) => { events = e; d.render(); }),
        d.store.watchWeather((w) => { weather = w; d.render(); }),
        d.store.watchSoon((r) => { soon = r; d.render(); }),
        d.store.watchProperties((r) => { properties = r; d.render(); }),
        d.store.pendingWriteCount((n) => { pending = n; d.render(); }),
      ];
    },

    /** Signing out: the walked points are wiped from this phone, so the next person to sign in is never offered them. */
    forgetWalk(): void { recPts = []; rec = emptyWalk(); keepWalk(); },

    stop(): void {
      closeAdd();
      stopHeading?.(); stopHeading = undefined;
      stopWatching?.();
      stopWatching = undefined;
      offlineStop?.abort();
      stops.forEach((s) => s());
      stops = [];
    },

    /** The screen changed: an open form and the last message belong to the old one. */
    routed(hash = ''): void {
      if (resolveRoute(hash, role).screen !== 'compass' && (stopHeading || compassWatch)) { stopHeading?.(); stopHeading = undefined; heading = undefined; if (compassWatch) { stopWatching?.(); stopWatching = undefined; here = undefined; addSamples = []; addFirstFixAt = undefined; compassWatch = false; } }
      if (stopMapCompass && resolveRoute(hash, role).screen !== 'map') endMapCompass(); // the compass is only for the map's arrow
      if (adding && resolveRoute(hash, role).screen !== 'map') closeAdd();
      entry = undefined;
      photo = undefined;
      lineRenaming = undefined; lineConfirm = undefined;
      notice = '';
      selecting = false;
      picked = [];
      mapFull = false;
      menuOpen = false;
      if (!people) peopleAsked = false;
      loadForecast();
    },

    notify(message: string): void {
      alert = message;
      d.render();
    },

    /** Signing out removes this phone's copy, so anything unsent would be lost. */
    canSignOut(): boolean {
      if (pending === 0) return true;
      menuOpen = false;
      say('Some entries have not been sent yet. Get signal, wait until the "Sending" message is gone, then sign out.');
      return false;
    },

    /** Returns the address to go to, when the button is a way to another screen. */
    click(name: string, hash: string, data: { value?: string; uid?: string; email?: string; id?: string } = {}): string | undefined {
      const route = resolveRoute(hash, role);
      switch (name) {
        case 'dismiss': alert = ''; d.render(); return;
        case 'dismiss-notice': if (!busy && notice) { notice = ''; d.render(); } return;
        case 'menu-toggle': menuOpen = !menuOpen; d.render(); return;
        case 'menu-close': if (menuOpen) { menuOpen = false; d.render(); } return;
        case 'entry-cancel': entry = undefined; photo = undefined; d.render(); return;
        case 'photo-clear': photo = undefined; d.render(); return;
        case 'flow-pick': {
          if (entry?.target !== 'flow') return;
          entry = undefined;
          logFlow(false, Number(data.value));
          return;
        }
        case 'units-imperial': case 'units-metric': {
          unitsPref = parseUnits(name.slice(6)); setUnits(unitsPref);
          try { d.storage.setItem(UNITS_KEY, unitsPref); } catch { /* private mode: the choice lasts until the page closes */ }
          d.render();
          return;
        }
        case 'view-auto': case 'view-phone': case 'view-tablet': case 'view-desktop': {
          viewPref = parseView(name.slice(5));
          try { d.storage.setItem(VIEW_KEY, viewPref); } catch { /* private mode: the choice lasts until the page closes */ }
          d.render();
          return;
        }
        case 'mode-auto': case 'mode-tapping': case 'mode-collecting': case 'mode-boiling': {
          modePref = parseMode(name.slice(5));
          try { d.storage.setItem(MODE_KEY, modePref); } catch { /* private mode: the choice lasts until the page closes */ }
          d.render();
          return;
        }
        case 'theme-auto': case 'theme-light': case 'theme-dark': {
          themePref = parseTheme(name.slice(6));
          try { d.storage.setItem(THEME_KEY, themePref); } catch { /* private mode: the choice lasts until the page closes */ }
          d.render();
          return;
        }
        case 'map-layer': {
          const next = LAYERS.find((l) => l.id === data.value);
          if (!next) return;
          layer = next.id;
          try { d.storage.setItem(LAYER_KEY, layer); } catch { /* private mode: the choice lasts until the page closes */ }
          d.render();
          return;
        }
        case 'map-outline': {
          outlineOn = !outlineOn;
          try { d.storage.setItem(OUTLINE_KEY, outlineOn ? 'on' : 'off'); } catch { /* lasts until the page closes */ }
          d.render(); return;
        }
        case 'map-slope': {
          slopeOn = !slopeOn;
          try { d.storage.setItem(SLOPE_KEY, slopeOn ? 'on' : 'off'); } catch { /* lasts until the page closes */ }
          d.render(); return;
        }
        case 'map-measure': {
          measuring = !measuring; measurePts = []; measureNote = measuring ? 'Tap two places on the map.' : ''; measureToken++;
          if (measuring) selected = undefined;
          d.render(); return;
        }
        case 'measure-here': {
          if (!measuring || !here) return;
          addMeasurePoint(here.lat, here.lon); return;
        }
        case 'measure-clear': measurePts = []; measureNote = 'Tap two places on the map.'; measureToken++; d.render(); return;
        case 'measure-point': {
          if (!measuring) return;
          const [la, lo] = (data.value ?? '').split(',').map(Number);
          if (!Number.isFinite(la) || !Number.isFinite(lo)) return;
          addMeasurePoint(la!, lo!);
          return;
        }
        case 'record-toggle': {
          if (role === 'expert' || !d.store.addLine) return;
          if (recording && (recPaused || !stopWatching)) { recError = ''; recPaused = false; hideMark = false; rec = { ...rec, lastAt: 0, pending: undefined }; if (!stopWatching) { recStartedWatch = true; toggleHere(); } else { follow = true; d.render(); } return; } // the GPS dropped mid-walk: resume with the points kept
          if (recording && recPts.length >= 2) { recError = 'You are still walking. Save this line below, or press Cancel to throw the walk away.'; d.render(); return; } // the button never throws a walk away by itself
          if (recording) { endRecording(); d.render(); return; }
          recording = true; recPaused = false; hideMark = false; recPts = []; rec = emptyWalk(); recError = ''; keepWalk();
          if (!stopWatching) { toggleHere(); recStartedWatch = true; }
          d.render(); return;
        }
        case 'line-rename': if (role !== 'expert' && d.store.renameLine && sites?.lines.some((l) => l.id === data.value)) { lineRenaming = data.value; lineConfirm = undefined; notice = ''; d.render(); } return;
        case 'line-rename-cancel': lineRenaming = undefined; d.render(); return;
        case 'line-delete': if (role !== 'expert' && d.store.removeLine && sites?.lines.some((l) => l.id === data.value)) { lineConfirm = data.value; lineRenaming = undefined; notice = ''; d.render(); } return;
        case 'line-delete-cancel': lineConfirm = undefined; d.render(); return;
        case 'line-delete-yes': {
          const id = data.value;
          if (role === 'expert' || !d.store.removeLine || !id || lineConfirm !== id) return;
          lineConfirm = undefined; delete lineChecks[id];
          saved(d.store.removeLine(id), 'Line deleted.');
          return;
        }
        case 'line-export': {
          const ln = sites?.lines.find((l) => l.id === data.value);
          if (!ln || ln.route.length < 2) return;
          d.download(`tapline-line-${pacificDate(d.now())}-${(ln.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'line')}.gpx`, exportGpx([], [ln], [], {}), 'application/gpx+xml');
          say('Saved the line as a GPX file.');
          return;
        }
        case 'record-cancel': endRecording(); d.render(); return;
        case 'line-check': {
          const ln = sites?.lines.find((l) => l.id === data.value);
          if (!ln || ln.route.length < 2) return;
          const token = (checkToken[ln.id] = (checkToken[ln.id] ?? 0) + 1);
          lineChecks[ln.id] = { state: 'loading' };
          d.render();
          const route = towardTank(ln.route, sites?.tanks.find((t) => t.id === ln.tankId) ?? sites?.tanks[0]);
          const samples = sampleRoute(route, Math.max(10, pathLength(route) / 50));
          void (d.terrain?.heights(samples) ?? Promise.resolve(null)).then((h) => {
            if (token !== checkToken[ln.id]) return;
            if (!h) { lineChecks[ln.id] = { state: 'error', why: 'Could not get the ground heights. Try again with signal.' }; d.render(); return; }
            const profile = samples.map((p, i) => ({ d: p.d, ele: h[i]! }));
            lineChecks[ln.id] = { state: 'done', profile, stats: analyzeProfile(profile) };
            d.render();
          });
          return;
        }
        case 'map-select': {
          selected = data.value && sites?.trees.some((t) => t.id === data.value) ? data.value : undefined;
          d.render();
          return;
        }
        case 'map-unfollow': if (follow) { follow = false; d.render(); } return;
        case 'map-next': {
          const id = nextToTap();
          if (!id) { say('Every tree on the list is tapped.'); return; }
          selected = id;
          d.render();
          return;
        }
        case 'add-point-open': openAdd(); return;
        case 'add-point-quick': if (role === 'expert') return; openAdd(); return '#/map'; // from Today: the map opens with the form already up
        case 'add-point-cancel': closeAdd(); d.render(); return;
        case 'map-full': mapFull = !mapFull; d.render(); return;
        case 'offline-save': void saveOffline(); return;
        case 'offline-cancel': offlineStop?.abort(); return;
        case 'offline-remove': {
          void (d.removeOffline?.() ?? Promise.resolve()).then(() => {
            try { d.storage.setItem(OFFLINE_KEY, ''); } catch { /* nothing more to forget */ }
            offline = { phase: 'idle', done: 0, total: 0, failed: 0 };
            d.render();
          });
          return;
        }
        case 'here-toggle': toggleHere(); return;
        case 'compass-start': startCompass(); return;
        case 'compass-stop': stopCompass(); return;
        case 'compass-north': {
          trueNorth = data.value !== 'mag';
          try { d.storage.setItem(NORTH_KEY, trueNorth ? 'true' : 'mag'); } catch { /* lasts until the page closes */ }
          d.render();
          return;
        }
        case 'tree-peek': if (data.value && sites?.trees.some((t) => t.id === data.value)) { peek = data.value; d.render(); } return;
        case 'tree-sort': {
          const k = data.value;
          if (k !== 'name' && k !== 'ele' && k !== 'plan' && k !== 'status') return;
          if (k === deskSort) deskDir = deskDir === 'asc' ? 'desc' : 'asc'; else { deskSort = k; deskDir = 'asc'; }
          d.render(); return;
        }
        case 'select-start': if (role !== 'expert') { selecting = true; picked = []; notice = ''; d.render(); } return;
        case 'select-done': selecting = false; picked = []; d.render(); return;
        case 'pick-clear': picked = []; d.render(); return;
        case 'pick-tree': {
          if (!selecting || !data.value || !sites?.trees.some((t) => t.id === data.value)) return;
          picked = picked.includes(data.value) ? picked.filter((x) => x !== data.value) : [...picked, data.value];
          d.render();
          return;
        }
        case 'pick-shown': {
          if (!selecting) return;
          const known = new Set(sites?.trees.map((t) => t.id));
          const ids = (data.value ?? '').split(',').filter((id) => known.has(id));
          picked = [...new Set([...picked, ...ids])];
          d.render();
          return;
        }
        case 'batch-tap': case 'batch-pause': case 'batch-resume': {
          if (!selecting) return;
          const a = name.slice(6);
          if (isBatchAction(a)) logBatch(a, batchStatus());
          return;
        }
        case 'download-guide': {
          if (guideBusy) return; // a second tap while the first PDF is still being made would build it twice
          guideBusy = true;
          say('Making the PDF. This can take up to 20 seconds.');
          void (async () => {
            try {
            const blocks = guideBlocks();
            const images: Record<string, PdfImage> = {};
            // The pictures are fetched when there is signal; with none, the PDF is the text alone.
            const names = blocks.filter((b) => b.kind === 'img').map((b) => b.text.split('|')[0] ?? '');
            const deadline = d.now() + 20_000; // all the pictures together get twenty seconds; after that, the text alone
            for (const n of names) for (const [dev, w, h] of [['phone', 780, 1520], ['desk', 1280, 800]] as const) {
              if (d.now() > deadline) break;
              try {
                const r = await d.fetchImage(`/guide/${n}-${dev}.jpg`);
                if (r) images[`${n}-${dev}`] = { data: r, w, h };
              } catch { /* leave this picture out */ }
            }
            const top = UPDATES[0];
            const pdf = buildPdf(blocks, { title: 'Tapline User Guide', credit: 'Designed & Developed by Robert Hattan', version: APP_VERSION(), date: top?.date ?? '', brand: 'Tapline' }, images);
            d.download(`Tapline User Guide v${APP_VERSION()}.pdf`, pdfBytes(pdf), 'application/pdf');
            say('Saved the guide PDF.');
            } catch { say('The PDF did not save. Try again.'); } finally { guideBusy = false; }
          })();
          return;
        }
        case 'tidy-remove': if (role === 'owner') { tidyConfirm = data.id; d.render(); } return;
        case 'tidy-cancel': tidyConfirm = undefined; d.render(); return;
        case 'tidy-remove-yes': {
          const id = data.id;
          if (role !== 'owner' || !id || tidyConfirm !== id) return;
          tidyConfirm = undefined;
          // Recompute the pair now, so a stale click can never remove a tree that is no longer a repeat.
          const pair = findTidy(sites?.trees ?? [], events.treeEvents).pairs.find((p) => p.drop.id === id);
          if (!pair) { d.render(); return; }
          void ownerWork(async () => { await d.admin.removeTree(pair.drop.id, pair.keep.id); return 'Repeat removed.'; });
          return;
        }
        case 'soon-add': if (role === 'owner') { soonEditing = 'new'; soonConfirm = undefined; d.render(); } return;
        case 'soon-edit': if (role === 'owner') { soonEditing = data.id; soonConfirm = undefined; d.render(); } return;
        case 'soon-cancel': soonEditing = undefined; soonConfirm = undefined; d.render(); return;
        case 'soon-delete': if (role === 'owner') { soonConfirm = data.id; soonEditing = undefined; d.render(); } return;
        case 'soon-delete-yes': {
          const id = data.id;
          if (role !== 'owner' || !id || soonConfirm !== id) return;
          soonConfirm = undefined;
          void ownerWork(async () => { await d.admin.removeSoon(id, soonList(soon)); return 'Deleted.'; });
          return;
        }
        case 'edit-person': if (role === 'owner') { editingPerson = data.email; d.render(); } return;
        case 'cancel-edit-person': editingPerson = undefined; d.render(); return;
        case 'remove-invite': {
          const email = data.email;
          if (role !== 'owner' || !email) return;
          editingPerson = undefined;
          void ownerWork(async () => { await d.admin.removeInvite(email); await reloadPeople(); return 'Invite removed.'; });
          return;
        }
        case 'disable-user': setDisabled(data.uid, true); return;
        case 'enable-user': setDisabled(data.uid, false); return;
        case 'export-gaia': void exportGaia(); return;
        case 'export-season': if (role !== 'expert') { d.download(`Tapline season log ${pacificDate(d.now())}.csv`, seasonCsv(events.tankEvents, pacificDate), 'text/csv'); notice = 'Saved the season log.'; d.render(); } return;
        case 'download-report': {
          if (role !== 'owner' || !sites) return;
          d.download(`tapline-season-${season}.html`, renderSeasonReport(sites, events, season, weather), 'text/html');
          return;
        }
      }

      const action = resolveAction(name, { treeId: route.screen === 'tree' ? route.treeId : undefined });
      if (action.kind === 'go') return action.hash;
      if (action.kind === 'export') { void exportAll(); return; }
      if (action.kind === 'feedback') {
        const today = todayForecast();
        if (!action.spotOn || !today) open({ target: 'flow' });
        else if (firstTap('flow')) logFlow(true, flowScore(today).score);
        return;
      }
      if (action.kind !== 'log') return;

      if (action.target === 'tree') {
        const a = action.action;
        if (a === 'remove' || a === 'note' || a === 'problem' || a === 'measure') {
          open({ target: 'tree', action: a, treeId: action.treeId });
        } else if (firstTap(`tree:${action.treeId}:${a}`)) logTree(action.treeId, a);
        return;
      }
      const tank = sites?.tanks[0];
      if (!tank) return;
      const a = action.action;
      if (a === 'collect' || a === 'boil' || a === 'bottle' || a === 'problem') open({ target: 'tank', action: a, tankId: tank.id });
      else if (firstTap(`tank:${a}`)) logTank(tank.id, a);
      return;
    },

    /** A picture was chosen in an open form. It is shrunk and saved only when the form is saved. */
    pickPhoto(blob: Blob, name: string): void {
      if (!entry || entry.target !== 'tree') return;
      if (!blob.type.startsWith('image/')) return fail('That file is not a picture. Pick a photo.');
      if (blob.size > MAX_PICK_BYTES) return fail('That photo file is too big. Pick a smaller one.');
      photo = { name: name.slice(0, 60) || 'photo', blob };
      entryError = '';
      d.render();
    },

    submit(formName: string, typed: Record<string, string>, hash: string): void {
      const fields = typed; // volumes stay as typed, in the unit in use: the checks in logform convert them to gallons
      if (formName === 'research-report') { void exportReport(fields); return; }
      if (formName === 'research-files') { void exportResearch(fields); return; }
      if (formName === 'line-rename') {
        const ln = sites?.lines.find((l) => l.id === fields.id);
        if (role === 'expert' || !d.store.renameLine || !ln || lineRenaming !== ln.id) return;
        const nm = (fields.name ?? '').trim().slice(0, 60);
        if (!nm) return say('Type a name for the line.');
        lineRenaming = undefined;
        saved(d.store.renameLine(ln.id, nm), 'Name saved.');
        return;
      }
      if (formName === 'record-line') {
        if (role === 'expert' || !d.store.addLine) return;
        if (recPts.length < 2 || pathLength(recPts) < 5) { recError = 'Walk a little further first. A line needs at least two points a few steps apart.'; d.render(); return; }
        const id = `line-${crypto.randomUUID()}`;
        const nm = (fields.name ?? '').trim().slice(0, 60) || `Line ${(sites?.lines.length ?? 0) + 1}`;
        void d.store.addLine({ id, name: nm, tankId: sites?.tanks[0]?.id ?? '', route: recPts });
        endRecording(); notice = `Saved ${nm}.`;
        d.render(); return;
      }
      if (formName === 'add-point') {
        if (role === 'expert') return;
        // The form asks in the unit in use; the point keeps feet as it always has.
        const typedEle = (fields.eleFt ?? '').trim();
        const eleFt = isMetric() && /^\d{1,5}(\.\d+)?$/.test(typedEle) ? String(Math.round(Number(typedEle) * FT * 10) / 10) : fields.eleFt;
        const made = buildPoint({ name: fields.name, species: fields.species, tapPlan: fields.tapPlan, notes: fields.notes, dbh: fields.dbh, eleFt }, here ? averageFixes(addSamples.filter((x) => d.now() - x.at <= SAMPLE_MAX_AGE_MS).map((x) => x.h)) : undefined, crypto.randomUUID(), sites?.trees ?? []);
        if ('error' in made) { addError = isMetric() ? made.error.replace('elevation in feet, like 2600', 'elevation in metres, like 800') : made.error; d.render(); return; }
        const off = (fields.eleFt ?? '').trim() === '' ? heightCheck(made.tree, sites?.trees ?? []) : undefined;
        if (off && !addWarned) { addWarned = true; addError = off; d.render(); return; }
        void d.store.addTree(made.tree);
        closeAdd(); selected = made.tree.id;
        notice = `Added ${made.tree.name} where you are standing.`;
        d.render();
        return;
      }
      if (formName === 'trunk') {
        const id = decodeURIComponent(hash.split('/')[2] ?? '');
        if (role === 'expert' || !sites?.trees.some((t) => t.id === id)) return;
        const raw = (fields.dbh ?? '').trim();
        if (raw === '') { void d.store.setTrunk(id, null); notice = 'Trunk width cleared.'; d.render(); return; }
        const n = Number(raw);
        if (!/^\d{1,3}(\.\d)?$/.test(raw) || n < 1 || n > 120) { alert = 'Enter the trunk width in inches, like 14 or 14.5.'; d.render(); return; }
        void d.store.setTrunk(id, n); notice = 'Saved the trunk width.'; d.render();
        return;
      }
      if (formName === 'invite') {
        inviteError = undefined;
        void ownerWork(async () => {
          await d.admin.inviteUser(fields.email ?? '', (fields.role ?? '') as Role, fields.name ?? '');
          formKey += 1;
          inviteError = undefined;
          await reloadPeople();
          return 'Invited.';
        }, false, (why) => { inviteError = why; });
        return;
      }
      if (formName === 'properties') {
        if (role !== 'owner') return;
        const entries = patchInfo((sites?.trees ?? []).filter((t) => t.kind === 'tree'), properties)
          .map((p) => ({ anchor: p.anchor, ids: p.ids, name: fields[`p:${p.anchor}`] ?? p.name }));
        void ownerWork(async () => { await d.admin.saveProperties(entries, properties, fields.project ?? ''); return 'Saved.'; });
        return;
      }
      if (formName === 'soon') {
        const id = soonEditing;
        if (role !== 'owner' || !id) return;
        const row = id === 'new' ? undefined : soonList(soon).find((r) => r.id === id);
        void ownerWork(async () => {
          await d.admin.saveSoon({ id: row?.id, at: row?.at, title: fields.title ?? '', about: fields.about ?? '' }, soonList(soon));
          soonEditing = undefined;
          return 'Saved.';
        });
        return;
      }
      if (formName === 'edit-person') {
        const email = editingPerson;
        if (role !== 'owner' || !email) return;
        void ownerWork(async () => {
          await d.admin.updatePerson(email, { name: fields.name ?? '', role: (fields.role ?? '') as Role });
          editingPerson = undefined;
          await reloadPeople();
          return 'Saved.';
        });
        return;
      }
      if (formName !== 'entry' || !entry || entry.target === 'flow') return;
      const note = (fields.note ?? '').trim().slice(0, MAX_NOTE);
      if (entry.target === 'tree') {
        const { treeId, action } = entry;
        const picked = photo;
        if (action === 'note' && !note && !picked) return fail('Type a few words or add a photo first.');
        const reading = validateBrix(fields.brix);
        if (!reading.ok) return fail(reading.message);
        const more = action === 'measure' ? validateTapDetail(fields) : { ok: true as const, detail: {} };
        if (!more.ok) return fail(more.message);
        if (action === 'measure' && !note && reading.brix === undefined && !Object.keys(more.detail).length) return fail('Enter a reading or type a few words first.');
        if (!picked) {
          entry = undefined; // before saving, so a second press finds no form
          logTree(treeId, action, note || undefined, undefined, reading.brix, more.detail);
          return;
        }
        if (sending) return; // the form stays open while the photo is shrunk, so a second press is ignored here
        sending = true;
        d.photos.shrink(picked.blob)
          .then((data) => d.store.savePhoto(data))
          .then((id) => { entry = undefined; photo = undefined; logTree(treeId, action, note || undefined, [id], reading.brix, more.detail); })
          .catch((e) => fail(reason(e)))
          .finally(() => { sending = false; });
        return;
      }
      const { tankId, action } = entry;
      const checked = validateTankLog({ kind: action, gallons: fields.gallons, role });
      if (!checked.ok) return fail(checked.message);
      if (action === 'boil') {
        const made = validateSyrup(fields.syrup, checked.gallons ?? 0);
        if (!made.ok) return fail(made.message);
        entry = undefined;
        logTank(tankId, 'boil', { gallons: checked.gallons, syrup: made.syrup, note: note || undefined });
        return;
      }
      const sweet = validateBrix(fields.brix);
      if (!sweet.ok) return fail(sweet.message);
      const lineId = sites?.lines.find((l) => l.id === fields.lineId && l.tankId === tankId)?.id;
      entry = undefined;
      logTank(tankId, action, { gallons: checked.gallons, brix: action === 'collect' ? sweet.brix : undefined, note: note || undefined, lineId });
    },

    /** Gaia photos: each goes to the nearest tree within 25 m of where it was taken, as a note with the picture. */
    importPhotos(picked: { head: Uint8Array; blob?: Blob; load?: () => Promise<Blob> }[], leftOut: ZipLeftOut = {}): void {
      void ownerWork(async () => {
        const trees = (sites?.trees ?? []).filter((t) => t.kind === 'tree');
        let done = 0, noGps = 0, far = 0, already = 0, failed = 0;
        const touched = new Set<string>();
        for (const [i, f] of picked.entries()) {
          progress = { label: 'Adding photos to trees', done: i, total: picked.length };
          if (i % 5 === 0) d.render();
          const fix = readPhotoFix(f.head);
          if (!fix) { noGps += 1; continue; }
          const near = nearestTree(fix, trees);
          if (!near) { far += 1; continue; }
          // Down to the second: shots of one tree in one minute are different photos. With no time there is no repeat check.
          const note = `Gaia photo${fix.takenAt ? ` ${fix.takenAt.replace('T', ' ')}` : ''}`;
          if (fix.takenAt && events.treeEvents.some((e) => e.treeId === near.id && e.note === note)) { already += 1; continue; }
          try {
            const id = await d.store.savePhoto(await d.photos.shrink(f.load ? await f.load() : f.blob!));
            const e = buildTreeEvent({ ...stamp(), treeId: near.id, action: 'note', note, photoIds: [id] });
            if (!e) throw new Error("Your role can't do that.");
            const { at, by, role: as, ...input } = e;
            await d.store.logTreeEvent(input);
            touched.add(near.id);
            done += 1;
          } catch { failed += 1; } // one bad file does not end the batch
        }
        return photoImportSummary({ attached: done, trees: touched.size, noGps, farFromTree: far, duplicate: already, failed, ...leftOut });
      }, true);
    },

    importGpx(text: string, _hash: string): void {
      void ownerWork(async () => {
        const r = await d.admin.importGaia({ points: text });
        forecastTried = undefined; // new trees may be the first place to forecast for
        return `Imported: ${r.created} new, ${r.updated} updated.`;
      }, true);
    },
  };
}

export type Controller = ReturnType<typeof createController>;
