import { MENU } from './menu';

/**
 * How each menu item is made at the kitchen counter. Food, drinks and snacks are prepared differently, each with its own
 * tools: food is sliced on the board and seared on the grill; drinks are warmed in the pot, steeped in the kettle or blended
 * in the mixer; snacks are baked in the iron. A dish can be a combination: it passes through several stations in turn
 * (a salmon rice bowl is simmered in the pot, then sliced on the board).
 *
 * Preparation is a short, gentle interaction, never a timer race: a step is either `tap` (tap the station a few times) or
 * `wait` (it happens by itself, then asks for the next tap). Nothing can be got wrong, and nothing spoils.
 */
export type StationId = 'board' | 'grill' | 'pot' | 'kettle' | 'mixer' | 'iron';

export type Sound = 'slice' | 'pour' | 'press';

/** What the player is doing (or the station is doing) in a step: this is what the kitchen animates. */
export type Action = 'slice' | 'lay' | 'sear' | 'flip' | 'takeout' | 'pour' | 'add' | 'warm' | 'steep' | 'simmer' | 'whisk' | 'blend' | 'scoop' | 'press' | 'bake';

/** Optional window for a tap step: if the player does not tap in time, repeat the previous step or restart the stage. */
export interface StepTimeout {
  ms: number;
  onExpire: 'repeat' | 'restart';
  message: string;
}

export type Step =
  | { kind: 'tap'; /** What to do, shown on the station. */ prompt: string; taps: number; sound: Sound; action: Action; timeout?: StepTimeout }
  | { kind: 'wait'; /** What is happening while it does. */ prompt: string; ms: number; action: Action };

/** One station's part in making a dish. */
export interface Stage {
  station: StationId;
  steps: Step[];
}

export interface Recipe {
  /** The menu item this makes. */
  item: string;
  /** The ingredients one dish uses up (ids from data/ingredients.ts), all taken when the first stage starts. */
  uses: string[];
  /** The stations it passes through, in order. */
  stages: Stage[];
}

export interface Station {
  id: StationId;
  name: string;
  /** What to say when it has nothing to do. */
  idle: string;
  /** What kind of dish it is for. */
  kind: 'food' | 'drink' | 'snack';
}

export const STATIONS: Station[] = [
  { id: 'board', name: 'Cutting board', idle: 'ready to slice', kind: 'food' },
  { id: 'grill', name: 'Grill', idle: 'ready to sear', kind: 'food' },
  { id: 'pot', name: 'Saucepot', idle: 'ready to warm', kind: 'drink' },
  { id: 'kettle', name: 'Tea kettle', idle: 'ready to steep', kind: 'drink' },
  { id: 'mixer', name: 'Mixer', idle: 'ready to blend', kind: 'drink' },
  { id: 'iron', name: 'Taiyaki iron', idle: 'ready to bake', kind: 'snack' },
];

const tap = (prompt: string, action: Action, sound: Sound, taps = 1, timeout?: StepTimeout): Step => (timeout ? { kind: 'tap', prompt, taps, sound, action, timeout } : { kind: 'tap', prompt, taps, sound, action });
const wait = (prompt: string, action: Action, ms: number): Step => ({ kind: 'wait', prompt, ms, action });

const slice = (taps: number, prompt = 'Tap to slice!'): Stage => ({ station: 'board', steps: [tap(prompt, 'slice', 'slice', taps)] });
const sear: Stage = {
  station: 'grill',
  steps: [tap('Tap to lay it on the grill', 'lay', 'press'), wait('Searing...', 'sear', 3000), tap('Sizzling! Tap to flip', 'flip', 'press'), wait('Searing...', 'sear', 2500), tap('Golden! Tap to take it off', 'takeout', 'press')],
};

export const RECIPES: Recipe[] = [
  // Food: sliced raw, or sliced and then seared.
  { item: 'tuna', uses: ['tuna'], stages: [slice(4)] },
  { item: 'salmon', uses: ['salmon'], stages: [slice(5)] },
  { item: 'chicken', uses: ['chicken'], stages: [slice(4)] },
  { item: 'seared-salmon', uses: ['salmon'], stages: [slice(3), sear] },
  { item: 'chicken-skewer', uses: ['chicken'], stages: [slice(3, 'Tap to cut it up'), sear] },
  {
    // A combination: the rice is simmered in the pot, then the salmon is sliced to go on top.
    item: 'rice-bowl',
    uses: ['salmon', 'rice'],
    stages: [
      { station: 'pot', steps: [tap('Tap to add the rice', 'add', 'pour'), wait('Simmering...', 'simmer', 3000), tap('Fluffy! Tap to scoop it out', 'scoop', 'pour')] },
      slice(3, 'Tap to slice the salmon on top'),
    ],
  },
  // Drinks: warmed, steeped, whisked or blended.
  {
    item: 'milk',
    uses: ['milk'],
    stages: [
      {
        station: 'pot',
        steps: [
          tap('Tap to pour', 'pour', 'pour'),
          wait('Warming...', 'warm', 2500),
          tap('Steaming! Tap to pour out', 'pour', 'pour', 1, { ms: 4500, onExpire: 'repeat', message: 'Milk cooled down — warming again!' }),
        ],
      },
    ],
  },
  {
    item: 'tea',
    uses: ['catnip'],
    stages: [{ station: 'kettle', steps: [tap('Tap to add catnip', 'add', 'slice'), wait('Steeping...', 'steep', 3000), tap('Tap to pour', 'pour', 'pour')] }],
  },
  {
    // A combination: tea is steeped, then milk is whisked into it in the pot.
    item: 'milk-tea',
    uses: ['catnip', 'milk'],
    stages: [
      { station: 'kettle', steps: [tap('Tap to add catnip', 'add', 'slice'), wait('Steeping...', 'steep', 2500), tap('Tap to pour', 'pour', 'pour')] },
      { station: 'pot', steps: [tap('Tap to add the milk', 'pour', 'pour'), tap('Tap to whisk', 'whisk', 'press', 3), tap('Frothy! Tap to pour out', 'pour', 'pour')] },
    ],
  },
  {
    item: 'broth',
    uses: ['salmon'],
    stages: [{ station: 'pot', steps: [tap('Tap to add the salmon', 'add', 'pour'), wait('Simmering...', 'simmer', 3500), tap('Tap to ladle it out', 'scoop', 'pour')] }],
  },
  {
    item: 'smoothie',
    uses: ['catgrass', 'milk'],
    stages: [{ station: 'mixer', steps: [tap('Tap to add the cat-grass', 'add', 'slice'), tap('Tap to add milk', 'pour', 'pour'), tap('Tap to blend!', 'blend', 'press', 3), tap('Smooth! Tap to pour out', 'pour', 'pour')] }],
  },
  // Snacks: baked.
  {
    item: 'taiyaki',
    uses: ['batter', 'tuna'],
    stages: [
      {
        station: 'iron',
        steps: [
          tap('Tap to press the batter', 'press', 'press'),
          wait('Baking...', 'bake', 2500),
          tap('Tap to flip!', 'flip', 'press', 1, { ms: 3500, onExpire: 'restart', message: 'Taiyaki burnt! Starting fresh.' }),
          wait('Baking...', 'bake', 2000),
          tap('Golden! Tap to take out', 'takeout', 'press', 1, { ms: 3500, onExpire: 'restart', message: 'Taiyaki over-baked! Starting fresh.' }),
        ],
      },
    ],
  },
];

const byItem = new Map(RECIPES.map((r) => [r.item, r]));

export function recipeFor(item: string): Recipe {
  const r = byItem.get(item);
  if (!r) throw new Error(`No recipe for "${item}"`);
  return r;
}

/** The station a dish is made at in a given stage. */
export const stationOf = (item: string, stage: number): StationId => recipeFor(item).stages[stage].station;

/** The ingredient a dish's first stage and last stage touch, and every station a dish visits (in order). */
export const stationsOf = (item: string): StationId[] => recipeFor(item).stages.map((s) => s.station);

/** Every menu item can be made. (Checked by a test, so a new menu item cannot be added without a recipe.) */
export const MENU_ITEMS_WITHOUT_RECIPE = MENU.filter((m) => !byItem.has(m.id)).map((m) => m.id);
