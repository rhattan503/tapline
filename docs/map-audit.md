# Map feature audit (Dec 18, 2026)

Method: read the code and tests on branch `map-import-audit` (from `tidy-screens`). No single "Gaia-style feature list" is recorded as one list in `docs/`, `HANDOFF.md` or `CURRENT_STATE.md`. This audit builds the list from what `docs/design.md`, `HANDOFF.md` and `src/app/updates.ts` say the Map was meant to do, so a feature nobody wrote down is not checked. If the operator has a longer list, send it and this table grows.

Status: done = in code and tested; partial = works with a stated limit; missing = not built. "Tested" means a unit test; Leaflet drawing has no DOM test here.

| Feature | Status | Where |
|---|---|---|
| Street, Topo, Satellite layers | done | `LAYERS` in `src/domain/tiles.ts`; `map-layer` in `controller.ts`; `tests/unit/tiles.test.ts`, `map-view.test.ts` |
| Tree dots by status, tank icon, hose lines drawn | done (drawing untested) | `src/map/leafletMap.ts` (circleMarker, tank divIcon, polyline per line) |
| Tap a tree or the tank for details, next tree to tap | done | `map-select`, `map-next` in `controller.ts`; `src/map/tapAction.ts`; `tap-action.test.ts` |
| Where I am: blue dot, Find me / Hide me | done | `here-toggle`, `toggleHere` in `controller.ts`; `controller.test.ts` (Hide me, GPS refused) |
| Zoom, fit all, full screen, scale bar (metric or imperial) | done | `map-in/out/fit/full` in `src/ui/field/map.ts`; scale control in `leafletMap.ts`; `map-view.test.ts` |
| Offline map (Satellite and Topo around the trees, 150 m margin, size shown, update, remove) | done | `src/map/offline.ts`, `offlinePlan` in `tiles.ts`; `offline.test.ts`, `tiles.test.ts` |
| Waypoints in (Gaia GPX), tracks as hose lines, re-import without doubles | done | `src/domain/gaia.ts`, `importPlan.ts`; `gaia.test.ts`, `import.test.ts` |
| Waypoints and lines out (GPX for Gaia) | done | `exportGpx` in `gaia.ts`; `import.test.ts`, `controller.test.ts` (export-gaia) |
| Geotagged photos onto trees (single files and zip) | done | `importPhotos` in `controller.ts`, `src/domain/zip.ts`, `exif.ts`; `zip.test.ts`, `controller.test.ts` |
| Add a point where I stand (averaged GPS, elevation, height check) | done | `src/domain/newPoint.ts`, `add-point-*` in `controller.ts`; `new-point.test.ts` |
| Slope shading with a named key | done (tiles load only in a browser) | `src/map/terrainTiles.ts`, `SLOPE_BANDS` in `terrain.ts`; `terrain.test.ts`, `controller.test.ts` |
| Measure two places (distance, height difference), from a tree, the tank or my spot | done | `map-measure`, `measure-here`, `measure-point`; `controller.test.ts` |
| Record a track by walking, saved as a line | done | `record-toggle`, `record-line`, `src/domain/walk.ts`; `walk.test.ts`, `controller.test.ts` (jump filter, Hide me, reload, 12 h expiry, sign-out wipe) |
| Elevation profile and downhill verdict per line | done | `line-check`, `src/ui/field/mapTools.ts`, `terrain.ts`; `terrain.test.ts`, `controller.test.ts` |
| Compass and navigate to a point | done | `src/domain/compass.ts`, `src/ui/field/compass.ts`; `compass.test.ts`, `compass-view.test.ts`; Google Maps walking link in `map.ts` |
| Imperial / Metric everywhere on the map | done | `src/domain/units.ts`; `units.test.ts` |
| Sugarbush outline (area) shown on the map | missing | `planImport` reads the closed loop into `area`, but nothing stores or draws it (`grep area src`). Needs a site record field and a rules change: bigger |
| Rename, edit or delete a walked or imported line in the app | missing | Lines can be created (import, walk) and checked; no edit or delete action found in `controller.ts`. Bigger: needs confirm, rules and tests |
| Waypoint photos shown on the map pin | done (drawing untested) | Camera badge on trees with a photo (`treesWithPhotos`, `src/domain/pins.ts`); the pin's sheet shows the newest photo, loaded only for the selected tree (`latestPhotoId`, `wantPhoto` in `controller.ts`). `heading.test.ts`, `map-view.test.ts`, `controller.test.ts` |
| Heading arrow on the blue dot | done (drawing untested) | GPS heading when moving (1 m/s or more), else the phone compass corrected to true north; `src/domain/heading.ts`; "Facing north-east" in the status line; compass runs only while the dot is on the Map and is asked for on the Find me tap. `heading.test.ts`, `controller.test.ts`. Compass is not restarted when you come back to the Map; press Hide me, then Find me |
| Walked track as a standalone GPX export | partial | Walked lines save as lines and export as GPX tracks with the other lines; there is no export of a track alone |
| Mid-walk reload and sign-out wipe | done | Contradicts the stale item 2 in `HANDOFF.md` ("sign-out leaves the saved walk's coordinates"): `controller.test.ts` "signing out wipes the saved walk points" passes |

## Small gaps fixed in this change
None in the Map. The one gap found that is small and clear was in photo import reporting (see below).

## Bigger gaps, not done
1. Draw and keep the sugarbush outline (data field, rules, test).
2. Edit and delete lines.

## Photo import report (changed in this branch)
Before: the zip reader counted everything it left out as one "skipped" number, shown as "N files in the zip were not photos", so a photo over 40 MB or a damaged entry looked like a non-photo. "1 were already attached" read badly for one.

Now every picked photo lands in exactly one count, and the final message says each non-zero one: attached (and to how many trees); skipped with a reason (no GPS position, not within 25 m of a tree, already attached, not a JPEG photo, over 40 MB); failed (could not be read or saved, which includes a damaged zip entry). Code: `src/domain/importReport.ts`; zip counts in `src/domain/zip.ts`; used by `importPhotos` in `controller.ts`. Tests: `tests/unit/import-report.test.ts`, `zip.test.ts`, `controller.test.ts` (made-up in-memory files only).

Not covered: loose files picked beyond 60 are still announced in a separate earlier message ("N photos were left out"), not in the final line.
