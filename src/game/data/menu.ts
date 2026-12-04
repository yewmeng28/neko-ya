/**
 * The café's menu: six cat-safe items to begin with. Anything a cat shouldn't eat is never here.
 * Recipes (what the kitchen does to make each one) arrive with the kitchen screen in Phase 4.
 */
export type MenuCategory = 'food' | 'drink' | 'snack';

export interface MenuItem {
  id: string;
  name: string;
  category: MenuCategory;
  /** A short thought-bubble word, drawn over a visitor's head until recipe icons exist. */
  glyph: string;
}

export const MENU: MenuItem[] = [
  { id: 'tuna', name: 'Tuna Tartare', category: 'food', glyph: 'tuna' },
  { id: 'salmon', name: 'Salmon Bites', category: 'food', glyph: 'salmon' },
  { id: 'chicken', name: 'Chicken Morsels', category: 'food', glyph: 'chicken' },
  { id: 'milk', name: 'Warm Milk', category: 'drink', glyph: 'milk' },
  { id: 'tea', name: 'Catnip Tea', category: 'drink', glyph: 'tea' },
  { id: 'taiyaki', name: 'Fish Taiyaki', category: 'snack', glyph: 'taiyaki' },
];

const byId = new Map(MENU.map((m) => [m.id, m]));

export function menuItem(id: string): MenuItem {
  const item = byId.get(id);
  if (!item) throw new Error(`Unknown menu item "${id}"`);
  return item;
}
