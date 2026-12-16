/**
 * Things the player can buy with fish. Each is bought once, may need another first, and may need a café level.
 * An effect says what it changes; the systems that care (the pantry, the staff) read it, so a new upgrade is mostly
 * a new entry here.
 */
export type UpgradeEffect =
  | { type: 'pantry-cap'; /** Extra portions of each ingredient the shelves hold. */ bonus: number }
  | { type: 'training'; catId: string; /** Dish time is multiplied by this (below 1 is quicker). */ factor: number }
  /** The café grows: it gains furniture spots (slots in data/cafeLayout.ts with this upgrade's id), and room for more guests and residents. */
  | { type: 'expansion'; visitors: number; residents: number };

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
  // Expansions: more room for cats (bought from the café's "expand" screen, not the pantry).
  { id: 'expand-nook', name: 'Annex room', blurb: 'a second room beside the café, with six spots for furniture; room for 1 more guest and 1 more resident', cost: 80, minLevel: 2, effect: { type: 'expansion', visitors: 1, residents: 1 } },
  { id: 'expand-terrace', name: 'Terrace corner', blurb: 'three more spots in the annex; room for 1 more guest and 1 more resident', cost: 160, minLevel: 3, requires: 'expand-nook', effect: { type: 'expansion', visitors: 1, residents: 1 } },
];

const byId = new Map(UPGRADES.map((u) => [u.id, u]));

export function upgrade(id: string): Upgrade {
  const u = byId.get(id);
  if (!u) throw new Error(`Unknown upgrade "${id}"`);
  return u;
}
