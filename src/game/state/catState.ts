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
  /** 0..1, short-term: how comfortable he is with being petted right now. */
  comfort: number;
}

const states = new Map<string, CatState>();

/** The state for a cat, created from `defaults` the first time it is asked for. */
export function getCatState(catId: string, defaults: Pick<CatState, 'x' | 'y' | 'energy'>): CatState {
  let s = states.get(catId);
  if (!s) {
    s = { facing: 1, comfort: 0, ...defaults };
    states.set(catId, s);
  }
  return s;
}

/** Forget everything (used by tests and, later, "reset game"). */
export function resetCatStates(): void {
  states.clear();
}
