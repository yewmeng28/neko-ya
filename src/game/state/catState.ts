import { catDef } from '../data/cats';
import { TUNING } from '../tuning';

/**
 * Cat state that outlives any one scene, so going from the café into the play screen and back keeps
 * everything as it was. Plain data: it does not depend on sprites (the GDD requires that a cat's
 * state survives its sprite being recreated). Phase 2 persists this to IndexedDB.
 */
export interface CatState {
  /** Where his feet are in the café, and which way he faces. */
  x: number;
  y: number;
  facing: 1 | -1;
  /** 0..1, drained by walking, restored by sleeping. */
  energy: number;
  /** 0..1, short-term: how comfortable he is with being petted right now. Not saved. */
  comfort: number;
  /** Long-term bond with the player, in friendship points (see systems/Friendship). Saved. */
  friendship: number;
  /** 0 = full, 1 = very hungry. Rises while the game is played, never while it is closed. Saved. */
  hunger: number;
  /** 0..1, never below a floor. Saved. */
  happiness: number;
}

const states = new Map<string, CatState>();

/** The state for a cat, created from `defaults` the first time it is asked for. */
export function getCatState(catId: string, defaults: Pick<CatState, 'x' | 'y' | 'energy'>): CatState {
  let s = states.get(catId);
  if (!s) {
    s = { facing: 1, comfort: 0, friendship: 0, hunger: 0.3, happiness: 0.7, ...defaults };
    states.set(catId, s);
  }
  return s;
}

/** The state for a cat defined in data/cats.ts, starting where its definition says (unless a save restored it). */
export function catStateFor(catId: string): CatState {
  const def = catDef(catId);
  return getCatState(catId, { x: def.start.x, y: def.start.y, energy: TUNING.autonomy.startEnergy });
}

/** Every cat's state, for saving. */
export function allCatStates(): [string, CatState][] {
  return [...states.entries()];
}

/** Replace one cat's state (used when loading a save). */
export function setCatState(catId: string, state: CatState): void {
  states.set(catId, state);
}

/** Forget everything (used by tests and, later, "reset game"). */
export function resetCatStates(): void {
  states.clear();
}
