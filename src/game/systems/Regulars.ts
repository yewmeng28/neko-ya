import { CAT_NAMES } from '../data/names';
import { CATS, NEUTRAL_TRAITS, type CatDef } from '../data/cats';
import { COATS, VISITOR_KINDS, visitorKind, type VisitorKind } from '../data/visitors';
import { menuItem } from '../data/menu';
import { TUNING, type AdoptionConfig } from '../tuning';
import { pickWeighted } from './Autonomy';
import { residentCap } from './Regulars.helpers';

export { residentCap };

/** A visiting cat the café knows by name, who comes back and may one day be invited to stay. Plain data (it is saved). */
export interface Regular {
  id: string;
  name: string;
  kindId: string;
  coatId: string;
  /** The dish they love best. */
  favourite: string;
  visits: number;
  /** Fondness for the café, in points (see AdoptionConfig). */
  trust: number;
}

/** A regular who accepted: now one of the café's resident cats. This is what is saved of them; the rest comes from their kind. */
export interface AdoptedCat {
  id: string;
  name: string;
  kindId: string;
  coatId: string;
  favourite: string;
}

export interface RegularsState {
  regulars: Regular[];
  adopted: AdoptedCat[];
}

export const freshRegulars = (): RegularsState => ({ regulars: [], adopted: [] });

export type AdoptCheck = { ok: true } | { ok: false; reason: 'unknown' | 'trust' | 'room' };

type Rng = () => number;

/** Hearts of trust (whole), 0..5. */
export const trustHearts = (trust: number, cfg: AdoptionConfig = TUNING.adoption): number => Math.min(5, Math.floor(trust / cfg.trustPerHeart));

/**
 * The visitors the café has come to know, and the ones who have moved in. A visitor who leaves delighted is remembered; regulars
 * return from time to time and grow fonder with each visit (and fonder still when given their favourite); once fond enough, and
 * if there is room, they can be invited to stay. Pure.
 */
export class Regulars {
  constructor(
    public state: RegularsState = freshRegulars(),
    private readonly cfg: AdoptionConfig = TUNING.adoption,
  ) {}

  get(id: string): Regular | undefined {
    return this.state.regulars.find((r) => r.id === id);
  }

  hearts(r: Regular): number {
    return trustHearts(r.trust, this.cfg);
  }

  /** Is this visitor worth remembering, and is there room in the café's memory? */
  rememberable(mood: number): boolean {
    return mood >= this.cfg.rememberMood && this.state.regulars.length < this.cfg.maxRegulars;
  }

  /** Remember a stranger who had a lovely visit: give them a name and a favourite dish. */
  remember(kind: VisitorKind, coatId: string, mood: number, rng: Rng = Math.random, level = 99): Regular {
    const used = new Set([...this.state.regulars, ...this.state.adopted, ...CATS].map((c) => c.name));
    const free = CAT_NAMES.filter((n) => !used.has(n));
    const base = free.length ? free[Math.min(free.length - 1, Math.floor(rng() * free.length))] : CAT_NAMES[Math.floor(rng() * CAT_NAMES.length)];
    let name = base;
    for (let n = 2; used.has(name); n++) name = `${base} ${n}`;
    const items = Object.keys(kind.orders).filter((id) => menuItem(id).minLevel <= level); // a favourite the café can already make
    const favourite = items[pickWeighted(items.map((i) => kind.orders[i]), rng())];
    const r: Regular = { id: `reg-${this.state.regulars.length + this.state.adopted.length + 1}-${name.toLowerCase().replace(/\W+/g, '')}`, name, kindId: kind.id, coatId, favourite, visits: 1, trust: this.cfg.trustPerVisit + mood };
    this.state.regulars.push(r);
    return r;
  }

  /** A returning regular finishes a visit: they are a little fonder, and a lot fonder if they got their favourite. */
  record(id: string, mood: number, servedFavourite: boolean): void {
    const r = this.get(id);
    if (!r) return;
    r.visits++;
    r.trust += this.cfg.trustPerVisit + Math.min(1, Math.max(0, mood)) + (servedFavourite ? this.cfg.favouriteBonus : 0);
  }

  /** Which regular comes in next, if any does: a chance, never one already in the café, only kinds the café's level allows. */
  pickReturning(rng: Rng, present: ReadonlySet<string>, level: number): Regular | null {
    const here = this.state.regulars.filter((r) => !present.has(r.id) && visitorKind(r.kindId).minLevel <= level);
    if (here.length === 0 || rng() >= this.cfg.returnChance) return null;
    return here[Math.min(here.length - 1, Math.floor(rng() * here.length))];
  }

  /** What a returning regular orders: their favourite, most of the time. */
  orderFor(r: Regular, fallback: () => string, rng: Rng): string {
    return rng() < this.cfg.favouriteChance ? r.favourite : fallback();
  }

  /** Can this regular be invited to stay, given how many resident cats there are and the café's level? */
  canAdopt(id: string, level: number, residents: number, extraRoom = 0): AdoptCheck {
    const r = this.get(id);
    if (!r) return { ok: false, reason: 'unknown' };
    if (this.hearts(r) < this.cfg.adoptHearts) return { ok: false, reason: 'trust' };
    if (residents >= residentCap(level, this.cfg) + extraRoom) return { ok: false, reason: 'room' };
    return { ok: true };
  }

  /** Invite a regular to stay. They stop being a regular and become an adopted cat. Null if they cannot be adopted. */
  adopt(id: string, level: number, residents: number, extraRoom = 0): AdoptedCat | null {
    if (!this.canAdopt(id, level, residents, extraRoom).ok) return null;
    const r = this.get(id)!;
    const cat: AdoptedCat = { id: `cat-${r.id}`, name: r.name, kindId: r.kindId, coatId: r.coatId, favourite: r.favourite };
    this.state.regulars = this.state.regulars.filter((x) => x.id !== id);
    this.state.adopted.push(cat);
    return cat;
  }

  snapshot(): RegularsState {
    return { regulars: this.state.regulars.map((r) => ({ ...r })), adopted: this.state.adopted.map((a) => ({ ...a })) };
  }
}

/** Where an adopted cat first appears, near the door: they have only just moved in. */
export const ADOPTED_START = { x: 180, y: 560 };

/** The cat definition for an adopted cat: its kind's personality, its coat, its favourite dish as its favourite treat. */
export function defFromAdopted(a: AdoptedCat): CatDef {
  const kind = VISITOR_KINDS.find((k) => k.id === a.kindId) ?? VISITOR_KINDS[0];
  const coat = COATS.find((c) => c.id === a.coatId) ?? COATS[0];
  return {
    id: a.id,
    name: a.name,
    personality: kind.persona.blurb,
    fur: coat.fur,
    traits: { ...NEUTRAL_TRAITS, ...kind.persona.traits },
    favourite: { treat: menuItemName(a.favourite), toy: kind.persona.toy, activity: kind.persona.activity },
    start: { ...ADOPTED_START },
  };
}

function menuItemName(id: string): string {
  try {
    return menuItem(id).name;
  } catch {
    return 'Tuna Tartare';
  }
}

