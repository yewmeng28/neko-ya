import type { AnimDef, Frame } from '../art/frames';

/**
 * Where a cat's head is in an animation frame, so hats and aprons can follow it from frame to frame. Pure (no Phaser).
 * The head is found from the two ear tips: the first row, from the top, that has exactly two outline pixels about the width
 * of a head apart (the tail can be higher than the head in a few poses, but it is never a pair like that). Frames where the
 * cat is on his back have no such pair, and so no anchor: he is simply not dressed for those few moments.
 */
export interface HeadAnchor {
  /** Between the ears, and the row of the ear tips, in frame pixels. */
  x: number;
  y: number;
}

/** The ear tips are this far apart, in pixels (7 to 10 across the frames we have). */
const EAR_GAP = [7, 10];

export function headAnchor(frame: Frame): HeadAnchor | null {
  for (let y = 0; y < frame.length; y++) {
    const xs: number[] = [];
    for (let x = 0; x < frame[y].length; x++) if (frame[y][x] === 'o') xs.push(x);
    if (xs.length === 2 && xs[1] - xs[0] >= EAR_GAP[0] && xs[1] - xs[0] <= EAR_GAP[1]) return { x: (xs[0] + xs[1]) / 2, y };
    if (xs.length > 2) return null; // the first row with more outline is the body, not a pair of ears
  }
  return null;
}

/** The anchor for every frame of every animation (null where the head cannot be found). */
export function anchorsFor(anims: AnimDef[]): Record<string, (HeadAnchor | null)[]> {
  return Object.fromEntries(anims.map((a) => [a.name, a.frames.map(headAnchor)]));
}
