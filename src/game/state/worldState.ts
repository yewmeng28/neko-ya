/**
 * State of the café itself, shared across scenes and saved with the cats (see save/). Plain data.
 */
import { resetEconomy } from './economyState';
import { resetRoom } from './roomState';
import { resetRegulars } from './regularsState';
import { resetWardrobe } from './wardrobeState';

export interface Bowls {
  /** How full each bowl is, 0 (empty) to 1 (full). Cats eat and drink from them; the player refills them for free. */
  food: number;
  water: number;
}

export const FULL_BOWLS: Bowls = { food: 1, water: 1 };

const bowls: Bowls = { ...FULL_BOWLS };

export function getBowls(): Bowls {
  return bowls;
}

export function setBowls(b: Bowls): void {
  bowls.food = b.food;
  bowls.water = b.water;
}

/** Back to a freshly-filled café (tests, and a future "reset game"). */
export function resetWorldState(): void {
  setBowls(FULL_BOWLS);
  resetEconomy();
  resetRoom();
  resetRegulars();
  resetWardrobe();
}
