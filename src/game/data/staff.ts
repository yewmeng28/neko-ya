import type { StationId } from './recipes';
import { BARISTA_POST, HOST_POST, RUNNER_POST } from './cafeLayout';
import type { BowlSpot } from '../systems/Autonomy';

/** What kind of work a staff cat does: kitchen stations, greeting visitors as host, or delivering dishes as runner. */
export type StaffKind = 'kitchen' | 'host' | 'runner';

/**
 * Resident cats who work at the café. A role says who does it, what kind of work they do, and how much the player must
 * have earned their trust first.
 */
export interface StaffRole {
  catId: string;
  role: string;
  kind: StaffKind;
  /** What they can make, at which stations (kitchen staff only). */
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
    kind: 'kitchen',
    stations: ['pot', 'kettle', 'mixer'],
    trialHearts: 2,
    skilledHearts: 4,
    post: BARISTA_POST,
  },
  {
    catId: 'mochi',
    role: 'Host',
    kind: 'host',
    stations: [],
    trialHearts: 2,
    skilledHearts: 4,
    post: HOST_POST,
  },
  {
    catId: 'kuro',
    role: 'Runner',
    kind: 'runner',
    stations: [],
    trialHearts: 2,
    skilledHearts: 4,
    post: RUNNER_POST,
  },
];

export const staffRole = (catId: string): StaffRole | undefined => STAFF.find((s) => s.catId === catId);
