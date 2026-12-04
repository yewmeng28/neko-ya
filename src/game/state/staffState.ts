import { STAFF } from '../data/staff';
import { TUNING } from '../tuning';
import { StaffSystem } from '../systems/Staff';
import { economy } from './economyState';

/**
 * Who is working in the café, kept outside any scene so the barista carries on across the café and the kitchen screen.
 * Plain logic, no sprites. (Duty is worked out afresh from each cat's friendship, energy and hunger, so nothing here is saved.)
 */
export const staff = new StaffSystem(TUNING.staff, (catId) => economy.trainingFactor(catId)); // bought training makes her quicker

/** A fresh staff system with nobody at their post (tests, and a future "reset game"). */
export function resetStaff(): void {
  for (const role of STAFF) staff.setAtPost(role.catId, false);
}
