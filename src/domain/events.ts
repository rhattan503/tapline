// Event builders. Guarantee: pure; turn a button action into a log event, or null when the action isn't allowed for that role.
// Copyright (c) Brass & Ember.
import type { Role, TankEvent, TankEventKind, TreeEvent, TreeEventKind } from './types';

interface Stamp { id: string; season: string; at: number; by: string; role: Role }

const TREE_KINDS = new Set<string>(['tap', 'check', 'pause', 'resume', 'remove', 'note', 'problem', 'measure']);
const TANK_KINDS = new Set<string>(['collect', 'check', 'problem', 'boil', 'bottle']);
export const MAX_PHOTOS = 10; // the security rules allow at most this many per entry
const EXPERT_TREE = new Set<string>(['check', 'note', 'problem', 'measure']);

export interface TapDetail { sapGal?: number; holes?: number; heightIn?: number; system?: 'gravity' | 'vacuum' }

export function buildTreeEvent(i: Stamp & { treeId: string; action: string; note?: string; photoIds?: string[]; brix?: number; detail?: TapDetail }): TreeEvent | null {
  if (!TREE_KINDS.has(i.action)) return null;
  if (i.role === 'expert' && !EXPERT_TREE.has(i.action)) return null;
  const e: TreeEvent = { id: i.id, treeId: i.treeId, season: i.season, kind: i.action as TreeEventKind, at: i.at, by: i.by, role: i.role };
  const note = i.note?.trim();
  if (note) e.note = note;
  if (i.action === 'measure' && i.brix !== undefined) e.brix = i.brix;
  if (i.action === 'measure' && i.detail) {
    const d = i.detail;
    if (d.sapGal !== undefined) e.sapGal = d.sapGal;
    if (d.holes !== undefined) e.holes = d.holes;
    if (d.heightIn !== undefined) e.heightIn = d.heightIn;
    if (d.system) e.system = d.system;
  }
  if (i.photoIds?.length) e.photoIds = i.photoIds.slice(0, MAX_PHOTOS);
  return e;
}

export function buildTankEvent(i: Stamp & { tankId: string; action: string; gallons?: number; syrup?: number; brix?: number; note?: string }): TankEvent | null {
  if (i.role === 'expert' || !TANK_KINDS.has(i.action)) return null;
  const e: TankEvent = { id: i.id, tankId: i.tankId, season: i.season, kind: i.action as TankEventKind, at: i.at, by: i.by, role: i.role };
  if ((i.action === 'collect' || i.action === 'boil' || i.action === 'bottle') && i.gallons !== undefined) e.gallons = i.gallons;
  if (i.action === 'boil' && i.syrup !== undefined) e.syrup = i.syrup;
  if (i.action === 'collect' && i.brix !== undefined) e.brix = i.brix;
  const note = i.note?.trim();
  if (note) e.note = note;
  return e;
}

export function buildFeedbackEvent(i: Stamp & { tankId: string; spotOn: boolean; flow: number }): TankEvent | null {
  if (i.role === 'expert' || !Number.isInteger(i.flow) || i.flow < 0 || i.flow > 10) return null;
  return { id: i.id, tankId: i.tankId, season: i.season, kind: 'flow', at: i.at, by: i.by, role: i.role, flow: i.flow, forecastMatch: i.spotOn ? 'spot' : 'off' };
}
