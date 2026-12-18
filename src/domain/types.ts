// Tapline domain types. Guarantee: plain data only, no I/O, no framework imports.
// Copyright (c) Brass & Ember.
export type Role = 'owner' | 'operator' | 'expert';
export type TapPlan = 'yes' | 'maybe' | 'no';
export type SiteKind = 'tree' | 'reference' | 'task';
export type TreeStatus = 'untapped' | 'tapped' | 'paused' | 'removed';

export interface Tree {
  id: string; kind: SiteKind; name: string; species: string;
  lat: number; lon: number; eleM?: number; tapPlan: TapPlan;
  lineId?: string; notes: string; belowTank?: boolean;
  /** Trunk width in inches at chest height, measured by the owner or operator. */
  dbhIn?: number;
  /** For a point added by GPS: how far off the spot (accM) and its height (altAccM) may be, in metres, after averaging. */
  accM?: number; altAccM?: number;
}
/** `removed`: deleted from the app. The record stays (route emptied) so a later Gaia import does not bring the line back. */
export interface Line { id: string; name: string; tankId: string; route: { lat: number; lon: number }[]; removed?: boolean }
/** The sugarbush's boundary: a closed ring of points (the last point is not repeated). Kept as degrees; shown in the unit in use. */
export interface Area { id: string; name: string; ring: { lat: number; lon: number }[] }
export interface Tank { id: string; name: string; lat: number; lon: number; eleM?: number }

export type TreeEventKind = 'tap' | 'check' | 'pause' | 'resume' | 'remove' | 'note' | 'problem' | 'measure';
export interface TreeEvent {
  id: string; treeId: string; season: string; kind: TreeEventKind;
  at: number; serverAt?: number; by: string; role: Role; note?: string; photoIds?: string[];
  brix?: number; // sugar reading of the sap, kind 'measure' only
  /** Kind 'measure' only, all optional: sap from this tree (gallons), tap holes in it, height of the tap above the ground (inches), and how its sap is collected. */
  sapGal?: number; holes?: number; heightIn?: number; system?: 'gravity' | 'vacuum';
}
export type TankEventKind = 'collect' | 'check' | 'problem' | 'flow' | 'boil' | 'bottle';
export interface TankEvent {
  id: string; tankId: string; lineId?: string; season: string; kind: TankEventKind;
  at: number; serverAt?: number; by: string; role: Role;
  gallons?: number; // sap collected (kind 'collect'), sap boiled (kind 'boil') or syrup bottled (kind 'bottle')
  syrup?: number; // gallons of finished syrup, kind 'boil' only
  brix?: number; // sugar reading of the sap, kind 'collect' only
  flow?: number; // integer 0-10 observed at the tank (kind 'flow')
  forecastMatch?: 'spot' | 'off'; note?: string; photoIds?: string[];
}
