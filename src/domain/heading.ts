// Which way the phone faces, for the arrow on the map's blue dot. Guarantee: pure maths and words, no DOM, no sensors.
// GPS heading (true north) is used while moving; otherwise the compass (magnetic, corrected to true). Copyright (c) Brass & Ember.
import { normDeg } from './compass';

const EIGHT = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];

/** "Facing north-east": the eight-point word for a heading in degrees. */
export const facingWords = (deg: number): string => `Facing ${EIGHT[Math.round(normDeg(deg) / 45) % 8]}`;

/** Under this speed (metres per second) a phone's GPS heading is noise, so the compass is used. */
export const MOVING_MPS = 1;

/** The heading to draw, in true-north degrees, or undefined when nothing is known. */
export function chooseHeading(i: { gpsDeg?: number; speedMps?: number; compassDeg?: number; declDeg?: number }): number | undefined {
  if (i.gpsDeg !== undefined && Number.isFinite(i.gpsDeg) && i.speedMps !== undefined && i.speedMps >= MOVING_MPS) return normDeg(i.gpsDeg);
  if (i.compassDeg !== undefined && Number.isFinite(i.compassDeg)) return normDeg(i.compassDeg + (Number.isFinite(i.declDeg) ? i.declDeg! : 0));
  return undefined;
}

/** Moves a smoothed compass reading part of the way (the short way round) towards a new one. */
export const smoothDeg = (prev: number | undefined, next: number, k = 0.35): number =>
  prev === undefined ? normDeg(next) : normDeg(prev + (((next - prev + 540) % 360) - 180) * k);

/** The rotation to give the arrow: the shortest turn from the last rotation, added on, so 359° to 1° does not spin the long way. */
export function arrowRotation(prevRot: number | undefined, deg: number): number {
  if (prevRot === undefined) return normDeg(deg);
  return prevRot + ((((deg - prevRot) % 360) + 540) % 360) - 180;
}

/** Whether a new heading is worth drawing: a real turn, and not more often than every `minMs`. */
export const worthDrawing = (prev: number | undefined, next: number, lastAt: number, now: number, minDeg = 6, minMs = 250): boolean =>
  prev === undefined || (now - lastAt >= minMs && Math.abs(((next - prev + 540) % 360) - 180) >= minDeg);
