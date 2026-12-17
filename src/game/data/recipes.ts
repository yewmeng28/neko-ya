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
export type Action = 'slice' | 'lay' | 'sear' | 'flip' | 'takeout' | 'pour' | 'add' | 'warm' | 'steep' | 'simmer' | 'whisk' | 'blend' | 'scoop' | 'press' | 'bake' | 'stir';

/** Optional window for a step that needs the player: if they do not act in time, repeat the previous step or restart the stage. */
export interface StepTimeout {
  ms: number;
  onExpire: 'repeat' | 'restart';
  message: string;
}

/** Which way a swipe goes ('side' is either left or right, 'vertical' is up or down, 'any' is every way). */
export type SwipeDir = 'up' | 'down' | 'left' | 'right' | 'side' | 'vertical' | 'any';

/** The ways a player acts on a station. Tapping is the simplest; the others use the finger more like a hand. */
export type InputKind = 'tap' | 'hold' | 'stir' | 'swipe';

/**
 * One step at a station. `tap`: tap it a few times. `hold`: press and keep pressing (time only counts while the finger is down).
 * `stir`: drag the finger round and round (`turns` full circles). `swipe`: flick the finger across (`count` times, in `dir`).
 * `wait`: it happens by itself. Every step can be repeated at leisure, and none of them can spoil a dish: only a `timeout`, on the
 * few steps that have one, makes the player do it again.
 */
export type Step =
  | { kind: 'tap'; /** What to do, shown on the station. */ prompt: string; taps: number; sound: Sound; action: Action; timeout?: StepTimeout }
  | { kind: 'hold'; prompt: string; /** How long to keep pressing, in total, in ms. */ ms: number; sound: Sound; action: Action; timeout?: StepTimeout }
  | { kind: 'stir'; prompt: string; /** How many full circles. */ turns: number; sound: Sound; action: Action; timeout?: StepTimeout }
  | { kind: 'swipe'; prompt: string; dir: SwipeDir; count: number; sound: Sound; action: Action; timeout?: StepTimeout }
  | { kind: 'wait'; /** What is happening while it does. */ prompt: string; ms: number; action: Action };

/** The kinds of step that need the player (everything but `wait`). */
export type InputStep = Exclude<Step, { kind: 'wait' }>;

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
const hold = (prompt: string, action: Action, ms: number, sound: Sound = 'pour', timeout?: StepTimeout): Step => (timeout ? { kind: 'hold', prompt, ms, sound, action, timeout } : { kind: 'hold', prompt, ms, sound, action });
const stir = (prompt: string, action: Action, turns: number, timeout?: StepTimeout): Step => (timeout ? { kind: 'stir', prompt, turns, sound: 'press', action, timeout } : { kind: 'stir', prompt, turns, sound: 'press', action });
const swipe = (prompt: string, action: Action, dir: SwipeDir, count = 1, sound: Sound = 'press', timeout?: StepTimeout): Step => (timeout ? { kind: 'swipe', prompt, dir, count, sound, action, timeout } : { kind: 'swipe', prompt, dir, count, sound, action });

/** Slicing on the board: raw dishes are tapped, the ones that go on to be cooked are cut with sweeps of the finger. */
const slice = (taps: number, prompt = 'Tap to slice!'): Stage => ({ station: 'board', steps: [tap(prompt, 'slice', 'slice', taps)] });
const cut = (count: number, prompt = 'Swipe up and down to slice!'): Stage => ({ station: 'board', steps: [swipe(prompt, 'slice', 'vertical', count, 'slice')] });

/** The grill: lay the meat on, sear it, flip it with a flick of the finger, and take it off. */
const sear: Stage = {
  station: 'grill',
  steps: [tap('Tap to lay it on the grill', 'lay', 'press'), wait('Searing...', 'sear', 3000), swipe('Sizzling! Swipe up to flip', 'flip', 'up'), wait('Searing...', 'sear', 2500), tap('Golden! Tap to take it off', 'takeout', 'press')],
};

/** Rice simmered in the pot. */
const rice: Stage = {
  station: 'pot',
  steps: [tap('Tap to add the rice', 'add', 'pour'), wait('Simmering...', 'simmer', 3000), tap('Fluffy! Tap to scoop it out', 'scoop', 'pour')],
};

export const RECIPES: Recipe[] = [
  // Food: sliced raw, or sliced and then seared.
  { item: 'tuna', uses: ['tuna'], stages: [slice(4)] },
  { item: 'salmon', uses: ['salmon'], stages: [slice(5)] },
  { item: 'chicken', uses: ['chicken'], stages: [slice(4)] },
  { item: 'seared-salmon', uses: ['salmon'], stages: [cut(3), sear] },
  { item: 'chicken-skewer', uses: ['chicken'], stages: [cut(3, 'Swipe up and down to cut it up'), sear] },
  // A combination: the rice is simmered in the pot, then the salmon is sliced to go on top.
  { item: 'rice-bowl', uses: ['salmon', 'rice'], stages: [rice, cut(3, 'Swipe up and down to slice the salmon')] },
  // The rice is simmered in the pot, formed up on the grill, and crisped: pot, then grill.
  { item: 'yaki-onigiri', uses: ['rice', 'tuna'], stages: [rice, sear] },
  // Chicken is cut on the board, then stirred through a simmering soup: board, then pot.
  {
    item: 'chicken-soup',
    uses: ['chicken', 'rice'],
    stages: [
      cut(3, 'Swipe up and down to cut the chicken'),
      { station: 'pot', steps: [tap('Tap to add the chicken', 'add', 'pour'), stir('Stir the soup in circles', 'stir', 1.5), wait('Simmering...', 'simmer', 3000), tap('Tap to ladle it out', 'scoop', 'pour')] },
    ],
  },
  // Three stations: rice in the pot, tuna sliced on the board, then seared on the grill.
  { item: 'seared-tuna-bowl', uses: ['tuna', 'rice'], stages: [rice, cut(3, 'Swipe up and down to slice the tuna'), sear] },
  // Three stations: salmon sliced, seared for a smoky edge, then stirred into a creamy chowder.
  {
    item: 'chowder',
    uses: ['salmon', 'milk'],
    stages: [
      cut(3, 'Swipe up and down to slice the salmon'),
      sear,
      {
        station: 'pot',
        steps: [tap('Tap to add the salmon', 'add', 'pour'), hold('Hold to pour in the milk', 'pour', 1000), stir('Stir the chowder in circles', 'stir', 2), wait('Simmering...', 'simmer', 3000), tap('Tap to ladle it out', 'scoop', 'pour')],
      },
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
          hold('Hold to pour the milk', 'pour', 900),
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
      { station: 'pot', steps: [tap('Tap to add the milk', 'pour', 'pour'), stir('Stir in circles to whisk', 'whisk', 2), tap('Frothy! Tap to pour out', 'pour', 'pour')] },
    ],
  },
  {
    item: 'broth',
    uses: ['salmon'],
    stages: [{ station: 'pot', steps: [tap('Tap to add the salmon', 'add', 'pour'), stir('Stir the broth in circles', 'stir', 1), wait('Simmering...', 'simmer', 3500), tap('Tap to ladle it out', 'scoop', 'pour')] }],
  },
  {
    item: 'smoothie',
    uses: ['catgrass', 'milk'],
    stages: [{ station: 'mixer', steps: [tap('Tap to add the cat-grass', 'add', 'slice'), hold('Hold to pour in the milk', 'pour', 800), stir('Stir in circles to blend!', 'blend', 2), tap('Smooth! Tap to pour out', 'pour', 'pour')] }],
  },
  // Two stations: blended green in the mixer, then warmed and frothed in the pot: mixer, then pot.
  {
    item: 'grass-latte',
    uses: ['catgrass', 'milk'],
    stages: [
      { station: 'mixer', steps: [tap('Tap to add the cat-grass', 'add', 'slice'), hold('Hold to pour in the milk', 'pour', 800), stir('Stir in circles to blend!', 'blend', 2), tap('Tap to pour out', 'pour', 'pour')] },
      { station: 'pot', steps: [tap('Tap to pour it in', 'pour', 'pour'), wait('Warming...', 'warm', 2000), stir('Stir in circles to froth', 'whisk', 1.5), tap('Frothy! Tap to pour out', 'pour', 'pour')] },
    ],
  },
  // Snacks: baked.
  {
    item: 'taiyaki',
    uses: ['batter', 'tuna'],
    stages: [
      {
        station: 'iron',
        steps: [
          hold('Hold to press the batter', 'press', 700, 'press'),
          wait('Baking...', 'bake', 2500),
          swipe('Swipe up to flip!', 'flip', 'up', 1, 'press', { ms: 3500, onExpire: 'restart', message: 'Taiyaki burnt! Starting fresh.' }),
          wait('Baking...', 'bake', 2000),
          tap('Golden! Tap to take out', 'takeout', 'press', 1, { ms: 3500, onExpire: 'restart', message: 'Taiyaki over-baked! Starting fresh.' }),
        ],
      },
    ],
  },
  // Two stations: a custard is poured and stirred in the pot, then baked inside the taiyaki: pot, then iron.
  {
    item: 'cream-taiyaki',
    uses: ['milk', 'batter'],
    stages: [
      { station: 'pot', steps: [hold('Hold to pour the milk', 'pour', 1000), stir('Stir the custard in circles', 'stir', 1.5), tap('Tap to scoop it out', 'scoop', 'pour')] },
      {
        station: 'iron',
        steps: [
          hold('Hold to press the batter', 'press', 700, 'press'),
          wait('Baking...', 'bake', 2500),
          swipe('Swipe up to flip!', 'flip', 'up', 1, 'press', { ms: 3500, onExpire: 'restart', message: 'Taiyaki burnt! Starting fresh.' }),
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
