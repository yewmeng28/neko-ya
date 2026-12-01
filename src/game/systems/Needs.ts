import type { NeedsConfig } from '../tuning';

/** A cat's day-to-day needs. 0..1; hunger 0 = full, 1 = very hungry. Pure functions. */
export interface Needs {
  hunger: number;
  happiness: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Time passing while the game is being played: he gets a little hungrier, and a little less happy if left alone. */
export function tickNeeds(n: Needs, dtMs: number, cfg: NeedsConfig): Needs {
  const s = dtMs / 1000;
  return {
    hunger: clamp01(n.hunger + cfg.hungerPerSec * s),
    // Never below the floor: neglect makes him a little sad, not miserable. (If he is already below it, he stays.)
    happiness: n.happiness > cfg.happinessFloor ? Math.max(cfg.happinessFloor, n.happiness - cfg.happinessDecayPerSec * s) : n.happiness,
  };
}

/** Petting he enjoys makes him happier. */
export function afterPetting(n: Needs, intensity: number, dtMs: number, cfg: NeedsConfig): Needs {
  return { hunger: n.hunger, happiness: clamp01(n.happiness + cfg.pettingHappinessPerSec * intensity * (dtMs / 1000)) };
}

export const afterMeal = (n: Needs, cfg: NeedsConfig): Needs => ({ hunger: clamp01(n.hunger - cfg.eatRelief), happiness: n.happiness });

export const afterDrink = (n: Needs, cfg: NeedsConfig): Needs => ({ hunger: n.hunger, happiness: clamp01(n.happiness + cfg.drinkHappiness) });

/** A pounce: he is happier, and a little hungrier for the exercise. */
export const afterPlay = (n: Needs, happinessGain: number, hungerGain: number): Needs => ({
  hunger: clamp01(n.hunger + hungerGain),
  happiness: clamp01(n.happiness + happinessGain),
});

export const afterTreat = (n: Needs, cfg: NeedsConfig): Needs => ({
  hunger: clamp01(n.hunger - cfg.treatRelief),
  happiness: clamp01(n.happiness + cfg.treatHappiness),
});

/**
 * How keen he is to wander, from hunger: exactly 1.0 at the usual starting hunger (0.3), livelier when full
 * (1.18x) and much less so when very hungry (0.58x). A mood effect, never an obligation.
 */
export const NEUTRAL_HUNGER = 0.3;
export const activityFactor = (hunger: number): number => Math.round((1.18 - 0.6 * clamp01(hunger)) * 1e6) / 1e6;

/** How readily a cat warms up to petting, from happiness: 0.8x when glum, 1.2x when happy, 1.0x in between. */
export const comfortFactor = (happiness: number): number => 0.8 + 0.4 * clamp01(happiness);

/** From about `hungryAt` a cat starts looking for food. Returns 0..1: 0 when not hungry, 1 when very hungry. */
export function foodDrive(hunger: number, cfg: NeedsConfig): number {
  const from = cfg.hungryAt - 0.15;
  return clamp01((hunger - from) / 0.45);
}
