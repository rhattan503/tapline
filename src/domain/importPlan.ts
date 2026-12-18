// Gaia import planning. Guarantee: pure, no I/O; an owner's tap plan and notes survive a re-import; input is not changed.
// Copyright (c) Brass & Ember.
import { parseGpx, classifyWaypoint, isClosedLoop, stableId, withoutStatus } from './gaia';
import { assignToLines, belowTank, distanceM, thinRing } from './geo';
import type { Area, Line, Tank, Tree } from './types';

export interface ImportPlan {
  trees: Tree[]; tanks: Tank[]; lines: Line[]; area: { lat: number; lon: number }[];
  /** The outline as the one stored record (none when the file has no closed loop). A new import replaces it. */
  areas: Area[];
  created: number; updated: number;
}

export const SUGARBUSH_ID = 'sugarbush';
const LINE_REACH_M = 15;   // a tree this close to a line's route feeds that line
const SAME_SPOT_M = 1;      // a point this close to one already here is the same tree, renamed or nudged in Gaia
/** The most points one stored outline may carry (the security rules allow 5000). */
export const MAX_RING_POINTS = 5000;
const BELOW_MARGIN_M = 1;  // sap needs at least this much drop to run to the tank

export function planImport(gpxXml: string, existing: { trees: Tree[]; tanks: Tank[]; lines?: Line[] }): ImportPlan {
  const { waypoints, tracks } = parseGpx(gpxXml);
  const oldTrees = new Map(existing.trees.map((t) => [t.id, t]));
  const oldTanks = new Set(existing.tanks.map((t) => t.id));
  let created = 0, updated = 0;
  // Trees whose id is in the file as it is are settled first, so a new point near one of them can never take its place.
  const claimed = new Set<string>(waypoints.map((w) => stableId({ ...w, name: withoutStatus(w.name) })).filter((id) => oldTrees.has(id)));

  const tanks: Tank[] = [...existing.tanks];
  const trees = new Map(oldTrees);
  for (const raw of waypoints) {
    const w = { ...raw, name: withoutStatus(raw.name) };
    const c = classifyWaypoint(w);
    let id = stableId(w);
    // Gaia changes a point's id when it is renamed or nudged. Treat a new point on top of an old one as that tree, so a second import never doubles it.
    if (c.kind !== 'collection' && !oldTrees.has(id)) {
      const near = existing.trees.find((t) => !claimed.has(t.id) && distanceM(t, w) <= SAME_SPOT_M);
      if (near) id = near.id;
    }
    claimed.add(id);
    if (c.kind === 'collection') {
      oldTanks.has(id) ? updated++ : created++;
      const tank: Tank = { id, name: w.name, lat: w.lat, lon: w.lon, ...(w.eleM === undefined ? {} : { eleM: w.eleM }) };
      const i = tanks.findIndex((t) => t.id === id);
      if (i >= 0) tanks[i] = tank; else tanks.push(tank);
      continue;
    }
    const prev = oldTrees.get(id);
    prev ? updated++ : created++;
    trees.set(id, {
      id, kind: c.kind, name: w.name, species: c.species, lat: w.lat, lon: w.lon,
      ...(w.eleM !== undefined ? { eleM: w.eleM } : prev?.eleM !== undefined ? { eleM: prev.eleM } : {}),
      ...(prev?.dbhIn !== undefined ? { dbhIn: prev.dbhIn } : {}),
      ...(prev?.accM !== undefined ? { accM: prev.accM } : {}),
      ...(prev?.altAccM !== undefined ? { altAccM: prev.altAccM } : {}),
      tapPlan: prev ? prev.tapPlan : c.tapPlan, // the owner's change wins
      notes: prev ? prev.notes : w.desc,
      ...(prev?.lineId ? { lineId: prev.lineId } : {}),
    });
  }

  let area: { lat: number; lon: number }[] = [];
  const lines: Line[] = [];
  // A line is known by the id its Gaia name and first point give it, and that id never changes when it is renamed here.
  // Rule: a line the owner renamed keeps that name, and a line deleted here stays deleted (its record is kept, marked removed).
  const oldLines = new Map((existing.lines ?? []).map((l) => [l.id, l]));
  for (const t of tracks) {
    if (isClosedLoop(t.points)) { area = t.points; continue; }
    if (t.points.length < 2) continue;
    const id = stableId({ name: t.name, lat: t.points[0]!.lat, lon: t.points[0]!.lon });
    const prev = oldLines.get(id);
    if (prev?.removed) continue;
    lines.push({ id, name: prev ? prev.name : t.name, tankId: prev?.tankId ?? tanks[0]?.id ?? '', route: t.points });
  }

  const tank = tanks[0];
  const links = assignToLines([...trees.values()], lines, LINE_REACH_M);
  const out = [...trees.values()].map((t) => ({
    ...t,
    ...(links[t.id] ? { lineId: links[t.id] } : {}),
    ...(tank && t.kind === 'tree' ? { belowTank: belowTank(t, tank, BELOW_MARGIN_M) } : {}),
  }));
  // The loop's closing point repeats the first; the stored ring leaves it off.
  const ring = area.length > 3 && area[0]!.lat === area[area.length - 1]!.lat && area[0]!.lon === area[area.length - 1]!.lon ? area.slice(0, -1) : area;
  const areas: Area[] = ring.length >= 3 ? [{ id: SUGARBUSH_ID, name: 'Sugarbush outline', ring: thinRing(ring, MAX_RING_POINTS) }] : [];
  return { trees: out, tanks, lines, area, areas, created, updated };
}
