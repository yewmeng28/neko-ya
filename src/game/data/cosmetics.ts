/**
 * Dressing up the staff: hats and things to wear round the neck, bought with fish. Purely for looks (and for the fun of a
 * barista in a cap). Each is a small pixel sprite (art/cosmeticArt.ts) that follows the cat's head from frame to frame.
 */
export type CosmeticSlot = 'hat' | 'neck';

export interface Cosmetic {
  id: string;
  name: string;
  slot: CosmeticSlot;
  price: number;
  minLevel: number;
  /** The texture key of its sprite. */
  texture: string;
}

export const COSMETICS: Cosmetic[] = [
  { id: 'barista-cap', name: 'Barista cap', slot: 'hat', price: 15, minLevel: 1, texture: 'c-barista-cap' },
  { id: 'chef-hat', name: 'Chef hat', slot: 'hat', price: 25, minLevel: 1, texture: 'c-chef-hat' },
  { id: 'party-hat', name: 'Party hat', slot: 'hat', price: 20, minLevel: 2, texture: 'c-party-hat' },
  { id: 'apron', name: 'Apron', slot: 'neck', price: 20, minLevel: 1, texture: 'c-apron' },
  { id: 'bandana', name: 'Bandana', slot: 'neck', price: 12, minLevel: 1, texture: 'c-bandana' },
  { id: 'bow-tie', name: 'Bow tie', slot: 'neck', price: 10, minLevel: 1, texture: 'c-bow-tie' },
];

const byId = new Map(COSMETICS.map((c) => [c.id, c]));

export const cosmetic = (id: string): Cosmetic | undefined => byId.get(id);
