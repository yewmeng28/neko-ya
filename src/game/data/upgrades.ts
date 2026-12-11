/**
 * Things the player can buy with fish. Each is bought once, may need another first, and may need a café level.
 * An effect says what it changes; the systems that care (the pantry, the staff) read it, so a new upgrade is mostly
 * a new entry here.
 */
export type UpgradeEffect =
  | { type: 'pantry-cap'; /** Extra portions of each ingredient the shelves hold. */ bonus: number }
  | { type: 'training'; catId: string; /** Dish time is multiplied by this (below 1 is quicker). */ factor: number };

export interface Upgrade {
  id: string;
  name: string;
  /** What it does, in a few words. */
  blurb: string;
  cost: number;
  minLevel: number;
  requires?: string;
  effect: UpgradeEffect;
}

export const UPGRADES: Upgrade[] = [
  { id: 'shelves-1', name: 'Bigger shelves', blurb: 'hold 4 more of each', cost: 25, minLevel: 1, effect: { type: 'pantry-cap', bonus: 4 } },
  { id: 'train-yuki-1', name: "Yuki's barista course", blurb: 'she brews 25% quicker', cost: 30, minLevel: 1, effect: { type: 'training', catId: 'yuki', factor: 0.75 } },
  { id: 'shelves-2', name: 'Cold store', blurb: 'hold 4 more again', cost: 60, minLevel: 2, requires: 'shelves-1', effect: { type: 'pantry-cap', bonus: 4 } },
  { id: 'train-yuki-2', name: "Yuki's master class", blurb: 'quicker again', cost: 70, minLevel: 2, requires: 'train-yuki-1', effect: { type: 'training', catId: 'yuki', factor: 0.8 } },
  { id: 'train-mochi-1', name: "Mochi's charm school", blurb: 'visitors love his welcome even more', cost: 35, minLevel: 1, effect: { type: 'training', catId: 'mochi', factor: 0.75 } },
  { id: 'train-kuro-1', name: "Kuro's zoomie course", blurb: 'he delivers dishes quicker', cost: 40, minLevel: 2, effect: { type: 'training', catId: 'kuro', factor: 0.75 } },
];

const byId = new Map(UPGRADES.map((u) => [u.id, u]));

export function upgrade(id: string): Upgrade {
  const u = byId.get(id);
  if (!u) throw new Error(`Unknown upgrade "${id}"`);
  return u;
}
