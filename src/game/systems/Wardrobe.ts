import { COSMETICS, cosmetic, type Cosmetic, type CosmeticSlot } from '../data/cosmetics';
import { staffRole } from '../data/staff';
import type { Economy } from './Economy';

/** What the café has bought to wear, and which cat is wearing what. Plain data (it is saved). */
export interface WardrobeState {
  /** Ids of everything bought (each piece is bought once). */
  owned: string[];
  /** Who wears what: cat id -> slot -> cosmetic id. */
  worn: Record<string, Partial<Record<CosmeticSlot, string>>>;
}

export const freshWardrobe = (): WardrobeState => ({ owned: [], worn: {} });

export type BuyCosmetic = { ok: true } | { ok: false; reason: 'unknown' | 'owned' | 'level' | 'poor' };
export type WearResult = { ok: true } | { ok: false; reason: 'unknown' | 'not-owned' | 'not-staff' };

/**
 * The staff wardrobe: buying hats and neckwear, putting them on and taking them off. Only the cats who work in the café (the
 * staff) are dressed. A piece is worn by one cat at a time: putting it on a second cat moves it. Pure; `version` goes up on
 * every change so a scene knows to redraw.
 */
export class Wardrobe {
  version = 0;

  constructor(public state: WardrobeState = freshWardrobe()) {}

  owns(id: string): boolean {
    return this.state.owned.includes(id);
  }

  /** Can this cat be dressed (is she staff)? */
  canWear(catId: string): boolean {
    return staffRole(catId) !== undefined;
  }

  /** What a cat has on, by slot. */
  wornBy(catId: string): Partial<Record<CosmeticSlot, Cosmetic>> {
    const w = this.state.worn[catId] ?? {};
    const out: Partial<Record<CosmeticSlot, Cosmetic>> = {};
    for (const slot of ['hat', 'neck'] as const) {
      const c = w[slot] ? cosmetic(w[slot]!) : undefined;
      if (c) out[slot] = c;
    }
    return out;
  }

  /** Which cat has this piece on, if any. */
  wearerOf(id: string): string | null {
    for (const [cat, w] of Object.entries(this.state.worn)) if (Object.values(w).includes(id)) return cat;
    return null;
  }

  buy(id: string, economy: Economy): BuyCosmetic {
    const c = cosmetic(id);
    if (!c) return { ok: false, reason: 'unknown' };
    if (this.owns(id)) return { ok: false, reason: 'owned' };
    if (economy.level < c.minLevel) return { ok: false, reason: 'level' };
    if (economy.fish < c.price) return { ok: false, reason: 'poor' };
    economy.state.fish -= c.price;
    this.state.owned.push(id);
    this.version++;
    return { ok: true };
  }

  /** Put a piece on a cat, replacing whatever she wore in that slot, and taking it from whoever else had it. */
  wear(catId: string, id: string): WearResult {
    const c = cosmetic(id);
    if (!c) return { ok: false, reason: 'unknown' };
    if (!this.owns(id)) return { ok: false, reason: 'not-owned' };
    if (!this.canWear(catId)) return { ok: false, reason: 'not-staff' };
    const other = this.wearerOf(id);
    if (other) delete this.state.worn[other][c.slot];
    (this.state.worn[catId] ??= {})[c.slot] = id;
    this.version++;
    return { ok: true };
  }

  /** Take off whatever a cat wears in a slot. */
  takeOff(catId: string, slot: CosmeticSlot): boolean {
    const w = this.state.worn[catId];
    if (!w?.[slot]) return false;
    delete w[slot];
    this.version++;
    return true;
  }

  /**
   * Take a saved wardrobe, keeping only what makes sense: known pieces, each owned once; worn only by staff, in the slot the
   * piece belongs to, owned, and worn by one cat at most.
   */
  load(state: WardrobeState): void {
    const owned = [...new Set(state.owned.filter((id) => cosmetic(id)))];
    const worn: WardrobeState['worn'] = {};
    const used = new Set<string>();
    for (const [cat, w] of Object.entries(state.worn)) {
      if (!this.canWear(cat)) continue;
      for (const slot of ['hat', 'neck'] as const) {
        const id = w[slot];
        const c = id ? cosmetic(id) : undefined;
        if (!id || !c || c.slot !== slot || !owned.includes(id) || used.has(id)) continue;
        used.add(id);
        (worn[cat] ??= {})[slot] = id;
      }
    }
    this.state = { owned, worn };
    this.version++;
  }

  snapshot(): WardrobeState {
    return { owned: [...this.state.owned], worn: Object.fromEntries(Object.entries(this.state.worn).map(([k, v]) => [k, { ...v }])) };
  }
}

/** The pieces for a slot, cheapest first (for the shop). */
export const cosmeticsFor = (slot: CosmeticSlot): Cosmetic[] => COSMETICS.filter((c) => c.slot === slot).sort((a, b) => a.price - b.price);
