import type { Rect } from '../systems/hit';
import type { BowlSpot } from '../systems/Autonomy';

/**
 * Where cats may walk in the café, in canvas coordinates (a cat's position is its feet).
 * Furniture footprints are obstacles: cats walk around them, never through. Phase 5 will derive
 * this from placed furniture; for now it is described here once and shared by the scene and the AI.
 */

/** The floor area a cat's feet may stand on (clear of the wall, bowls at y=304, and the edges). */
export const WALK_BOUNDS: Rect = { x: 40, y: 305, w: 280, h: 305 };

/** What is always in the way: the big plant. (Furniture the player places adds to this, see state/roomState.ts.) */
export const FIXED_OBSTACLES: Rect[] = [{ x: 316, y: 556, w: 44, h: 70 }];

/**
 * Footprints cats must walk around: the placed furniture, then the fixed obstacles. This array is shared with the cat AI and
 * is updated in place whenever furniture is placed or picked up (state/roomState.ts), so everything holding it stays
 * current. It starts as the café begins: two tables and the plant.
 */
export const OBSTACLES: Rect[] = [
  { x: 20, y: 428, w: 116, h: 60 },
  { x: 224, y: 428, w: 116, h: 60 },
  ...FIXED_OBSTACLES,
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

/** What makes a seat suit a cat. */
export type SeatTag = 'soft' | 'quiet' | 'table' | 'enclosed' | 'high' | 'sunny' | 'premium';

/**
 * The café has a main room and, once the annex is built, a second room beside it. Positions inside a room are in that room's own
 * coordinates (0..360 across). Cats and visitors move in one shared "world" in which the annex sits to the right of the main room:
 * annex x is `ANNEX_OFFSET + x`. A cat who walks off the right edge of the main room walks in at the left edge of the annex.
 */
export type RoomId = 'main' | 'annex';
export const ANNEX_OFFSET = 360;

/** A place a cat can sit, made by the furniture placed in a slot (see systems/Room.ts). Its coordinates are world coordinates. */
export interface Seat {
  /** Which room it is in. */
  room: RoomId;
  /** `<slot id>:<index>`, e.g. "L1:0". */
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

/** How big a piece of furniture is, and so which slots it fits. */
export type SlotSize = 'large' | 'small' | 'wall';

/**
 * A place furniture can go. Rooms are laid out in fixed slots rather than anywhere at all: simple to use on a phone, and the
 * cats' routes through the room are known to be clear (checked by a test). A slot can add qualities to every seat on it
 * (somewhere quiet, away from the door).
 */
export interface Slot {
  id: string;
  name: string;
  size: SlotSize;
  /** Bottom-centre of the furniture placed here. */
  x: number;
  y: number;
  /** Which way a cat sits here, for furniture that does not choose. */
  facing: 1 | -1;
  /** Qualities every seat here gains (a slot far from the door is quiet). */
  tags: SeatTag[];
  /** Replaces the furniture's own approach distance: where a cat steps from before sitting (clear floor, in front of or beside it). */
  approachDy?: number;
  /** Which room it is in (the main room if left out), and its position in that room's own coordinates. */
  room?: RoomId;
  /** Set for a spot that only exists once an expansion (a purchase from data/upgrades.ts) has been bought. */
  expansion?: string;
}

export const SLOTS: Slot[] = [
  { id: 'L1', name: 'Table spot, left', size: 'large', x: 78, y: 470, facing: 1, tags: ['quiet'] },
  { id: 'L2', name: 'Table spot, right', size: 'large', x: 282, y: 470, facing: -1, tags: [] },
  { id: 'S1', name: 'Floor spot by the rug, left', size: 'small', x: 110, y: 395, facing: 1, tags: [], approachDy: 25 },
  { id: 'S2', name: 'Floor spot by the rug, right', size: 'small', x: 250, y: 395, facing: -1, tags: ['quiet'], approachDy: 25 },
  { id: 'S3', name: 'Floor spot, front left', size: 'small', x: 60, y: 560, facing: 1, tags: [], approachDy: 25 },
  { id: 'S4', name: 'Floor spot, front right', size: 'small', x: 260, y: 560, facing: -1, tags: [], approachDy: 25 },
  { id: 'W1', name: 'Window spot, left', size: 'wall', x: 56, y: 278, facing: 1, tags: ['quiet'], approachDy: 28 },
  { id: 'W2', name: 'Window spot, middle', size: 'wall', x: 136, y: 278, facing: -1, tags: [], approachDy: 28 },
  // The annex: a second room, built with the first expansion, reached by the arrow at the edge of the café. It has the same layout as
  // the main room (so the same routes are clear) without the counter and the bowls.
  { id: 'A1', name: 'Annex table spot, left', size: 'large', x: 78, y: 470, facing: 1, tags: ['quiet'], room: 'annex', expansion: 'expand-nook' },
  { id: 'A2', name: 'Annex table spot, right', size: 'large', x: 282, y: 470, facing: -1, tags: [], room: 'annex', expansion: 'expand-nook' },
  { id: 'A3', name: 'Annex floor spot, left', size: 'small', x: 110, y: 395, facing: 1, tags: [], approachDy: 25, room: 'annex', expansion: 'expand-nook' },
  { id: 'A4', name: 'Annex floor spot, right', size: 'small', x: 250, y: 395, facing: -1, tags: ['quiet'], approachDy: 25, room: 'annex', expansion: 'expand-nook' },
  { id: 'A5', name: 'Annex window spot, left', size: 'wall', x: 56, y: 278, facing: 1, tags: ['quiet'], approachDy: 28, room: 'annex', expansion: 'expand-nook' },
  { id: 'A6', name: 'Annex window spot, middle', size: 'wall', x: 136, y: 278, facing: -1, tags: [], approachDy: 28, room: 'annex', expansion: 'expand-nook' },
  // The terrace corner, the second expansion: more spots in the annex.
  { id: 'A7', name: 'Terrace spot, front left', size: 'small', x: 60, y: 560, facing: 1, tags: [], approachDy: 25, room: 'annex', expansion: 'expand-terrace' },
  { id: 'A8', name: 'Terrace spot, front right', size: 'small', x: 260, y: 560, facing: -1, tags: [], approachDy: 25, room: 'annex', expansion: 'expand-terrace' },
  { id: 'A9', name: 'Terrace window spot', size: 'wall', x: 222, y: 278, facing: -1, tags: ['quiet'], approachDy: 28, room: 'annex', expansion: 'expand-terrace' },
];

export const slot = (id: string): Slot | undefined => SLOTS.find((s) => s.id === id);

/** The room a slot is in. */
export const roomOf = (s: Slot): RoomId => s.room ?? 'main';

/** Where visiting cats come in: just off the bottom edge of the floor. */
export const DOOR = { x: 180, y: 650 };
/** The clear aisle between the tables: visitors walk up it, then turn off to their seat. */
export const AISLE_X = 180;

/** Where, along the right edge of the main room and the left edge of the annex, cats pass between the two rooms. */
export const PASSAGE_Y = 330;
/** The passage: the main room's side is its right edge, the annex's side its left edge (annex x is ANNEX_OFFSET + x). */
export const MAIN_EXIT_X = 352;
export const ANNEX_ENTRY_X = 8;

/**
 * The walk in from the door to just before a seat: straight up the aisle to the seat's row, then straight across to its approach
 * point. For a seat in the annex it goes up the aisle to the passage, through into the annex and along its aisle first. None of the
 * straight lines crosses furniture in any slot (a test checks, with every slot of both rooms filled).
 */
export function inboundRoute(approach: { x: number; y: number }, room: RoomId = 'main'): { x: number; y: number }[] {
  if (room === 'main') return [DOOR, { x: AISLE_X, y: approach.y }, approach];
  const aisle = ANNEX_OFFSET + AISLE_X;
  return [DOOR, { x: AISLE_X, y: PASSAGE_Y }, { x: MAIN_EXIT_X, y: PASSAGE_Y }, { x: ANNEX_OFFSET + ANNEX_ENTRY_X, y: PASSAGE_Y }, { x: aisle, y: PASSAGE_Y }, { x: aisle, y: approach.y }, approach];
}

/**
 * Where the barista stands to brew: on the floor just in front of the counter, facing the counter's machine.
 * (Cats are drawn side-on, so "facing" is just left or right.)
 */
export const BARISTA_POST: BowlSpot = { x: 262, y: 306, facing: -1 };
/** Where the host greets arriving cats: in the clear aisle near the front of the room. */
export const HOST_POST: BowlSpot = { x: 180, y: 540, facing: 1 };
/** Where the runner waits by the serving shelf, ready to carry dishes to tables. */
export const RUNNER_POST: BowlSpot = { x: 224, y: 314, facing: -1 };
