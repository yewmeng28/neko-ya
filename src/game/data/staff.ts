import type { StationId } from './recipes';
import { BARISTA_POST } from './cafeLayout';
import type { BowlSpot } from '../systems/Autonomy';

/**
 * Resident cats who work at the café. A role says who does it, what they can make, and how much the player must have
 * earned their trust first. Only the barista exists so far; the host (Mochi) and runner (Kuro) follow the same shape.
 */
export interface StaffRole {
  catId: string;
  role: string;
  /** What they can make, at which stations. */
  stations: StationId[];
  /** Hearts of friendship for a trial shift (slow) and for skilled work (quick). */
  trialHearts: number;
  skilledHearts: number;
  /** Where they stand while working. */
  post: BowlSpot;
}

export const STAFF: StaffRole[] = [
  {
    catId: 'yuki',
    role: 'Barista',
    stations: ['pot', 'kettle', 'mixer'],
    trialHearts: 2,
    skilledHearts: 4,
    post: BARISTA_POST,
  },
];

export const staffRole = (catId: string): StaffRole | undefined => STAFF.find((s) => s.catId === catId);
