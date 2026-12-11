import { TEX } from '../art/keys';
import type { SeatTag, SlotSize } from './cafeLayout';

/**
 * Cat-height furniture. Every piece is data: how it is drawn (a few parts), where a cat sits on it, what it blocks, what it
 * costs and what it does. A new piece of furniture is mostly a new entry here (and a texture).
 * Offsets are relative to the slot the piece stands in: x from its centre, y from its base.
 */
export interface FurniturePart {
  key: string;
  dx: number;
  dy: number;
  /** Added to the slot's y to give the draw depth, so parts sit in front of or behind a cat on the piece. */
  depth: number;
  flipX?: boolean;
}

export interface FurnitureSeat {
  dx: number;
  dy: number;
  /** Which way a cat sits; the slot's own facing if left out. */
  facing?: 1 | -1;
  /** Added to the slot's y: draws a cat in front of the piece's back parts and behind its front ones. */
  depth: number;
  /** Where a cat steps from before sitting down. */
  approach: { dx: number; dy: number };
  tags: SeatTag[];
}

export type FurnitureEffect =
  | { type: 'resident-happiness'; /** The residents' mood fades at this fraction of its usual speed (below 1 is slower). */ factor: number }
  | { type: 'visitor-mood'; /** Added to every visitor's satisfaction. */ bonus: number };

export interface Furniture {
  id: string;
  name: string;
  /** What it is for, in a few words. */
  blurb: string;
  size: SlotSize;
  price: number;
  minLevel: number;
  parts: FurniturePart[];
  seats: FurnitureSeat[];
  /** The floor it takes up that cats must walk around, relative to the slot; none if cats may walk over it. */
  footprint?: { dx: number; dy: number; w: number; h: number };
  effect?: FurnitureEffect;
}

const stools: FurniturePart[] = [
  { key: TEX.chair, dx: -34, dy: 6, depth: 6 },
  { key: TEX.chair, dx: 34, dy: 6, depth: 6, flipX: true },
];

export const FURNITURE: Furniture[] = [
  {
    id: 'tuna-bar',
    name: 'Tuna bar',
    blurb: 'a low table with two stools',
    size: 'large',
    price: 40,
    minLevel: 1,
    parts: [{ key: TEX.table, dx: 0, dy: 0, depth: 0 }, ...stools],
    seats: [
      { dx: -34, dy: 6, facing: 1, depth: 7, approach: { dx: -34, dy: 40 }, tags: ['table'] },
      { dx: 34, dy: 6, facing: -1, depth: 7, approach: { dx: 34, dy: 40 }, tags: ['table'] },
    ],
    footprint: { dx: -58, dy: -42, w: 116, h: 60 },
  },
  {
    id: 'raised-shelf',
    name: 'Raised dining shelf',
    blurb: 'a premium perch fancy cats adore',
    size: 'large',
    price: 70,
    minLevel: 3,
    parts: [{ key: TEX.shelf, dx: 0, dy: 0, depth: 0 }],
    seats: [
      { dx: -34, dy: -14, facing: 1, depth: 1, approach: { dx: -34, dy: 40 }, tags: ['premium', 'table'] },
      { dx: 34, dy: -14, facing: -1, depth: 1, approach: { dx: 34, dy: 40 }, tags: ['premium', 'table'] },
    ],
    footprint: { dx: -58, dy: -42, w: 116, h: 60 },
  },
  {
    id: 'cushion',
    name: 'Soft cushion',
    blurb: 'a cosy seat; elders love it',
    size: 'small',
    price: 12,
    minLevel: 1,
    parts: [{ key: TEX.cushion, dx: 0, dy: 4, depth: -1 }],
    seats: [{ dx: 0, dy: 0, depth: 0, approach: { dx: 0, dy: 25 }, tags: ['soft'] }],
  },
  {
    id: 'igloo',
    name: 'Igloo bed',
    blurb: 'an enclosed seat where shy cats feel safe',
    size: 'small',
    price: 30,
    minLevel: 2,
    parts: [
      { key: TEX.iglooBack, dx: 0, dy: 4, depth: 3 },
      { key: TEX.iglooFront, dx: 0, dy: 4, depth: 5 },
    ],
    seats: [{ dx: 0, dy: 0, depth: 4, approach: { dx: 0, dy: 25 }, tags: ['enclosed', 'quiet'] }],
    footprint: { dx: -30, dy: -34, w: 60, h: 40 },
  },
  {
    id: 'window-perch',
    name: 'Window perch',
    blurb: 'a sunny high seat that curious and playful cats like',
    size: 'wall',
    price: 25,
    minLevel: 1,
    parts: [{ key: TEX.perch, dx: 0, dy: 4, depth: -1 }],
    seats: [{ dx: 0, dy: -6, depth: 0, approach: { dx: 0, dy: 28 }, tags: ['sunny', 'high'] }],
  },
  {
    id: 'scratching-post',
    name: 'Scratching post',
    blurb: 'the residents stay happier for longer',
    size: 'small',
    price: 20,
    minLevel: 1,
    parts: [{ key: TEX.post, dx: 0, dy: 4, depth: 4 }],
    seats: [],
    footprint: { dx: -12, dy: -34, w: 24, h: 40 },
    effect: { type: 'resident-happiness', factor: 0.8 },
  },
  {
    id: 'aquarium',
    name: 'Aquarium',
    blurb: 'fish TV: visitors enjoy their stay a little more',
    size: 'wall',
    price: 45,
    minLevel: 2,
    parts: [{ key: TEX.aquarium, dx: 0, dy: 4, depth: 4 }],
    seats: [],
    effect: { type: 'visitor-mood', bonus: 0.05 },
  },
  {
    id: 'cat-tree',
    name: 'Cat tree balcony',
    blurb: 'a tall cosy perch playful cats love',
    size: 'small',
    price: 45,
    minLevel: 2,
    parts: [{ key: TEX.catTree, dx: 0, dy: 4, depth: 4 }],
    seats: [{ dx: 0, dy: -36, depth: 5, approach: { dx: 0, dy: 25 }, tags: ['high', 'soft'] }],
    footprint: { dx: -18, dy: -34, w: 36, h: 40 },
    effect: { type: 'resident-happiness', factor: 0.85 },
  },
  {
    id: 'cat-grass',
    name: 'Cat-grass planter',
    blurb: 'fresh greens that brighten the room',
    size: 'small',
    price: 28,
    minLevel: 2,
    parts: [{ key: TEX.catGrass, dx: 0, dy: 4, depth: 4 }],
    seats: [],
    footprint: { dx: -14, dy: -24, w: 28, h: 30 },
    effect: { type: 'visitor-mood', bonus: 0.04 },
  },
];

const byId = new Map(FURNITURE.map((f) => [f.id, f]));

export function furniture(id: string): Furniture | undefined {
  return byId.get(id);
}

/** What the café owns and has placed when a new game begins: its two tables and two cushions, in place. */
export const STARTING_OWNED: Record<string, number> = { 'tuna-bar': 2, cushion: 2 };
export const STARTING_PLACED: Record<string, string> = { L1: 'tuna-bar', L2: 'tuna-bar', S1: 'cushion', S2: 'cushion' };
