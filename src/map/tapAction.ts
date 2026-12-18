// What a tap on a tree or the tank means. Guarantee: pure; while measuring, a tree or the tank is just a place to measure from, at its
// position now (a tree can move after it was drawn); otherwise it opens the tree or tank. Copyright (c) Brass & Ember.
export interface Spot { lat: number; lon: number }
export type TapAction = { kind: 'point'; lat: number; lon: number } | { kind: 'open' } | { kind: 'none' };

export function treeTap(measuring: boolean | undefined, id: string, drawn: Spot, current: ({ id: string } & Spot)[] | undefined): TapAction {
  if (!measuring) return { kind: 'open' };
  const p = current?.find((x) => x.id === id) ?? drawn;
  return { kind: 'point', lat: p.lat, lon: p.lon };
}
export function tankTap(measuring: boolean | undefined, tank: Spot | undefined): TapAction {
  if (!measuring) return { kind: 'open' };
  return tank ? { kind: 'point', lat: tank.lat, lon: tank.lon } : { kind: 'none' };
}
