// Hash router. Guarantee: pure; owner screens resolve only for the owner, everyone else lands on home.
// Copyright (c) Brass & Ember.
import type { Role } from '../domain/types';

export type Route =
  | { screen: 'home' | 'tank' | 'trees' | 'map' | 'outlook' | 'metrics' | 'settings' | 'updates' | 'guide' | 'dashboard' | 'report' | 'gaia' }
  | { screen: 'calendar'; month?: string }
  | { screen: 'tree'; treeId: string }
  | { screen: 'compass'; targetId?: string }
  | { screen: 'calc' };

const HOME: Route = { screen: 'home' };

export function resolveRoute(hash: string, role: Role): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter((p, i, a) => p !== '' || i < a.length - 1);
  const [a, b] = parts;
  if (!a) return HOME;
  if (a === 'tank' || a === 'trees' || a === 'map' || a === 'outlook' || a === 'metrics' || a === 'settings' || a === 'updates' || a === 'guide' || a === 'calc') return { screen: a };
  if (a === 'calendar') return /^\d{4}-(0[1-9]|1[0-2])$/.test(b ?? '') ? { screen: 'calendar', month: b } : { screen: 'calendar' };
  if (a === 'compass') {
    if (!b) return { screen: 'compass' };
    try { return { screen: 'compass', targetId: decodeURIComponent(b) }; } catch { return { screen: 'compass' }; }
  }
  if (a === 'tree') {
    if (!b) return HOME;
    try { return { screen: 'tree', treeId: decodeURIComponent(b) }; } catch { return HOME; }
  }
  if (a === 'owner' && role === 'owner') {
    if (!b) return { screen: 'dashboard' };
    if (b === 'report') return { screen: 'report' };
  }
  if (a === 'gaia' && (role === 'owner' || role === 'operator') && !b) return { screen: 'gaia' };
  return HOME;
}
