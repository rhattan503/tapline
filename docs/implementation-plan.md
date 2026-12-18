# Tapline Implementation Plan (rev 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Tapline, an offline-first web app where the operator and invited university experts log tapping, tank readings and tree problems on the owner's sugarbush, and the owner (and optionally the co-owner) see a dashboard and a private Ship season report, with a file round trip to Gaia GPS.

**Architecture:** A static single-page app (Vite + TypeScript, no UI framework) on Firebase Hosting, with Firebase Auth (email link) and Firestore using its persistent local cache so every log works with no signal and syncs later. Tree work and tank readings are append-only event logs; status and totals are derived, so offline edits from several phones never overwrite each other. Sap flows through tubing to a collection tank, so volume is recorded per tank (and per line when metered), never per tree. The map is plain SVG drawn from stored coordinates. A Sap Outlook screen turns the National Weather Service forecast into a 0-10 flow score shown as a glass gauge; the app saves its own daily forecasts and observed temperatures so the rule can be checked against logged gallons.

**Tech Stack:** Vite, TypeScript, Firebase JS SDK (Auth, Firestore, Hosting), Vitest, Firebase emulators + `@firebase/rules-unit-testing`, `fast-xml-parser`, `exifr` (photo EXIF), Playwright (offline field test), vite-plugin-pwa. No Cloud Functions and no Cloud Storage (both need a paid plan).

**Spec:** `docs/design.md` (approved 2026-12-15, including the tap-line, Gaia and tap-plan changes approved the same day, plus the Sap Outlook addition, 'trust your recommendations', 2026-12-15).

## Global Constraints
- App name Tapline at `tapline.brassandember.com`.
- Logging works fully offline and syncs later.
- Roles: `owner` (the owner, optionally the co-owner), `operator` (the operator), `expert` (university, invite-only). Only owners see the dashboard, season totals and reports.
- Operators and experts never edit or delete anyone's events. Experts may only add `note`, `problem` and `measure` tree events, never tank readings.
- Data is kept across seasons; no deletion at season end; export stays available.
- Free infrastructure only (Firebase Spark plan).
- Sap volume is recorded per tank (optionally per line), in US gallons, up to 2 decimals, 0 < value <= 2000 per reading (my call; rules and form both enforce it).
- Tap plan per waypoint: `yes | maybe | no`. Import defaults: bigleaf `yes`, other maples `maybe`, other species `no`. Dashboard totals count only `yes`.
- Gaia is a file round trip (GPX in, GPX out); no live sync. Gaia creates a new folder on every import.
- WCAG 2.2 AA target: status never by color alone, touch targets at least 56px in the field tool, visible focus.
- Look follows Ship: Inter; page `#f6efe4`, card `#fcf8f1`, line `#e6dccd`, ink `#2a211e`, muted `#5c524d`, soft `#8a7d74`, red `#a8341f`, brown `#7a5b44`, dark `#2b2321`, peach `#f1bc8e`, orange `#e27a43`, gold `#c9a22b`; uppercase mono eyebrow labels; cards with 14-16px radius and a 5-7px top border on stat cards; a dark band for key actions.
- Weather comes from the National Weather Service API (`api.weather.gov`): free, open data, US-only, do NOT set a custom User-Agent from the browser: browsers forbid it and the API's CORS preflight rejects it, so the request goes with the browser's own. If the API ever refuses browser requests, stop and report (a proxy would need a paid Firebase plan). Open-Meteo is not used (free tier is non-commercial). The last forecast is cached and shown with its age when offline; the screen is never blank.
- Sap Outlook score is a starting rule, not researched science: a good run needs a night low below 32°F and a clearly above-freezing day. Days with no freeze are labeled "No freeze" (trickle possible), never zero. The rule is checked against logged gallons and observed flow ratings and may be changed by the owner after a season.
- Observed flow is an integer 0 to 10, logged as a tank event of kind `flow` by an owner or operator; experts cannot log tank events.
- Every screen has a phone layout (390px wide, one column, thumb-reach actions at the bottom) and a desktop layout (1280px, multi-column, map beside the list or sheet). Field tool and Outlook are phone-first and use the extra desktop width for map plus panel; owner dashboard and admin are desktop-first and stack into one column on a phone. No horizontal scrolling at either width, and text stays readable at 200% zoom.
- Simple and friendly, from field research (gloves need 48px minimum and about 56px in heavy gloves; no swipe gestures, small toggles, dropdowns or inline text editing; 16px text or larger; sunlight needs high contrast): the operator's home screen has at most three big actions (Log tank, Check a tree, Outlook); every action takes at most three taps; use tap and long-press only; plain words only, no jargon like "sync", "offline" or "event"; every screen has one obvious primary button; a first-run hint explains the home screen once and can be skipped.
- Connection status uses plain words and never looks like an error: "Saved on this phone, will send when you have signal" / "Sending 3 saved entries" / "All sent". The text is always shown, never only color. Failures say what to do next.
- SOC 2 aligned, not certified: SOC 2 is an audit of an organization's controls by an independent CPA firm, so no app can be "SOC 2 compliant" by itself. Tapline is built to meet the Security criteria (access, change management, monitoring, vulnerability handling, incident response) and to keep evidence for each control in `docs/security-controls.md`. No SOC 2 badge or claim appears anywhere until an audit report exists. Owner accounts use Google sign-in with 2-Step Verification (my call); data collected is minimal (email, display name, tree notes, photos).
- Season id format `"2026-27"`.
- Every push goes through Keel (Claude review, OpenAI review, GitHub check); no manual merge. A badge is shown only once earned.

## Review Focus
1. Same event logged twice after a retry or double tap while offline: stays one event (idempotent by event id).
2. Phone clock wrong while offline: events order by device time, then server arrival time; none dropped.
3. GPS missing or inaccurate: nearest-tree suggestion hides; person picks on the map.
4. Bad tank volume (negative, zero, text, over 2000): rejected with a clear message in the form and in the rules.
5. Gaia import run twice or from a new export: trees update by stable id, no duplicates; tap plans the owner already changed are kept.
6. Forecast fetch fails or phone is offline: last saved forecast shows with its age and a plain note; a forecast older than 36 hours is marked stale.

## Fixtures (made-up points shaped like a real Gaia export)
`tests/fixtures/points.gpx` (46 waypoints, one outline track) and `tests/fixtures/outline.gpx`. Expected classification of `points.gpx`: 26 bigleaf `yes`, 7 `maybe` (2 Norway maple, 3 vine maple including the grove, `#2`, "Baby Bigleafs 7 stems 3”"), 7 `no` (3 cherries, 2 alder buckthorn, red alder, snowberries), 5 tasks (3 blackberry, 2 holly), 1 collection point ("Proposed collection point", 900 m). The closed 5-point track is an area outline, not a line. 33 photos in `photos.zip`; 31 match a waypoint within 5 minutes.

---

## File Structure
- `src/domain/types.ts`, `src/domain/status.ts`: types, derived status and totals.
- `src/domain/gaia.ts`: GPX parse, classify, export. `src/domain/geo.ts`: projection, nearest, line assignment, gravity hint.
- `src/data/firebase.ts`, `src/data/store.ts`, `src/data/photos.ts`.
- `src/auth/session.ts`.
- `src/ui/field/*`, `src/ui/owner/*`, `src/ui/theme.css`.
- `src/report/season.ts`.
- `firestore.rules`, `tests/rules/*`, `tests/unit/*`, `tests/e2e/offline.spec.ts`.

---

### Task 1: Scaffold, Keel, hosting, theme tokens

**Files:** Create `package.json`, `vite.config.ts`, `tsconfig.json`, `firebase.json`, `src/ui/theme.css`, `src/main.ts`; run `keel-new-project`.

**Produces:** building empty app; Keel gates; theme CSS variables `--page --card --line --ink --muted --soft --red --brown --dark --peach --orange --gold`.

- [ ] **Step 1:** Create repo `tapline` under the owner's GitHub account and a Firebase Spark project; scaffold Vite + TS, Vitest, emulator config; copy the fixtures into `tests/fixtures/`.
- [ ] **Step 2:** Install Keel via `anthropic-skills:keel-new-project`; confirm 3-stage review and auto-merge.
- [ ] **Step 3:** Write `theme.css` from Global Constraints.
- [ ] **Step 4:** Run `npm run build && npm test`. Expected: build succeeds.
- [ ] **Step 5:** Commit `"scaffold tapline with keel, fixtures and theme tokens"`.

### Task 2: Domain types and derived status

**Files:** Create `src/domain/types.ts`, `src/domain/status.ts`; Test `tests/unit/status.test.ts`.

**Produces:**
```ts
type Role = 'owner' | 'operator' | 'expert';
type TapPlan = 'yes' | 'maybe' | 'no';
type SiteKind = 'tree' | 'reference' | 'task';
type TreeStatus = 'untapped' | 'tapped' | 'paused' | 'removed';
interface Tree { id: string; kind: SiteKind; name: string; species: string; lat: number; lon: number; eleM?: number; tapPlan: TapPlan; lineId?: string; notes: string; belowTank?: boolean }
interface Line { id: string; name: string; tankId: string; route: {lat:number;lon:number}[] }
interface Tank { id: string; name: string; lat: number; lon: number; eleM?: number }
type TreeEventKind = 'tap' | 'check' | 'pause' | 'resume' | 'remove' | 'note' | 'problem' | 'measure';
interface TreeEvent { id: string; treeId: string; season: string; kind: TreeEventKind; at: number; serverAt?: number; by: string; role: Role; note?: string; photoIds?: string[] }
type TankEventKind = 'collect' | 'check' | 'problem' | 'flow';
interface TankEvent { id: string; tankId: string; lineId?: string; season: string; kind: TankEventKind; at: number; serverAt?: number; by: string; role: Role; gallons?: number; flow?: number; forecastMatch?: 'spot' | 'off'; note?: string; photoIds?: string[] }   // flow: integer 0-10 observed at the tank (kind 'flow')
function deriveTreeStatus(events: TreeEvent[], season: string): TreeStatus
function seasonTotals(trees: Tree[], treeEvents: TreeEvent[], tankEvents: TankEvent[], season: string): { plannedTapped: number; plannedTotal: number; gallonsTotal: number; gallonsByTank: Record<string, number>; gallonsByLine: Record<string, number>; openProblems: (TreeEvent | TankEvent)[]; lastVisitAt?: number }
```

- [ ] **Step 1:** Failing tests: no events gives `untapped`; `tap` gives `tapped`; `pause` then `resume` returns to `tapped`; `remove` wins; other seasons ignored; duplicate ids count once; equal `at` orders by `serverAt`; `plannedTotal` counts only `kind==='tree' && tapPlan==='yes'`; `gallonsByTank` sums only `collect`; `gallonsByLine` sums only collects that carry a `lineId`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/status.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement by sorting on `(at, serverAt ?? 0)` and folding.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Commit `"add domain types and derived status"`.

### Task 3: Gaia import and export

**Files:** Create `src/domain/gaia.ts`; Test `tests/unit/gaia.test.ts` (uses the real fixtures).

**Consumes:** types. **Produces:**
```ts
function parseGpx(xml: string): { waypoints: {name:string;desc:string;sym:string;lat:number;lon:number;eleM?:number;time?:string}[]; tracks: {name:string;points:{lat:number;lon:number}[]}[] }
function isClosedLoop(points: {lat:number;lon:number}[]): boolean   // first equals last, at least 4 points
function classifyWaypoint(w: {name:string;desc:string;sym:string}): { kind: SiteKind | 'collection'; species: string; tapPlan: TapPlan }
function stableId(w: {name:string;lat:number;lon:number}): string
function exportGpx(trees: Tree[], lines: Line[], tanks: Tank[], statusById: Record<string, TreeStatus>): string
```

- [ ] **Step 1:** Tests on `points.gpx`: 46 waypoints; classification counts exactly 26 `yes`, 7 `maybe`, 7 `no`, 5 tasks, 1 collection (see Real fixtures); "Baby Bigleafs 7 stems 3”" is `maybe`; the outline track is a closed loop and is not returned as a line; `stableId` is identical on repeat and differs between two "Remove blackberries" waypoints; `exportGpx` output re-parses with the same waypoint count, tree names carry status (e.g. `"Bigleaf 24” [tapped]"`), and lines come out as tracks.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement with `fast-xml-parser`; classify by name/desc patterns (bigleaf/BL and not baby = yes; Norway, vine maple, bare `#N` = maybe; cherry, alder, buckthorn, snowberr = no; remov(e|al) with blackberr or holly = task; "collection point" = collection); `stableId` = slug of name + coordinates rounded to 5 decimals.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Commit `"add gaia gpx import, classification and export"`.

### Task 4: Geo helpers

**Files:** Create `src/domain/geo.ts`; Test `tests/unit/geo.test.ts`.

**Produces:**
```ts
function project(points: {lat:number;lon:number}[], size:{w:number;h:number}): {x:number;y:number}[]
function nearestTree(pos: {lat:number;lon:number;accuracyM:number}, trees: Tree[]): Tree | null
function assignToLines(trees: Tree[], lines: Line[], maxM: number): Record<string, string>   // treeId -> lineId
function belowTank(tree: Tree, tank: Tank, marginM: number): boolean
```

- [ ] **Step 1:** Tests: north up and fits within `size`; `nearestTree` null when `accuracyM > 50` or nothing within 100 m; `assignToLines` picks the closest line within `maxM` and leaves others unassigned; `belowTank` is true for "#5 Bigleaf" (871 m) against the 900 m tank with a 5 m margin and false for a tree at 910 m.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Equirectangular projection around the centroid; haversine; point-to-segment distance for lines.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Commit `"add geo helpers"`.

### Task 5: Firestore rules and role gate

**Files:** Create `firestore.rules`; Test `tests/rules/rules.test.ts`.

**Collections:** `users/{uid}`, `invites/{emailLower}`, `trees`, `lines`, `tanks`, `treeEvents`, `tankEvents`, `photos`, `reports`, `weather`, `auditLog`.

- [ ] **Step 1:** Failing rules tests: signed-out denied; owner reads/writes `trees`, `lines`, `tanks`, `invites`, `reports`, and may update `tapPlan`; operator updates only `tapPlan` on `trees` (no other field) and creates `treeEvents` and `tankEvents` with `by == auth.uid` and own `role`; expert creates only `note`, `problem`, `measure` tree events and no tank events; nobody updates or deletes events; operator and expert cannot read `reports` or other users; `collect` events need `gallons` a number with 0 < gallons <= 2000; `weather/{date}` is readable by any signed-in role and writable only by owner and operator; `flow` tank events need an integer `flow` 0 to 10; every owner admin action (import, export, invite, role change, tap-plan change, report publish) writes an append-only `auditLog` entry that only owners can read and nobody can edit or delete; a new user creates `users/{uid}` only when `invites/{email}` exists with that role.
- [ ] **Step 2:** Run `firebase emulators:exec "vitest run tests/rules"`. Expected: FAIL.
- [ ] **Step 3:** Implement with helper `roleOf(uid)`.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Commit `"add firestore rules for roles, tap plans and events"`. The first owner is created once by hand in the Firebase console (README).

### Task 6: Sign-in and session

**Files:** Create `src/auth/session.ts`; Test `tests/unit/session.test.ts`.

**Produces:** `sendSignInLink(email: string): Promise<void>`, `completeSignIn(url: string): Promise<{uid:string;role:Role}>`, `onSession(cb: (s:{uid:string;role:Role}|null)=>void): () => void`.

- [ ] **Step 1:** Tests (emulator): invited email gets its role; uninvited email is refused with a plain-language message; a signed-in user stays signed in offline.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement with Firebase email-link auth and `indexedDBLocalPersistence`; create `users/{uid}` from the invite on first sign-in.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Commit `"add email link sign-in and role session"`.

### Task 7: Offline data layer

**Files:** Create `src/data/firebase.ts`, `src/data/store.ts`; Test `tests/unit/store.test.ts`.

**Produces:**
```ts
function logTreeEvent(e: Omit<TreeEvent,'id'|'at'|'serverAt'|'by'|'role'> & {id?: string}): Promise<TreeEvent>
function logTankEvent(e: Omit<TankEvent,'id'|'at'|'serverAt'|'by'|'role'> & {id?: string}): Promise<TankEvent>
function watchSites(cb: (s: {trees: Tree[]; lines: Line[]; tanks: Tank[]}) => void): () => void
function watchEvents(season: string, cb: (e: {treeEvents: TreeEvent[]; tankEvents: TankEvent[]}) => void): () => void
function setTapPlan(treeId: string, plan: TapPlan): Promise<void>
function pendingWriteCount(cb: (n: number) => void): () => void
```

- [ ] **Step 1:** Tests (emulator, network disabled): both log functions resolve locally offline; after reconnect each event exists once on the server; the same `id` twice yields one event; `pendingWriteCount` goes 1 then 0; `setTapPlan` offline syncs later.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Firestore with `persistentLocalCache({tabManager: persistentMultipleTabManager()})`; `setDoc` on the id; `serverTimestamp()` for `serverAt`; `crypto.randomUUID()` for ids.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Commit `"add offline-first store with idempotent event logs"`.

### Task 8: Photos and photo linking

**Files:** Create `src/data/photos.ts`; Test `tests/unit/photos.test.ts`.

**Produces:** `savePhoto(file: Blob): Promise<string>` (JPEG, long edge 1280, quality 0.7, rejected if over 700 KB), `loadPhoto(id: string): Promise<string>`, `linkPhotos(photos: {id:string;takenAt:Date;lat?:number;lon?:number}[], waypoints: {id:string;time?:string;lat:number;lon:number}[]): Record<string, string>` (photoId -> waypointId).

- [ ] **Step 1:** Tests: a 4000px photo shrinks to long edge 1280 and under 700 KB; non-images rejected; works offline; on `points.gpx` plus `photos.zip` metadata `linkPhotos` matches at least 31 of 33 photos (within 5 minutes, device time zone America/Los_Angeles) and prefers the waypoint within 15 m when GPS is present.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Canvas resize; read EXIF with `exifr`; store data URLs in `photos/{id}` (no Cloud Storage).
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Commit `"add photo shrink, store and waypoint linking"`.

### Task 9: Field tool (operator and expert)

**Files:** Create `src/ui/field/FieldApp.ts`, `MapView.ts`, `TreeSheet.ts`, `TankScreen.ts`, `LogForm.ts`; Test `tests/unit/logform.test.ts`.

**Produces:** `validateTankLog(input: {kind: TankEventKind; gallons?: string; role: Role}): {ok:true; gallons?:number} | {ok:false; message:string}`.

Design: the map shows tree dots, the tap lines as brown polylines, and the tank as a labeled square; dot shapes encode status (circle untapped, filled square tapped, pause bars, X removed); trees with tap plan `maybe` are dashed, `no` are small grey; a persistent strip says "Saved on this phone, 3 waiting to send" or "All sent". Tapping a tree opens a sheet with Tap, Check, Problem, Photo and a tap-plan chip (yes, maybe, no) for the operator; tapping the tank opens the tank screen with a gallons stepper, line picker, Collect and Problem. Experts see Note, Problem and Measure only. A "may need pump" badge shows on trees below the tank. A dark field theme (Ship dark `#2b2321` page, cream ink, orange accents) follows the phone setting with a manual switch; owner screens stay cream.

- [ ] **Step 1:** Tests for `validateTankLog`: `collect` with `"2.5"` ok at 2.5; `"0"`, `"-1"`, `"abc"`, `"2001"` rejected with a message; expert `collect` rejected; `check` needs no gallons.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement `validateTankLog`, then screens; 56px targets, visible focus, `aria-live` status strip, a three-button home screen, a skippable first-run hint, undo for 10 seconds after any log, dark theme tokens that pass 4.5:1 text contrast.
- [ ] **Step 4:** Run unit tests and a keyboard pass. Expected: PASS.
- [ ] **Step 5:** Commit `"add field tool with tree sheet and tank screen"`.

### Task 10: Sap Outlook (weather, flow score, glass gauge)

**Files:** Create `src/domain/outlook.ts`, `src/data/weather.ts`, `src/ui/field/Outlook.ts`, `src/ui/field/Glass.ts`; Test `tests/unit/outlook.test.ts`.

**Consumes:** `logTankEvent` (Task 7), types (Task 2). **Produces:**
```ts
interface DayForecast { date: string; lowF: number; highF: number; precipPct?: number }
type OutlookLabel = 'Good run' | 'Weak' | 'No freeze'
function flowScore(d: DayForecast): { score: number; label: OutlookLabel }   // integer 0-10
function parseNwsDaily(periods: unknown[]): DayForecast[]                    // pairs day and night periods into days
function fetchForecast(lat: number, lon: number): Promise<{ days: DayForecast[]; fetchedAt: number; stale: boolean }>
function saveDay(day: DayForecast & { observedLowF?: number; observedHighF?: number }): Promise<void>   // weather/{date}
```

Design: the Outlook tab is the first screen for owner and operator and a read-only tab for experts. A large glass fills to the day's score ("Low flow, 3 of 10"), under it Spot on / Not so much buttons that write a `flow` event with `forecastMatch`, and a quick 0-10 "Flow I saw" stepper at the tank screen. Below, a 7-day list: day, low and high, label, "N of 10" and a small glass icon. Meaning is always written, never color or fill alone. A "last updated" age shows beside the gauge.

- [ ] **Step 1:** Failing tests for `flowScore`, with `f = min(32 - lowF, 8) / 8` and `t = min(highF - 32, 12) / 12`, `score = round(10 * sqrt(f * t))`, minus 1 when `precipPct >= 70` (never below 0): low 28 / high 44 gives 7 and `Good run`; low 31 / high 40 gives 3 and `Weak`; low 24 / high 34 gives 4; low 38 / high 48 (SapCast's Tuesday) gives 0 or 1 and `No freeze`; low 20 / high 28 (never thaws) gives 0 and `Weak`; score is always an integer from 0 to 10. Tests for `parseNwsDaily`: a payload with 14 alternating day and night periods yields 7 days with the night low paired to the following morning; a payload that starts on a night period still yields correct days. Tests for `fetchForecast` (fetch mocked): sends no custom User-Agent header; on failure returns the last saved forecast with `stale: true` after 36 hours; on first run with no cache returns a plain error, not a blank screen.
- [ ] **Step 2:** Run `npx vitest run tests/unit/outlook.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. `fetchForecast` calls `https://api.weather.gov/points/{lat},{lon}`, follows `properties.forecast`, caches the result in the Firestore local cache and saves each day through `saveDay` so history builds. Position is the tank, or the map center when no tank exists yet. `Glass.ts` draws an SVG glass filled to `score / 10`.
- [ ] **Step 4:** Rerun. Expected: PASS. Then check once in a real browser that the NWS request succeeds with CORS with no custom headers (only `Accept`). If the browser blocks the request, stop and report; do not switch to a non-commercial weather source.
- [ ] **Step 5:** Commit `"add sap outlook with nws forecast and glass gauge"`.

### Task 11: Owner dashboard

**Files:** Create `src/ui/owner/Dashboard.ts`, `TreeTable.ts`; Test `tests/unit/dashboard.test.ts`.

**Produces:** `dashboardModel(sites: {trees: Tree[]; lines: Line[]; tanks: Tank[]}, events: {treeEvents: TreeEvent[]; tankEvents: TankEvent[]}, season: string): { statCards: {label:string;value:string;sub:string}[]; bars: {label:string;gallons:number}[]; rows: {tree: Tree; status: TreeStatus; lastAt?: number}[]; flags: (TreeEvent|TankEvent)[]; calibration: { date: string; gallons: number; lowF?: number; highF?: number; score?: number; flow?: number; match?: 'spot' | 'off' }[] }`.

Design (Ship look): eyebrow "TAPLINE · {SEASON}"; stat cards (planned trees tapped, gallons collected, last tank reading, open problems); gallons per tank and per line as bars; tree table with tap-plan filter and a "needs attention" sort; flags list; a calibration chart of gallons per day against that day's low and high with the 32°F line and the forecast score, so the owner can see whether the rule matches his trees; season picker; dark band with "Publish to Ship".

- [ ] **Step 1:** Tests: with 26 planned trees and 12 tapped the first card is `"12 of 26"`; bars sorted descending and labeled by tank or line; flags are unresolved problems only; an empty season shows zeros; `calibration` has one row per day with a reading, joining `weather` and `flow` events by date; `maybe` and `no` trees never count in the first card.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement the model, then render with `theme.css`.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Commit `"add owner dashboard in ship style"`.

### Task 12: Owner admin (Gaia import and export, invites)

**Files:** Create `src/ui/owner/Admin.ts`; Test `tests/unit/import.test.ts`.

**Produces:** `importGaia(files: {points?: string; photos?: File[]}): Promise<{created:number; updated:number; photosLinked:number}>`, `exportGaia(): Promise<string>`, `inviteUser(email: string, role: Role): Promise<void>`.

- [ ] **Step 1:** Tests (emulator, `points.gpx`): first import creates 46 sites, one tank, 26 planned trees; second import reports `created: 0, updated: 46` and keeps a tap plan the owner already changed; `belowTank` is true for "#5 Bigleaf"; lines drawn as Gaia tracks named "Line A" import as lines and `assignToLines` links nearby trees; `inviteUser` writes the invite; a non-owner is denied.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement using `stableId`; the closed-loop outline becomes the area, not a line; "Export to Gaia" downloads the GPX with a reminder that Gaia makes a new folder.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Commit `"add owner admin for gaia round trip and invites"`.

### Task 13: Season report and Ship publishing

**Files:** Create `src/report/season.ts`; Test `tests/unit/report.test.ts`.

**Produces:** `renderSeasonReport(sites, events, season: string): string` (self-contained HTML in the Ship look: stat cards, gallons per tank and per line, tree table, problems, baseline and later photos, and a multi-season comparison when more than one season exists).

- [ ] **Step 1:** Tests: output contains the season id, total gallons and each tank name; multi-season data adds the comparison; no external scripts; tree notes are escaped.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement as a pure function; add an owner-only "Download report" button.
- [ ] **Step 4:** Rerun. Expected: PASS.
- [ ] **Step 5:** Publish a sample to a private Ship page via the Ship connector (`ship_page`). Automatic push from the app is deferred (Ship's app-facing interface is unconfirmed).
- [ ] **Step 6:** Commit `"add season report generator"`.

### Task 14: Offline proof, accessibility, deploy

**Files:** Create `tests/e2e/offline.spec.ts`; configure `vite-plugin-pwa`.

- [ ] **Step 1:** Playwright test: sign in as operator, go offline, log a `tap` on a tree and a `collect` of 12.5 gallons at the tank, reload offline and see both, go online and see the pending count reach 0 and both events on the server.
- [ ] **Step 2:** Run `npx playwright test`. Expected: FAIL first, then PASS after the app shell is cached.
- [ ] **Step 3:** Run the field, Outlook and dashboard screens at 390x844 and 1280x800 in Playwright: no horizontal scroll, actions reachable, map and panel side by side on desktop. axe audit on all of them; fix serious issues.
- [ ] **Step 4:** `firebase deploy`; add `tapline.brassandember.com` in Firebase and the Cloudflare DNS record.
- [ ] **Step 5:** Field test on a real iPhone and Android phone: install from the link, airplane mode, log, reconnect. If iPhone offline fails, stop and revisit the Flutter fallback in the design.
- [ ] **Step 6:** Commit `"add offline e2e test, pwa and deploy config"`.

### Task 15: Security controls and evidence (SOC 2 aligned)

**Files:** Create `docs/security-controls.md`, `docs/incident-response.md`, `tests/e2e/headers.spec.ts`; modify `firebase.json`.

**Produces:** a control register (control, what it protects, where it lives in the repo, evidence); response headers; an owner "Export all data" button (JSON and CSV).

- [ ] **Step 1:** Failing test: the deployed site's responses carry `Content-Security-Policy` (self plus Firebase and `api.weather.gov` only), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` and `Permissions-Policy` allowing only geolocation and camera.
- [ ] **Step 2:** Run. Expected: FAIL. Add the headers in `firebase.json`; rerun. Expected: PASS.
- [ ] **Step 3:** Write `security-controls.md` mapping each control to its evidence: role rules and their tests (access), Keel 3-stage review and branch protection (change management), Keel nightly security job plus dependency audit (vulnerabilities), `auditLog` (monitoring), season-start access review of the user list (access review), disabling a user the day they leave, incident steps and contacts, data kept across seasons with owner export (availability and recovery, since automatic Firestore backups need a paid plan), and a note on what Google's own SOC 2 reports cover (Firestore, Authentication, Hosting) versus what Brass & Ember must do itself.
- [ ] **Step 4:** Add an owner "Export all data" button and a recurring monthly reminder in the dashboard to use it; test that the export contains every site, event, weather day and audit entry.
- [ ] **Step 5:** Commit `"add security headers, control register and data export"`. Whether Brass & Ember pursues a real audit later is a separate decision for the owner.

---

## Self-Review Notes
- Spec coverage: shared map and tank (T3, T4, T9), offline (T7, T13), roles (T5, T6), tap plans (T2, T3, T5, T9, T11), tank and line volumes (T2, T9, T11, T13), Gaia round trip (T3, T12), photo linking (T8, T12), dashboard (T11), Ship report (T13), weather outlook and dark field mode (T9, T10), phone and desktop layouts (T9, T10, T11, T14), Keel and look (T1), SOC 2 aligned controls and evidence (T5, T15).
- Carried calls: the outlook rule is a starting heuristic to be calibrated from logged data; NWS from the browser is verified in Task 10 step 4 (no custom User-Agent, per NWS discussions on browser use); automatic Ship push deferred; gravity hint is advisory (phone elevation is rough); lines must be drawn in Gaia as tracks named like "Line A", since none exist yet.
