/**
 * Per-cat behaviour traits. Data-driven so Yuki and Kuro (Phase 2) only need entries here.
 * Personalities differ by numbers, not by separate code.
 */
export interface CatTraits {
  /** Chance per second of rolling over once he is comfortable enough. Mochi rolls often. */
  rollChancePerSec: number;
  /** Multiplier on how quickly comfort builds. */
  comfortGain: number;
  /** How keen he is to wander about (multiplies the walking weight). Playful cats are high. */
  activity: number;
  /** How readily he dozes off (multiplies the sleeping weight). */
  sleepiness: number;
}

export const CAT_TRAITS: Record<string, CatTraits> = {
  // Playful and affectionate: rolls over a lot, restless, naps now and then.
  mochi: { rollChancePerSec: 0.6, comfortGain: 1, activity: 1.3, sleepiness: 0.8 },
};

export const DEFAULT_TRAITS: CatTraits = { rollChancePerSec: 0.2, comfortGain: 1, activity: 1, sleepiness: 1 };

export const traitsFor = (catId: string): CatTraits => CAT_TRAITS[catId] ?? DEFAULT_TRAITS;
