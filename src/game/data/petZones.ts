import type { Rect } from '../systems/hit';

/**
 * Petting zones, in 32px frame coordinates (x = 0 is the frame's left edge, y = 31 is the
 * floor; the cat faces right). Zones are deliberately generous and overlap, because the
 * finger does not need to be precise. They also cover both the sitting and the relaxed
 * pose, so the zone under a finger does not change when the cat settles into "relaxed".
 *
 * The list is in priority order: where zones overlap, the first match wins.
 */
export type ZoneName = 'head' | 'chin' | 'back' | 'paws' | 'belly';

export interface Zone {
  name: ZoneName;
  rect: Rect;
}

export const SIT_ZONES: Zone[] = [
  { name: 'paws', rect: { x: 16, y: 26, w: 14, h: 6 } },
  { name: 'chin', rect: { x: 19, y: 13, w: 11, h: 10 } },
  { name: 'head', rect: { x: 11, y: 1, w: 19, h: 14 } },
  { name: 'back', rect: { x: 2, y: 12, w: 19, h: 17 } },
];

/** Zones while he is rolling over, on his back, or rolling back. */
export const BELLY_ZONES: Zone[] = [
  { name: 'paws', rect: { x: 3, y: 10, w: 18, h: 11 } }, // the paws waving in the air
  { name: 'head', rect: { x: 21, y: 18, w: 10, h: 13 } },
  { name: 'belly', rect: { x: 3, y: 20, w: 18, h: 11 } },
];

export function zoneAt(zones: Zone[], x: number, y: number): ZoneName | null {
  for (const z of zones) {
    const r = z.rect;
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return z.name;
  }
  return null;
}
