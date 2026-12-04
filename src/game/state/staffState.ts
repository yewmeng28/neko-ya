import { STAFF } from '../data/staff';
import { StaffSystem } from '../systems/Staff';

/**
 * Who is working in the café, kept outside any scene so the barista carries on across the café and the kitchen screen.
 * Plain logic, no sprites. (Duty is worked out afresh from each cat's friendship, energy and hunger, so nothing here is saved.)
 */
export const staff = new StaffSystem();

/** A fresh staff system with nobody at their post (tests, and a future "reset game"). */
export function resetStaff(): void {
  for (const role of STAFF) staff.setAtPost(role.catId, false);
}
