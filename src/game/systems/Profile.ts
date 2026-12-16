import { isAdopted, type CatDef } from '../data/cats';
import { menuItem } from '../data/menu';
import { staffRole } from '../data/staff';
import { visitorKind } from '../data/visitors';
import { TUNING } from '../tuning';
import { heartsOf, MAX_HEARTS } from './Friendship';
import { levelFor } from './Staff';
import { residentCap, trustHearts, type Regular, type Regulars } from './Regulars';
import type { CatState } from '../state/catState';

/** Everything the profile panel shows about a resident cat, worked out here so the panel only has to draw it. Pure. */
export interface ResidentProfile {
  name: string;
  /** "Resident", "Adopted resident", or a staff role and level. */
  role: string;
  personality: string;
  /** Whole hearts of friendship (0..5) and progress to the next (0..1). */
  hearts: number;
  heartProgress: number;
  /** 0..1 each; fullness is how un-hungry he is (so a full bar is a good bar, like the others). */
  happiness: number;
  fullness: number;
  energy: number;
  treat: string;
  toy: string;
  activity: string;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function residentProfile(def: CatDef, state: CatState): ResidentProfile {
  const h = heartsOf(state.friendship, TUNING.friendship);
  const role = staffRole(def.id);
  let roleText = isAdopted(def.id) ? 'Adopted resident' : 'Resident';
  if (role) {
    const level = levelFor(h.hearts, role);
    roleText = level === 'none' ? `${role.role}, once they trust you more` : `${role.role} (${level})`;
  }
  return {
    name: def.name,
    role: roleText,
    personality: def.personality,
    hearts: h.hearts,
    heartProgress: h.progress,
    happiness: clamp01(state.happiness),
    fullness: clamp01(1 - state.hunger),
    energy: clamp01(state.energy),
    treat: def.favourite.treat,
    toy: def.favourite.toy,
    activity: def.favourite.activity,
  };
}

/** What a regular's profile offers: nothing yet (why), or the invitation. */
export type AdoptOffer =
  | { state: 'ready'; hint: string }
  | { state: 'trust'; hint: string }
  | { state: 'room'; hint: string };

export interface RegularProfile {
  id: string;
  name: string;
  kindName: string;
  coatId: string;
  visits: number;
  hearts: number;
  favourite: string;
  blurb: string;
  offer: AdoptOffer;
}

export function regularProfile(r: Regular, book: Regulars, level: number, residents: number, extraRoom = 0): RegularProfile {
  const cfg = TUNING.adoption;
  const kind = visitorKind(r.kindId);
  const hearts = trustHearts(r.trust, cfg);
  const check = book.canAdopt(r.id, level, residents, extraRoom);
  let offer: AdoptOffer;
  if (check.ok) offer = { state: 'ready', hint: `${r.name} would love to stay.` };
  else if (check.reason === 'room') {
    // The level that makes room, so the hint says what to work towards.
    let next = level + 1;
    while (residentCap(next, cfg) + extraRoom <= residents && next < level + 20) next++;
    offer = { state: 'room', hint: `The café has no room for another cat yet. Reach level ${next}, or expand the café.` };
  } else {
    const need = cfg.adoptHearts - hearts;
    offer = { state: 'trust', hint: `Needs ${Math.max(1, need)} more ${need === 1 ? 'heart' : 'hearts'} of trust. Serve ${r.name} their favourite, ${menuItem(r.favourite).name}.` };
  }
  return { id: r.id, name: r.name, kindName: kind.name, coatId: r.coatId, visits: r.visits, hearts, favourite: menuItem(r.favourite).name, blurb: kind.persona.blurb, offer };
}

export { MAX_HEARTS };
