import { registerCat, resetAdoptedCats } from '../data/cats';
import { Regulars, defFromAdopted, freshRegulars, type RegularsState } from '../systems/Regulars';

/**
 * The visitors the café knows by name, and the cats it has adopted, kept outside any scene and saved with the rest of the world.
 * Adopted cats are registered as ordinary cats (data/cats.ts), so the whole game treats them like Mochi, Yuki and Kuro.
 */
export const regulars = new Regulars();

/** Replace everything with a saved state (loading a save). The adopted cats become residents again. */
export function setRegulars(state: RegularsState): void {
  resetAdoptedCats();
  regulars.state = { regulars: state.regulars.map((r) => ({ ...r })), adopted: state.adopted.map((a) => ({ ...a })) };
  for (const a of regulars.state.adopted) registerCat(defFromAdopted(a));
}

/** Nobody known, nobody adopted (tests, and a future "reset game"). */
export function resetRegulars(): void {
  setRegulars(freshRegulars());
}
