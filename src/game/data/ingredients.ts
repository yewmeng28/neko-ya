/**
 * What the kitchen cooks with. Each dish uses one or two portions (see `uses` in data/recipes.ts); restocking buys a
 * handful of portions for a few fish. Everything here is something a cat can safely eat.
 */
export interface Ingredient {
  id: string;
  name: string;
  /** Fish a restock costs, and how many portions it brings. */
  price: number;
  portions: number;
  /** How many portions the café starts with. */
  start: number;
}

export const INGREDIENTS: Ingredient[] = [
  { id: 'tuna', name: 'Tuna', price: 3, portions: 4, start: 4 },
  { id: 'salmon', name: 'Salmon', price: 4, portions: 4, start: 4 },
  { id: 'chicken', name: 'Chicken', price: 3, portions: 4, start: 4 },
  { id: 'milk', name: 'Lactose-free milk', price: 2, portions: 4, start: 4 },
  { id: 'catnip', name: 'Catnip leaves', price: 2, portions: 4, start: 4 },
  { id: 'batter', name: 'Taiyaki batter', price: 2, portions: 4, start: 4 },
  { id: 'rice', name: 'Rice', price: 2, portions: 4, start: 4 },
  { id: 'catgrass', name: 'Cat-grass', price: 3, portions: 4, start: 4 },
];

const byId = new Map(INGREDIENTS.map((i) => [i.id, i]));

export function ingredient(id: string): Ingredient {
  const i = byId.get(id);
  if (!i) throw new Error(`Unknown ingredient "${id}"`);
  return i;
}

/** The starting pantry. */
export const startingStock = (): Record<string, number> => Object.fromEntries(INGREDIENTS.map((i) => [i.id, i.start]));

/** The most of one ingredient the shelves hold, before any upgrade. */
export const BASE_STOCK_CAP = 8;
