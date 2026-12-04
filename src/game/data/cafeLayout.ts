import type { Rect } from '../systems/hit';
import type { BowlSpot } from '../systems/Autonomy';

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

/**
 * The food and water bowls: bottom-centre of each bowl sprite, along the back wall where the floor begins.
 * A cat uses a bowl from the spot just to its left, facing right, with his head dipped into it.
 */
export const FOOD_BOWL = { x: 122, y: 304 };
export const WATER_BOWL = { x: 172, y: 304 };
export const FOOD_SPOT: BowlSpot = { x: 94, y: 308, facing: 1 };
export const WATER_SPOT: BowlSpot = { x: 144, y: 308, facing: 1 };

/** Where Mochi starts: on the rug. */
export const MOCHI_START = { x: 180, y: 340 };

/** Where visiting cats come in: just off the bottom edge of the floor, beside the window side of the room. */
export const DOOR = { x: 180, y: 650 };
/** The clear aisle between the two tables: visitors walk up it, then turn off to their seat. */
export const AISLE_X = 180;

/** What makes a seat suit a cat: somewhere soft, somewhere quiet, or a proper place at a table. */
export type SeatTag = 'soft' | 'quiet' | 'table';

export interface Seat {
  id: string;
  /** Where the cat sits (feet), and which way he faces. */
  x: number;
  y: number;
  facing: 1 | -1;
  /** Depth to draw a cat on this seat at, so he sits in front of the chair or table. */
  depth: number;
  /** Walk to here first (clear floor in front of the seat), then step onto the seat. */
  approach: { x: number; y: number };
  tags: SeatTag[];
}

/**
 * Four chairs (two at each table) and two cushions by the rug. The chairs furthest from the door are the quiet ones.
 * Phase 5 makes seats real furniture the player places; for now they are listed here once.
 */
export const SEATS: Seat[] = [
  ...TABLES.flatMap((t, i): Seat[] => [
    { id: `t${i}-l`, x: t.x - 34, y: t.y + 6, facing: 1, depth: t.y + 21, approach: { x: t.x - 34, y: t.y + 40 }, tags: i === 0 ? ['table', 'quiet'] : ['table'] },
    { id: `t${i}-r`, x: t.x + 34, y: t.y + 6, facing: -1, depth: t.y + 21, approach: { x: t.x + 34, y: t.y + 40 }, tags: ['table'] },
  ]),
  { id: 'cushion-l', x: 110, y: 395, facing: 1, depth: 395, approach: { x: 110, y: 420 }, tags: ['soft'] },
  { id: 'cushion-r', x: 250, y: 395, facing: -1, depth: 395, approach: { x: 250, y: 420 }, tags: ['soft', 'quiet'] },
];

/**
 * The walk in from the door to just before a seat: up the aisle between the tables, then across to the seat's approach
 * point. Straight lines between these points never cross a table (the layout test checks).
 */
export function inboundRoute(seat: Seat): { x: number; y: number }[] {
  const route = [DOOR, { x: AISLE_X, y: 560 }];
  if (seat.approach.y < 500) route.push({ x: AISLE_X, y: seat.approach.y });
  route.push(seat.approach);
  return route;
}

/**
 * Where the barista stands to brew: on the floor just in front of the counter, facing the counter's machine.
 * (Cats are drawn side-on, so "facing" is just left or right.)
 */
export const BARISTA_POST: BowlSpot = { x: 262, y: 306, facing: -1 };
