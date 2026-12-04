import { MENU } from './menu';

/**
 * How each menu item is made at the kitchen counter. Preparation is a short, gentle interaction, never a timer race:
 * a step is either `tap` (tap the station a few times) or `wait` (it happens by itself, then asks for the next tap).
 * Nothing can be got wrong, and nothing spoils.
 */
export type StationId = 'board' | 'pot' | 'kettle' | 'iron';

export type Sound = 'slice' | 'pour' | 'press';

export type Step =
  | { kind: 'tap'; /** What to do, shown on the station. */ prompt: string; taps: number; sound: Sound }
  | { kind: 'wait'; /** What is happening while it does. */ prompt: string; ms: number };

export interface Recipe {
  /** The menu item this makes. */
  item: string;
  /** The ingredients one dish uses up (ids from data/ingredients.ts). */
  uses: string[];
  station: StationId;
  steps: Step[];
}

export interface Station {
  id: StationId;
  name: string;
  /** What to say when it has nothing to do. */
  idle: string;
}

export const STATIONS: Station[] = [
  { id: 'board', name: 'Fish board', idle: 'ready to slice' },
  { id: 'pot', name: 'Milk pot', idle: 'ready to warm' },
  { id: 'kettle', name: 'Tea kettle', idle: 'ready to steep' },
  { id: 'iron', name: 'Taiyaki iron', idle: 'ready to bake' },
];

const slice = (taps: number): Step => ({ kind: 'tap', prompt: 'Tap to slice!', taps, sound: 'slice' });

export const RECIPES: Recipe[] = [
  { item: 'tuna', uses: ['tuna'], station: 'board', steps: [slice(4)] },
  { item: 'salmon', uses: ['salmon'], station: 'board', steps: [slice(5)] },
  { item: 'chicken', uses: ['chicken'], station: 'board', steps: [slice(4)] },
  {
    item: 'milk',
    uses: ['milk'],
    station: 'pot',
    steps: [
      { kind: 'tap', prompt: 'Tap to pour', taps: 1, sound: 'pour' },
      { kind: 'wait', prompt: 'Warming...', ms: 2500 },
      { kind: 'tap', prompt: 'Steaming! Tap to pour out', taps: 1, sound: 'pour' },
    ],
  },
  {
    item: 'tea',
    uses: ['catnip'],
    station: 'kettle',
    steps: [
      { kind: 'tap', prompt: 'Tap to add catnip', taps: 1, sound: 'slice' },
      { kind: 'wait', prompt: 'Steeping...', ms: 3000 },
      { kind: 'tap', prompt: 'Tap to pour', taps: 1, sound: 'pour' },
    ],
  },
  {
    item: 'taiyaki',
    uses: ['batter', 'tuna'],
    station: 'iron',
    steps: [
      { kind: 'tap', prompt: 'Tap to press the batter', taps: 1, sound: 'press' },
      { kind: 'wait', prompt: 'Baking...', ms: 2500 },
      { kind: 'tap', prompt: 'Tap to flip!', taps: 1, sound: 'press' },
      { kind: 'wait', prompt: 'Baking...', ms: 2000 },
      { kind: 'tap', prompt: 'Golden! Tap to take out', taps: 1, sound: 'press' },
    ],
  },
];

const byItem = new Map(RECIPES.map((r) => [r.item, r]));

export function recipeFor(item: string): Recipe {
  const r = byItem.get(item);
  if (!r) throw new Error(`No recipe for "${item}"`);
  return r;
}

/** Every menu item can be made. (Checked by a test, so a new menu item cannot be added without a recipe.) */
export const MENU_ITEMS_WITHOUT_RECIPE = MENU.filter((m) => !byItem.has(m.id)).map((m) => m.id);
