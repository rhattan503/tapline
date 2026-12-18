# Maple Sap Tracker: Design (draft for approval)

Working name: Sap Tracker, a Brass & Ember app. Name is a placeholder.
Date: 2026-12-15. Owner: the owner.

## Intent and the why
The operator company (sole employee: the operator, supported by university experts) will tap and collect big leaf maple sap on a sugarbush this winter. The owners want a trustworthy, shared record of what happens to each tree. The operator gets a free field tool, the university experts can add and read data, and the owner gets a live dashboard and a baseline of tree health. It is also another Brass & Ember product.

## Goals
- One shared map and record of the 46 mapped trees, seeded from the Gaia GPS export (waypoints, 33 photos, area, 1.49 mi track).
- Field logging that works fully offline and syncs later (hard requirement).
- Dashboard for the owner: tapped vs. untapped, sap volume per tree and per season, flagged problems, visit log, before/after photos.
- Three roles with different access (below).
- Season report published as a private Ship link (Ship integration, the owner's reading, to be confirmed).

## Non-goals
- Not replacing Gaia GPS for maps, navigation or trip planning.
- Not a general maple-syrup production or sales system.
- No billing or payouts in v1 (terms not part of this design).
- No public pages.

## Anti-goals (failure even if it works)
- The operator finds it slower than a notebook in the field.
- Lost or duplicated logs after a day without signal.
- Data visible to someone it should not be.

## Constraints
- Works offline on phones in patchy woods coverage; big buttons for cold or gloved hands.
- Security first; target WCAG and SOC 2 direction like other Brass & Ember products; badges only once status is earned.
- Stays free-tier friendly (the owner's infrastructure preference); runs through Keel and the 3-stage review.
- The operator company's own tooling and the operator's willingness to adopt this are unknown; the app must stand alone and support CSV/GPX import and export.

## Approaches considered
1. **Offline-first web app installed from a link (chosen).** No app store; fastest to adopt and change. Risk: iPhone offline handling is fussier; offline map would be simple (tree dots and track, not full topo).
2. Native Flutter app. Best offline and GPS, but install friction for the operator and university and slower iteration.
3. Shared sheet or form beside Gaia. Fastest but weak offline and no map-based picker.
The owner chose approach 1; fallback to 2 if offline proves unreliable in a field test.

## Decisions made with the owner
- Brass & Ember product with a dashboard, plus possible Ship integration.
- Offline is a must.
- Roles: owner (the owner, the co-owner), operator (the operator), expert (university: can view and add notes and measurements).

## My calls (not yet approved)
- Hosting and database on Firebase, matching the existing Brass & Ember site; Firestore with offline persistence for local-first logging. To verify early on real iPhone and Android.
- Per-tree record: ID, location, species, size, photos, status (untapped, tapped, collecting, paused, removed), tap dates, notes, flags.
- Event log per tree (tap, check, collect with volume, problem with photo), append-only so offline edits merge safely.
- Separate logins and access rules per role; experts cannot change operator logs, only add their own notes and measurements.
- Simplest field screen: map of trees, nearest-tree suggestion by GPS, big status buttons.
- Offline map: tree dots and track on a plain background first; cached tiles only if cheap.
- Ship integration: publish a season or status report to a private Ship page (confirmed by the owner).
- Data model keeps every season separate but queryable together, so the multi-season report works without migration.

## Left to the builder
Exact data model, screens, sync conflict rules, offline map approach, test plan, deployment pipeline.

## Access correction (the owner, 2026-12-15)
The dashboard and season reports are for the owner and possibly the co-owner only. The operator and invited university experts get the field tool (tree map, their own logs and notes) and never see the dashboard, season totals or reports. Extending any of that is the owner's later decision.

## Answered by the owner (2026-12-15)
- Ship integration is a private season report page.
- Lives on a brassandember.com subdomain; name still to be picked.
- Data is kept at season end, to build a more comprehensive multi-season report (no deletion; export stays available).
- University access: not decided; the owner thinks it may be a good idea. Treated as invite-only and owner-controlled; my call is to confirm with the operator in writing before inviting anyone from university.

## Change request 2026-12-15 (pending approval): tap lines and Gaia round trip
- Sap flows through tubing (tap lines) to a collection tank at the base of the driveway, so nobody walks to every tree to collect. Volume is therefore recorded at the tank (and per line only if lines are metered separately), not per tree.
- New records: `lines` (name, route from a Gaia track, tank id) and `tanks` (name, location). Each tree belongs to one line; each line feeds one tank. Tree visits are for tapping, leak or health problems, and photos. Collection events attach to a tank (optionally a line).
- Dashboard and report show gallons per tank and per line; per-tree gallons are dropped.
- Gaia: no public sync API was found. "Sync" means a file round trip: import Gaia GPX (waypoints become trees, tracks become lines, a waypoint named Tank becomes the tank), and export GPX back from Tapline (tree status in waypoint names or descriptions, lines as tracks) for the owner to import into Gaia. Gaia creates a new folder on every import.
- Open: whether line volumes are measured separately or only the tank total.

## Gaia data findings (2026-12-15)
- Points GPX: 46 waypoints, about 26 bigleaf maples (several multi-stem), 2 Norway maples, vine maples, cherries, alders, snowberries, 5 clearing tasks, and one "Proposed collection point" (tank candidate, 900 m). The track GPX is a closed outline (area), about 90 acres, larger than the working area.
- Importer classifies each waypoint by name and symbol: maple (bigleaf, Norway, vine maple), other species (reference only), clearing task, collection point.
- Each tree has a tap plan: yes, maybe or no. Import defaults: bigleaf = yes, other maples = maybe, other species = no. The owner (owner) and the operator (operator) can change it; dashboard totals count only "yes".
- 33 photos link to waypoints by timestamp (31 of 33 within 5 minutes) and carry GPS; importer attaches them as baseline photos.

## Name
Tapline, at tapline.brassandember.com (chosen by the owner 2026-12-15). Wherever this doc says "Sap Tracker", read Tapline.

## Still open
1. Approval of this design to move to the build plan.

## Sap Outlook, devices (2026-12-15, the owner: 'trust your recommendations'; 'have mobile and desktop versions')
- Outlook: National Weather Service forecast turned into a 0-10 flow score and glass gauge, 7-day list, Spot on / Not so much feedback, a quick observed-flow rating at the tank, daily weather history saved by the app, and a dashboard calibration chart of gallons against temperature. Starting rule: night low below 32F and a clearly above-freezing day; no-freeze days labeled 'No freeze'. Rule is a heuristic to be calibrated, not researched science.
- Dark field theme for dawn and dusk; owner screens stay cream like Ship.
- Phone and desktop layouts for every screen: field tool and Outlook phone-first, dashboard and admin desktop-first.

## Simplicity and friendliness (the owner, 2026-12-15: 'keep this simple but an extremely friendly and useable app')
- Researched: field-app guidance puts glove targets at 48px minimum and about 56px for heavy gloves, and favors tap and long-press over swipes and small controls; Google's offline guidance says connection status must not look like an error and must say plainly what is happening. Tapline follows both.
- The operator sees three big actions at most (Log tank, Check a tree, Outlook), plain words, one primary button per screen, undo after any log, and a skippable first-run hint.
- Weather: browsers cannot send a custom User-Agent to the NWS API and its CORS preflight rejects one, so the app calls it without one and verifies this in the build.
