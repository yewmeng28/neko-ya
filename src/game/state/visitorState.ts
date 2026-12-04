import { room } from './roomState';
import { regulars } from './regularsState';
import { TUNING } from '../tuning';
import type { Visitor } from '../systems/Visitor';
import { VisitorSpawner } from '../systems/VisitorSpawner';

/**
 * The visiting cats currently in the café, kept outside any scene (like the residents' state) so a visit carries on
 * across the trip into the play screen and back. Plain data and pure logic, no sprites. Not saved: a visit is a few
 * minutes long, and the café starts empty when the game is opened.
 */
export interface ActiveVisitor {
  visitor: Visitor;
  /** Which coat they wear (see data/visitors.ts). */
  coatId: string;
}

export const visitors: ActiveVisitor[] = [];

let nextId = 1;
/** A number for each new visitor, so the kitchen can tell whose order is whose. */
export const nextVisitorId = (): number => nextId++;

let spawner = new VisitorSpawner(TUNING.visitors, () => room.seats(), Math.random, regulars);

export const getSpawner = (): VisitorSpawner => spawner;

/** Seats the resident cats have claimed (heading for, or sitting on), by cat. Rebuilt every frame by the café. */
export const residentSeats = new Map<string, string>();

/** Seats somebody is using, or on their way to: visitors and residents alike. */
export function takenSeats(): Set<string> {
  return new Set([...visitors.map((v) => v.visitor.seat.id), ...residentSeats.values()]);
}

/** The regulars who are in the café right now, so the same one is not asked to arrive twice. */
export function presentRegulars(): Set<string> {
  return new Set(visitors.flatMap((v) => (v.visitor.regularId ? [v.visitor.regularId] : [])));
}

/** An empty café with the first visitor yet to arrive (tests, and a future "reset game"). */
export function resetVisitors(): void {
  visitors.length = 0;
  residentSeats.clear();
  spawner = new VisitorSpawner(TUNING.visitors, () => room.seats(), Math.random, regulars);
}
