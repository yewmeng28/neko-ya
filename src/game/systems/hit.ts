/**
 * Touch areas for cats. Pure maths (no Phaser) so it can be tested.
 * Cats are drawn with origin bottom-centre, so (x, y) is where the feet touch the floor.
 */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Hit area in texture space (origin top-left of the frame): the frame plus padding on every side. */
export function hitLocalRect(frameSize: number, padding: number): Rect {
  return { x: -padding, y: -padding, w: frameSize + padding * 2, h: frameSize + padding * 2 };
}

/** The same hit area in world (canvas) coordinates for a cat standing at (x, y) at the given scale. */
export function hitWorldRect(x: number, y: number, scale: number, frameSize: number, padding: number): Rect {
  const r = hitLocalRect(frameSize, padding);
  return {
    x: x + (r.x - frameSize / 2) * scale,
    y: y + (r.y - frameSize) * scale,
    w: r.w * scale,
    h: r.h * scale,
  };
}

/**
 * Convert a world point to the cat's frame coordinates (0..frameSize, feet at y = frameSize),
 * undoing scale and mirroring. `facing` is 1 for right, -1 for left.
 */
export function worldToFrame(
  px: number,
  py: number,
  catX: number,
  catY: number,
  scale: number,
  facing: 1 | -1,
  frameSize: number,
): { x: number; y: number } {
  return { x: frameSize / 2 + (facing * (px - catX)) / scale, y: frameSize + (py - catY) / scale };
}

/** A rectangle in frame coordinates, converted to world coordinates (for debug drawing). */
export function frameRectToWorld(
  r: Rect,
  catX: number,
  catY: number,
  scale: number,
  facing: 1 | -1,
  frameSize: number,
): Rect {
  const x1 = catX + facing * (r.x - frameSize / 2) * scale;
  const x2 = catX + facing * (r.x + r.w - frameSize / 2) * scale;
  return { x: Math.min(x1, x2), y: catY + (r.y - frameSize) * scale, w: r.w * scale, h: r.h * scale };
}

export function rectContains(r: Rect, px: number, py: number): boolean {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}
