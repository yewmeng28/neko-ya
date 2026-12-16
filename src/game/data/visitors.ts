import type { FurPalette } from '../art/furPalette';
import type { SeatTag } from './cafeLayout';
import type { CatTraits } from './cats';

/**
 * Visiting cats. A visitor is a *kind* (how they behave and what they like) wearing a *coat* (how they look).
 * Both are plain data, so a new kind of visitor is mostly a new entry here.
 */
export interface VisitorKind {
  id: string;
  name: string;
  /** Seat qualities they like, best first. A seat that has none of them is still acceptable, just a poorer fit. */
  likes: SeatTag[];
  /** Menu items they may order, with how much they want each (relative weights). */
  orders: Record<string, number>;
  /** How briskly they walk, relative to the standard pace. */
  pace: number;
  /** How long a visit lasts once they have been served, in ms (min, max). */
  stayMs: [number, number];
  /** How big a gift they leave when content, in fish (min, max). */
  gift: [number, number];
  /** Lines they think or mew. */
  lines: { arrive: string; order: string; served: string; leave: string };
  /** How often this kind turns up, relative to the others. */
  weight: number;
  /** The café level at which they start to visit. */
  minLevel: number;
  /**
   * What a cat of this kind is like if the café adopts one: the behaviour traits that differ from the usual, a favourite toy and
   * activity, and a line for the profile panel.
   */
  persona: { traits: Partial<CatTraits>; toy: string; activity: string; blurb: string };
}

export const VISITOR_KINDS: VisitorKind[] = [
  {
    id: 'stray',
    name: 'Stray',
    likes: ['enclosed', 'quiet'],
    orders: { chicken: 2, tuna: 1, milk: 1, broth: 1, 'chicken-soup': 1, 'yaki-onigiri': 1 },
    pace: 0.9,
    stayMs: [20000, 32000],
    gift: [1, 2],
    lines: { arrive: 'mew?', order: '...please?', served: 'mrr...', leave: 'thank you' },
    weight: 3,
    minLevel: 1,
    persona: {
      traits: { shyness: 0.6, sleepiness: 1.2, activity: 0.7, pace: 0.85, sitScale: 1.3, comfortGain: 0.7, seatLikes: ['enclosed', 'quiet'] },
      toy: 'Cardboard box',
      activity: 'Hiding somewhere cosy',
      blurb: 'A cautious former stray. Slow to trust, then very loyal.',
    },
  },
  {
    id: 'kitten',
    name: 'Kitten',
    likes: ['high', 'table'],
    orders: { milk: 3, taiyaki: 2, salmon: 1, smoothie: 1, 'cream-taiyaki': 2, 'yaki-onigiri': 1 },
    pace: 1.4,
    stayMs: [14000, 22000],
    gift: [1, 1],
    lines: { arrive: 'mew mew!', order: 'snack!', served: 'yum yum!', leave: 'bye bye!' },
    weight: 3,
    minLevel: 1,
    persona: {
      traits: { activity: 1.5, sleepiness: 0.6, mischief: 0.08, pace: 1.4, paceJitter: 0.25, sitScale: 0.6, seatLikes: ['high', 'soft'] },
      toy: 'Feather wand',
      activity: 'Chasing anything that moves',
      blurb: 'Playful and bouncy. Cannot sit still for long.',
    },
  },
  {
    id: 'elder',
    name: 'Elder cat',
    likes: ['soft', 'quiet'],
    orders: { milk: 3, tea: 2, tuna: 1, 'milk-tea': 2, broth: 1, 'chicken-soup': 2, 'grass-latte': 1 },
    pace: 0.6,
    stayMs: [30000, 45000],
    gift: [2, 4],
    lines: { arrive: 'ah, there we are', order: 'something warm', served: 'lovely', leave: 'until next time' },
    weight: 2,
    minLevel: 2,
    persona: {
      traits: { activity: 0.4, sleepiness: 1.6, affection: 0.3, pace: 0.6, sitScale: 1.6, seatLikes: ['soft', 'quiet'] },
      toy: 'Cosy blanket',
      activity: 'Long naps in the warm',
      blurb: 'Calm and content. Happiest somewhere soft.',
    },
  },
  {
    id: 'fancy',
    name: 'Fancy cat',
    likes: ['premium', 'table'],
    orders: { salmon: 3, taiyaki: 2, tea: 1, 'seared-salmon': 3, 'rice-bowl': 2, 'seared-tuna-bowl': 2, chowder: 2, 'cream-taiyaki': 1 },
    pace: 0.85,
    stayMs: [20000, 30000],
    gift: [2, 4],
    lines: { arrive: 'hmm.', order: 'the best, please', served: 'acceptable.', leave: 'adieu' },
    weight: 1,
    minLevel: 3,
    persona: {
      traits: { activity: 0.7, shyness: 0.1, affection: 0.2, pace: 0.85, seatLikes: ['premium', 'table'] },
      toy: 'Silk ribbon',
      activity: 'Being admired',
      blurb: 'Particular about everything, and quietly fond of you.',
    },
  },
  {
    id: 'wanderer',
    name: 'Wanderer',
    likes: ['sunny', 'table', 'soft'],
    orders: { tea: 2, taiyaki: 2, tuna: 1, salmon: 1, chicken: 1, milk: 1, 'chicken-skewer': 1, 'milk-tea': 1, smoothie: 1, 'rice-bowl': 1, 'seared-salmon': 1, 'yaki-onigiri': 1, 'grass-latte': 1, 'seared-tuna-bowl': 1, chowder: 1, 'cream-taiyaki': 1 },
    pace: 1.1,
    stayMs: [16000, 26000],
    gift: [1, 3],
    lines: { arrive: 'what is this place?', order: 'surprise me', served: 'ooh', leave: 'see you around' },
    weight: 2,
    minLevel: 2,
    persona: {
      traits: { activity: 1.4, pace: 1.1, paceJitter: 0.2, wanderRange: 1e9, seatLikes: ['sunny', 'table'] },
      toy: 'Shiny button',
      activity: 'Exploring every corner',
      blurb: 'Endlessly curious. Always poking around somewhere new.',
    },
  },
];

/** The coats visitors wear. Every kind may wear any coat. Residents (orange, white, black) have theirs already. */
export interface Coat {
  id: string;
  fur: FurPalette;
}

export const COATS: Coat[] = [
  { id: 'grey', fur: { base: 0x8d949c, light: 0xaab1b8, dark: 0x636a72 } },
  { id: 'cream', fur: { base: 0xe8cf9f, light: 0xf3e2bd, dark: 0xc2a770 } },
  { id: 'brown', fur: { base: 0x8a5d3c, light: 0xa77753, dark: 0x5f3d26 } },
  { id: 'calico', fur: { base: 0xefe6d4, light: 0xfaf4e6, dark: 0xd9a066, pattern: 'calico' } },
  { id: 'tuxedo', fur: { base: 0x3a3a46, light: 0x55556a, dark: 0x24242c, cream: 0xf6ead3, eye: 0x7fc47a, pattern: 'tuxedo' } },
  { id: 'ginger', fur: { base: 0xd9822f, light: 0xeea35a, dark: 0xa15a1c } },
  { id: 'siamese', fur: { base: 0xefe3cb, light: 0xfff5e2, dark: 0x5c4033, cream: 0xfff8eb, eye: 0x4a82a8, pattern: 'siamese' } },
  { id: 'tortie', fur: { base: 0x4d382c, light: 0xd98943, dark: 0x2b1d16, cream: 0xf0cfa0, eye: 0xe6b84c, pattern: 'tortie' } },
];

/** The texture/animation id of a coat's atlas (a coat is built once and shared by every visitor wearing it). */
export const coatCatId = (coatId: string): string => `visitor-${coatId}`;

const kindById = new Map(VISITOR_KINDS.map((k) => [k.id, k]));

export function visitorKind(id: string): VisitorKind {
  const kind = kindById.get(id);
  if (!kind) throw new Error(`Unknown visitor kind "${id}"`);
  return kind;
}
