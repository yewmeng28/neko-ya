import type { StationId } from '../data/recipes';
import type { Kitchen, KitchenEvent } from './Kitchen';

/**
 * Test helpers: do what a step asks of the player, the way a player would (tap it, hold it, stir it, swipe it, or wait it out).
 * Only used by tests, so they can finish dishes without caring which kind of step each one is.
 */
const TURN = Math.PI * 2;

/** Do the current step at a station once, completely. Returns the kitchen's events on the way (none if there was no step). */
export function doStep(k: Kitchen, station: StationId): KitchenEvent[] {
  const events: KitchenEvent[] = [];
  const s = k.jobs[station]?.prep.step;
  if (!s) return events;
  switch (s.kind) {
    case 'tap':
      for (let i = 0; i < s.taps; i++) events.push(...k.tap(station).events);
      break;
    case 'hold':
      k.hold(station, true);
      events.push(...k.update(s.ms));
      k.hold(station, false);
      break;
    case 'stir':
      for (let i = 0; i < Math.ceil(s.turns * 8) + 1; i++) events.push(...k.stir(station, TURN / 8).events);
      break;
    case 'swipe': {
      const dir = s.dir === 'any' || s.dir === 'side' ? 'right' : s.dir === 'vertical' ? 'down' : s.dir;
      for (let i = 0; i < s.count; i++) events.push(...k.swipe(station, dir).events);
      break;
    }
    case 'wait':
      events.push(...k.update(s.ms));
      break;
  }
  return events;
}

/** Do every step of a station's current stage until the dish moves on (to the shelf, or to wait for its next station). */
export function playStage(k: Kitchen, station: StationId): KitchenEvent[] {
  const events: KitchenEvent[] = [];
  for (let guard = 0; guard < 80 && k.jobs[station]; guard++) events.push(...doStep(k, station));
  return events;
}

/** Start an order and play its current stage to the end. Throws if it cannot be started. */
export function cookStage(k: Kitchen, ticketId: number): KitchenEvent[] {
  const r = k.start(ticketId);
  if (!r.ok) throw new Error(r.reason);
  return playStage(k, r.station);
}
