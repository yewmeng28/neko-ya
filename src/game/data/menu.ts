/**
 * The café's menu. Everything on it is cat-safe: nothing a cat shouldn't eat is ever served. Food, drinks and snacks are
 * prepared differently (see data/recipes.ts), and dishes unlock as the café grows.
 */
export type MenuCategory = 'food' | 'drink' | 'snack';

export interface MenuItem {
  id: string;
  name: string;
  category: MenuCategory;
  /** The café level at which it goes on the menu (visitors only order what is on it). */
  minLevel: number;
}

export const MENU: MenuItem[] = [
  { id: 'tuna', name: 'Tuna Tartare', category: 'food', minLevel: 1 },
  { id: 'salmon', name: 'Salmon Bites', category: 'food', minLevel: 1 },
  { id: 'chicken', name: 'Chicken Morsels', category: 'food', minLevel: 1 },
  { id: 'milk', name: 'Warm Milk', category: 'drink', minLevel: 1 },
  { id: 'tea', name: 'Catnip Tea', category: 'drink', minLevel: 1 },
  { id: 'taiyaki', name: 'Fish Taiyaki', category: 'snack', minLevel: 1 },
  { id: 'seared-salmon', name: 'Seared Salmon', category: 'food', minLevel: 2 },
  { id: 'chicken-skewer', name: 'Chicken Skewer', category: 'food', minLevel: 2 },
  { id: 'milk-tea', name: 'Catnip Milk Tea', category: 'drink', minLevel: 2 },
  { id: 'broth', name: 'Salmon Broth', category: 'drink', minLevel: 3 },
  { id: 'rice-bowl', name: 'Salmon Rice Bowl', category: 'food', minLevel: 3 },
  { id: 'smoothie', name: 'Cat-grass Smoothie', category: 'drink', minLevel: 3 },
  { id: 'yaki-onigiri', name: 'Grilled Rice Ball', category: 'food', minLevel: 2 },
  { id: 'chicken-soup', name: 'Chicken Soup', category: 'food', minLevel: 3 },
  { id: 'grass-latte', name: 'Cat-grass Latte', category: 'drink', minLevel: 3 },
  { id: 'cream-taiyaki', name: 'Custard Taiyaki', category: 'snack', minLevel: 4 },
  { id: 'seared-tuna-bowl', name: 'Seared Tuna Bowl', category: 'food', minLevel: 4 },
  { id: 'chowder', name: 'Smoky Salmon Chowder', category: 'food', minLevel: 5 },
];

const byId = new Map(MENU.map((m) => [m.id, m]));

export function menuItem(id: string): MenuItem {
  const item = byId.get(id);
  if (!item) throw new Error(`Unknown menu item "${id}"`);
  return item;
}

/** What is on the menu at a café level. */
export const menuAt = (level: number): MenuItem[] => MENU.filter((m) => m.minLevel <= level);
