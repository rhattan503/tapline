// Button actions. Guarantee: pure; maps a data-action name to what the app should do, unknown names do nothing.
// Copyright (c) Brass & Ember.
export type AppAction =
  | { kind: 'go'; hash: string }
  | { kind: 'log'; target: 'tree'; treeId: string; action: string }
  | { kind: 'log'; target: 'tank'; action: string }
  | { kind: 'feedback'; spotOn: boolean }
  | { kind: 'export' }
  | { kind: 'none' };

const NONE: AppAction = { kind: 'none' };
const GO: Record<string, string> = { 'open-tank': '#/tank', 'open-map': '#/map', 'find-tree': '#/trees', 'open-outlook': '#/outlook', 'add-point-quick': '#/map' };
const TANK = new Set(['collect', 'check', 'problem', 'boil', 'bottle']);

export function resolveAction(name: string, ctx: { treeId?: string }): AppAction {
  const hash = GO[name];
  if (hash) return { kind: 'go', hash };
  if (name === 'export-all') return { kind: 'export' };
  if (name === 'flow-spot-on') return { kind: 'feedback', spotOn: true };
  if (name === 'flow-not-so-much') return { kind: 'feedback', spotOn: false };
  if (name.startsWith('tree-')) {
    const action = name.slice(5);
    return action && ctx.treeId ? { kind: 'log', target: 'tree', treeId: ctx.treeId, action } : NONE;
  }
  if (name.startsWith('log-')) {
    const action = name.slice(4);
    return TANK.has(action) ? { kind: 'log', target: 'tank', action } : NONE;
  }
  return NONE;
}
