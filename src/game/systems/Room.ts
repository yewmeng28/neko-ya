import { ANNEX_OFFSET, SLOTS, roomOf, slot, type RoomId, type Seat, type Slot } from '../data/cafeLayout';
import { FURNITURE, furniture, STARTING_OWNED, STARTING_PLACED, type Furniture } from '../data/furniture';
import type { Rect } from './hit';
import type { Economy } from './Economy';

/** What the café owns and where it has put it. Plain data (it is saved). */
export interface RoomState {
  /** How many of each piece of furniture the café owns (placed or not). */
  owned: Record<string, number>;
  /** Which furniture stands in which slot. */
  placed: Record<string, string>;
}

export const defaultRoom = (): RoomState => ({ owned: { ...STARTING_OWNED }, placed: { ...STARTING_PLACED } });

export type PlaceResult = { ok: true } | { ok: false; reason: 'unknown' | 'size' | 'none-free' | 'occupied' | 'locked' };
export type PickUpResult = { ok: true } | { ok: false; reason: 'empty' | 'in-use' };
export type BuyResult = { ok: true } | { ok: false; reason: 'unknown' | 'level' | 'poor' };

/** The most residents' happiness can slow, however many scratching posts, so a pile of them is no use. */
const MIN_HAPPINESS_FACTOR = 0.5;
/** The most visitors' satisfaction can be lifted by decoration. */
const MAX_MOOD_BONUS = 0.15;

/**
 * The café's furniture: what is owned, what stands where. Seats, the floor cats must walk around and the effects on the
 * cats' moods all come from what is placed. Pure. `version` goes up whenever anything changes, so a scene knows to redraw.
 */
export class Room {
  version = 0;
  /** Which expansions have been bought (the café asks the economy; a bare Room has none). */
  private expansionSource: () => ReadonlySet<string> = () => new Set();

  constructor(public state: RoomState = defaultRoom()) {}

  /** Tell the room where to look for the expansions that have been bought. */
  bindExpansions(source: () => ReadonlySet<string>): void {
    this.expansionSource = source;
  }

  /** Something outside changed what the room looks like (an expansion was bought): redraw. */
  touch(): void {
    this.version++;
  }

  /** The spots that exist right now (in one room, or all): the original ones, and those of every expansion bought. */
  slots(inRoom?: RoomId): Slot[] {
    const bought = this.expansionSource();
    return SLOTS.filter((s) => (!s.expansion || bought.has(s.expansion)) && (!inRoom || roomOf(s) === inRoom));
  }

  /** Has the annex been built (is there a second room to go to)? */
  get hasAnnex(): boolean {
    return this.slots('annex').length > 0;
  }

  isUnlocked(slotId: string): boolean {
    return this.slots().some((s) => s.id === slotId);
  }

  ownedCount(id: string): number {
    return this.state.owned[id] ?? 0;
  }

  placedCount(id: string): number {
    return Object.values(this.state.placed).filter((p) => p === id).length;
  }

  /** How many of a piece are owned but not standing anywhere. */
  freeCount(id: string): number {
    return Math.max(0, this.ownedCount(id) - this.placedCount(id));
  }

  /** What stands in a slot, if anything. */
  furnitureAt(slotId: string): Furniture | null {
    const id = this.state.placed[slotId];
    return (id && furniture(id)) || null;
  }

  canPlace(slotId: string, furnitureId: string): PlaceResult {
    const s = slot(slotId);
    const f = furniture(furnitureId);
    if (!s || !f) return { ok: false, reason: 'unknown' };
    if (s.size !== f.size) return { ok: false, reason: 'size' };
    if (!this.isUnlocked(slotId)) return { ok: false, reason: 'locked' };
    if (this.state.placed[slotId]) return { ok: false, reason: 'occupied' };
    if (this.freeCount(furnitureId) < 1) return { ok: false, reason: 'none-free' };
    return { ok: true };
  }

  place(slotId: string, furnitureId: string): PlaceResult {
    const r = this.canPlace(slotId, furnitureId);
    if (!r.ok) return r;
    this.state.placed[slotId] = furnitureId;
    this.version++;
    return r;
  }

  /** Is anyone sitting on, or heading for, a seat on this slot? `taken` is the set of seat ids in use. */
  inUse(slotId: string, taken: ReadonlySet<string>): boolean {
    for (const id of taken) if (id.startsWith(`${slotId}:`)) return true;
    return false;
  }

  /** Lift what is in a slot back into the café's store, unless a cat is using it. */
  pickUp(slotId: string, taken: ReadonlySet<string> = new Set()): PickUpResult {
    if (!this.state.placed[slotId]) return { ok: false, reason: 'empty' };
    if (this.inUse(slotId, taken)) return { ok: false, reason: 'in-use' };
    delete this.state.placed[slotId];
    this.version++;
    return { ok: true };
  }

  /** Buy a piece for the café with fish. It goes into the store, ready to be placed. */
  buy(id: string, economy: Economy): BuyResult {
    const f = furniture(id);
    if (!f) return { ok: false, reason: 'unknown' };
    if (economy.level < f.minLevel) return { ok: false, reason: 'level' };
    if (economy.fish < f.price) return { ok: false, reason: 'poor' };
    economy.state.fish -= f.price;
    this.state.owned[id] = this.ownedCount(id) + 1;
    this.version++;
    return { ok: true };
  }

  /** Every seat cats can use right now. */
  seats(): Seat[] {
    const out: Seat[] = [];
    for (const s of this.slots()) {
      const f = this.furnitureAt(s.id);
      if (!f) continue;
      f.seats.forEach((seat, i) => {
        // Seats are in the shared world, where the annex lies to the right of the main room.
        const off = roomOf(s) === 'annex' ? ANNEX_OFFSET : 0;
        const x = off + s.x + seat.dx;
        const y = s.y + seat.dy;
        out.push({
          id: `${s.id}:${i}`,
          room: roomOf(s),
          x,
          y,
          facing: seat.facing ?? s.facing,
          depth: s.y + seat.depth,
          approach: { x: off + s.x + seat.approach.dx, y: s.y + (s.approachDy ?? seat.approach.dy) },
          tags: [...new Set([...seat.tags, ...s.tags])],
        });
      });
    }
    return out;
  }

  /** The floor furniture takes up in a room (the main room's if none is given), in that room's own coordinates. Cats walk around it. */
  footprints(inRoom: RoomId = 'main'): Rect[] {
    const out: Rect[] = [];
    for (const s of this.slots(inRoom)) {
      const fp = this.furnitureAt(s.id)?.footprint;
      if (fp) out.push({ x: s.x + fp.dx, y: s.y + fp.dy, w: fp.w, h: fp.h });
    }
    return out;
  }

  /** What the placed furniture adds to every visitor's satisfaction (capped). */
  get visitorMoodBonus(): number {
    let bonus = 0;
    for (const f of this.placedFurniture()) if (f.effect?.type === 'visitor-mood') bonus += f.effect.bonus;
    return Math.min(MAX_MOOD_BONUS, bonus);
  }

  /** How fast the residents' mood fades, relative to usual (1 = as usual, lower = slower). */
  get residentHappinessFactor(): number {
    let factor = 1;
    for (const f of this.placedFurniture()) if (f.effect?.type === 'resident-happiness') factor *= f.effect.factor;
    return Math.max(MIN_HAPPINESS_FACTOR, factor);
  }

  private placedFurniture(): Furniture[] {
    return Object.keys(this.state.placed).flatMap((id) => this.furnitureAt(id) ?? []);
  }

  /**
   * Take a saved room, keeping only what makes sense: known furniture, known slots of the right size, and no more of a
   * piece standing than the café owns (so a damaged or newer save can never put the room in an impossible state).
   */
  load(state: RoomState): void {
    const owned: Record<string, number> = {};
    for (const [id, n] of Object.entries(state.owned)) if (furniture(id) && Number.isFinite(n) && n > 0) owned[id] = Math.floor(n);
    const placed: Record<string, string> = {};
    const used: Record<string, number> = {};
    for (const s of SLOTS) {
      const id = state.placed[s.id];
      const f = id ? furniture(id) : undefined;
      if (!f || f.size !== s.size || (used[id] ?? 0) >= (owned[id] ?? 0)) continue;
      placed[s.id] = id;
      used[id] = (used[id] ?? 0) + 1;
    }
    this.state = { owned, placed };
    this.version++;
  }

  snapshot(): RoomState {
    return { owned: { ...this.state.owned }, placed: { ...this.state.placed } };
  }
}

/** Furniture that fits a slot size, cheapest first (for the shop). */
export const furnitureFor = (size: Furniture['size']): Furniture[] => FURNITURE.filter((f) => f.size === size).sort((a, b) => a.price - b.price);
