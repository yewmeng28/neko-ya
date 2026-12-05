import { Wardrobe, type WardrobeState } from '../systems/Wardrobe';

/**
 * What the staff have to wear and who has it on, kept outside any scene and saved with the rest of the world. Cats read what
 * they wear from here every frame, so changing it in the wardrobe shows at once.
 */
export const wardrobe = new Wardrobe();

/** Replace everything with a saved state (loading a save). */
export function setWardrobe(state: WardrobeState): void {
  wardrobe.load(state);
}

/** Nothing owned or worn (tests, and a future "reset game"). */
export function resetWardrobe(): void {
  wardrobe.load({ owned: [], worn: {} });
}
