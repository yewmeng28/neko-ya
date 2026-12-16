import { FIXED_OBSTACLES, OBSTACLES } from '../data/cafeLayout';
import { Room, defaultRoom, type RoomState } from '../systems/Room';
import { economy } from './economyState';

/**
 * The café's furniture, kept outside any scene and saved with the rest of the world (see save/). Placing or lifting a piece
 * also updates the floor the cats walk around: OBSTACLES is shared with their AI, so it is changed in place.
 */
export const room = new Room();
room.bindExpansions(() => economy.expansions); // spots from expansions bought appear, and the cats' seats and obstacles follow

/** Make the cats' obstacles match what is placed now. Called whenever the room changes. */
export function syncObstacles(): void {
  OBSTACLES.length = 0;
  OBSTACLES.push(...room.footprints(), ...FIXED_OBSTACLES);
}

/** Replace the room with a saved one (loading a save). */
export function setRoom(state: RoomState): void {
  room.load(state);
  syncObstacles();
}

/** Back to the starting room: two tables and two cushions (tests, and a future "reset game"). */
export function resetRoom(): void {
  room.load(defaultRoom());
  syncObstacles();
}

/** Place a piece and update the obstacles; returns whether it worked. */
export function placeFurniture(slotId: string, furnitureId: string): boolean {
  const r = room.place(slotId, furnitureId);
  if (r.ok) syncObstacles();
  return r.ok;
}

/** Lift a piece (unless a cat is using it) and update the obstacles. */
export function pickUpFurniture(slotId: string, taken: ReadonlySet<string>): ReturnType<Room['pickUp']> {
  const r = room.pickUp(slotId, taken);
  if (r.ok) syncObstacles();
  return r;
}
