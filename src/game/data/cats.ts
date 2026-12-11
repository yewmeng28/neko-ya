import type { FurPalette } from '../art/furPalette';
import { MOCHI_START, type SeatTag } from './cafeLayout';

/**
 * Per-cat behaviour traits. Personalities differ by numbers, not by separate code, so a new cat is mostly data.
 */
export interface CatTraits {
  /** Chance per second of rolling over once he is comfortable enough. */
  rollChancePerSec: number;
  /** Multiplier on how quickly comfort builds. A shy cat warms up slowly. */
  comfortGain: number;
  /** How keen he is to wander about (multiplies the walking weight). */
  activity: number;
  /** How readily he dozes off (multiplies the sleeping weight). */
  sleepiness: number;
  /** 0..1: how shy he is with someone he does not trust yet. Shy cats back away from a touch, warm up slowly and avoid belly rubs until they trust you. Fades as trust grows. */
  shyness: number;
  /** Extra comfort from long, slow strokes (0 = none). Affectionate cats love being stroked. */
  affection: number;
  /** Chance per second, while being petted, of running off to play. */
  mischief: number;
  /** Chance per second of grabbing a finger that touches his paws when he is on his back. */
  grab: number;
  /** Comfort needed before he may roll over (a low number makes him roll over unexpectedly). */
  rollComfort: number;
  /** Trust (0..1) needed before he may roll over at all. */
  rollMinTrust: number;
  /** Does a slow, trusting blink once he is comfortable with you. */
  slowBlink: boolean;
  /** Walking speed relative to the standard pace (1 = standard): a brisk cat 1.5, an unhurried one 0.65. */
  pace: number;
  /** How much each walk's speed varies from his usual, 0..1 (0.2 = a walk may be 20% quicker or slower). */
  paceJitter: number;
  /** The furthest he will set off on one walk, in px. Homebodies stroll; explorers cross the whole café. */
  wanderRange: number;
  /** 0..1: how often a walk is a short one around his favourite spot (his start) rather than anywhere. */
  homePull: number;
  /** Multiplies how long he sits between things: a restless cat sits briefly (0.6), a placid one long (1.5). */
  sitScale: number;
  /** The seat qualities he likes, best first: he is drawn to a free seat that has them, and settles there to nap or watch. */
  seatLikes: SeatTag[];
}

/** Traits that change nothing: a baseline for tests and for building a new cat's traits from. */
export const NEUTRAL_TRAITS: CatTraits = {
  rollChancePerSec: 0.2,
  comfortGain: 1,
  activity: 1,
  sleepiness: 1,
  shyness: 0,
  affection: 0,
  mischief: 0,
  grab: 0,
  rollComfort: 0.6,
  rollMinTrust: 0,
  slowBlink: false,
  pace: 1,
  paceJitter: 0,
  wanderRange: 1e9,
  homePull: 0,
  sitScale: 1,
  seatLikes: [],
};

/** Everything the game knows about one cat. Add an entry to CATS to add a cat. */
export interface CatDef {
  id: string;
  name: string;
  /** One line shown on the profile panel. */
  personality: string;
  fur: FurPalette;
  traits: CatTraits;
  favourite: { treat: string; toy: string; activity: string };
  /** Where he starts in the café (and where he returns if a saved position is no longer valid). */
  start: { x: number; y: number };
}

export const CATS: CatDef[] = [
  {
    id: 'mochi',
    name: 'Mochi',
    personality: 'Playful and affectionate. Loves belly rubs.',
    fur: { base: 0xe39a4a, light: 0xf0b46c, dark: 0xb86a2e }, // orange tabby
    // Rolls over a lot, restless, naps now and then.
    // Loves long strokes, and sometimes grabs a finger in play.
    traits: { ...NEUTRAL_TRAITS, rollChancePerSec: 0.6, activity: 1.3, sleepiness: 0.8, affection: 0.35, grab: 0.25, pace: 1, paceJitter: 0.15, wanderRange: 190, homePull: 0.3, sitScale: 1, seatLikes: ['soft', 'table'] },
    favourite: { treat: 'Tuna', toy: 'Feather wand', activity: 'Chasing feather toys' },
    start: MOCHI_START, // on the rug
  },
  {
    id: 'yuki',
    name: 'Yuki',
    personality: 'Calm and a little shy. Warms up slowly.',
    // White with blue-grey markings and blue eyes; her chest is the brightest white.
    fur: { base: 0xe9e4dc, light: 0xfaf8f4, dark: 0x9db0c4, cream: 0xffffff, eye: 0x4a6a8a },
    // Slow to trust, rarely rolls over, naps a lot, wanders little.
    // Backs away from strangers, needs about two hearts of trust before she rolls over, and slow-blinks at you once she is comfortable.
    traits: { ...NEUTRAL_TRAITS, rollChancePerSec: 0.1, comfortGain: 0.6, activity: 0.55, sleepiness: 1.5, shyness: 0.7, rollComfort: 0.75, rollMinTrust: 0.4, slowBlink: true, pace: 0.65, paceJitter: 0.1, wanderRange: 110, homePull: 0.65, sitScale: 1.5, seatLikes: ['sunny', 'quiet', 'enclosed', 'soft'] },
    favourite: { treat: 'Salmon', toy: 'Soft mouse', activity: 'Sleeping near windows' },
    start: { x: 90, y: 312 }, // by the left window
  },
  {
    id: 'kuro',
    name: 'Kuro',
    personality: 'Curious and mischievous. Full of surprises.',
    // Black, with a darker outline and bright amber eyes so his face still reads.
    fur: { base: 0x3b3538, light: 0x5a5154, dark: 0x2a2528, cream: 0x544a4d, eye: 0xf2c14e, outline: 0x120e10, pattern: 'solid' },
    // Restless and curious, quick to relax, rarely sleeps.
    // Flops over unexpectedly (even when barely comfortable), grabs fingers, and keeps interrupting to play.
    traits: { ...NEUTRAL_TRAITS, rollChancePerSec: 0.3, comfortGain: 1.1, activity: 1.6, sleepiness: 0.5, mischief: 0.12, grab: 0.8, rollComfort: 0.3, pace: 1.5, paceJitter: 0.25, wanderRange: 1e9, homePull: 0, sitScale: 0.6, seatLikes: ['high', 'premium', 'sunny'] },
    favourite: { treat: 'Chicken', toy: 'Bottle cap', activity: 'Exploring shelves' },
    start: { x: 268, y: 330 }, // near the counter
  },
];

const byId = new Map(CATS.map((c) => [c.id, c]));

/** How many cats the café began with: Mochi, Yuki and Kuro. Cats after these were adopted. */
export const FOUNDING_CATS = CATS.length;

/** Add a cat the café has adopted. Ignores one that is already there. */
export function registerCat(def: CatDef): void {
  if (byId.has(def.id)) return;
  CATS.push(def);
  byId.set(def.id, def);
}

/** Remove every adopted cat, leaving the founding three (tests, and a future "reset game"). */
export function resetAdoptedCats(): void {
  for (const c of CATS.splice(FOUNDING_CATS)) byId.delete(c.id);
}

/** Was this cat adopted (rather than one the café began with)? */
export const isAdopted = (id: string): boolean => CATS.findIndex((c) => c.id === id) >= FOUNDING_CATS;

/** The definition for a cat. Throws for an unknown id: that is always a bug, not something to limp past. */
export function catDef(id: string): CatDef {
  const def = byId.get(id);
  if (!def) throw new Error(`Unknown cat "${id}"`);
  return def;
}

export const traitsFor = (catId: string): CatTraits => catDef(catId).traits;
