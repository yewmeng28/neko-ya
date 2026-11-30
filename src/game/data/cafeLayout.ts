import type { Rect } from '../systems/hit';

/**
 * Where cats may walk in the café, in canvas coordinates (a cat's position is its feet).
 * Furniture footprints are obstacles: cats walk around them, never through. Phase 5 will derive
 * this from placed furniture; for now it is described here once and shared by the scene and the AI.
 */

/** Table centres (bottom-centre of the table sprite). */
export const TABLES: { x: number; y: number }[] = [
  { x: 78, y: 470 },
  { x: 282, y: 470 },
];

/** The floor area a cat's feet may stand on (clear of the wall and the edges). */
export const WALK_BOUNDS: Rect = { x: 40, y: 300, w: 280, h: 310 };

/** Footprints cats must walk around: each table with its two chairs, and the big plant. */
export const OBSTACLES: Rect[] = [
  ...TABLES.map((t) => ({ x: t.x - 58, y: t.y - 42, w: 116, h: 60 })),
  { x: 316, y: 556, w: 44, h: 70 },
];

/** Where Mochi starts: on the rug. */
export const MOCHI_START = { x: 180, y: 340 };
