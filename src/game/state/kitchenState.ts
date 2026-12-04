import { Kitchen } from '../systems/Kitchen';
import { economy } from './economyState';

/**
 * The kitchen's orders, jobs and serving shelf, kept outside any scene so they carry on across going between the
 * café and the kitchen screen. Plain logic, no sprites. Not saved: orders belong to the visitors currently in the café.
 */
export const kitchen = new Kitchen(economy); // it cooks from the café's pantry

/** An empty kitchen (tests, and a future "reset game"). */
export function resetKitchen(): void {
  kitchen.tickets = [];
  kitchen.jobs = { board: null, pot: null, kettle: null, iron: null };
}
