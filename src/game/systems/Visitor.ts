import type { Seat } from '../data/cafeLayout';
import type { VisitorKind } from '../data/visitors';
import type { VisitorConfig } from '../tuning';

export type VisitorState =
  | 'entering' // walking in from the door to the seat
  | 'settling' // just sat down, getting comfortable
  | 'waiting' // order placed, watching the room or dozing
  | 'eating' // being served
  | 'content' // finished, lingering
  | 'leaving' // walking back out
  | 'gone';

export interface Point {
  x: number;
  y: number;
}

/** What the scene needs to draw one visitor this frame. */
export interface VisitorOutput {
  state: VisitorState;
  anim: 'idle' | 'walk' | 'sleep' | 'eat' | 'relaxed';
  x: number;
  y: number;
  facing: 1 | -1;
  depth: number;
  speed: number;
  /** The menu item id shown in the thought bubble (only while waiting for it). */
  bubble: string | null;
  /** Set for the single update in which something notable happens. */
  event: 'ordered' | 'served' | 'gift' | 'left' | null;
  /** On the 'gift' event: the gift they leave on the seat, in fish. */
  gift: number;
}

type Rng = () => number;

const between = (range: [number, number], r: number) => range[0] + (range[1] - range[0]) * r;
const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * How well a seat suits a kind: 1 for their best-liked quality, a bit less for their second, a bit less again
 * for anything else. Never zero: a cat is never unhappy just because the seat was not their favourite.
 */
export function seatFit(kind: VisitorKind, seat: Seat, fits: [number, number, number]): number {
  for (let i = 0; i < kind.likes.length && i < 2; i++) if (seat.tags.includes(kind.likes[i])) return fits[i];
  // A liked quality further down the list still beats nothing.
  return kind.likes.some((t) => seat.tags.includes(t)) ? fits[1] : fits[2];
}

/** The mood from waiting: 1 at once, slowly dulling towards the floor and never below it. */
export function waitMood(waitedMs: number, cfg: Pick<VisitorConfig, 'waitDullMs' | 'waitFloor'>): number {
  const t = Math.min(1, Math.max(0, waitedMs / cfg.waitDullMs));
  return 1 - (1 - cfg.waitFloor) * t;
}

/** Overall satisfaction, 0..1: seat, dish and waiting together. Decides the size of the gift. */
export function satisfaction(seat: number, dish: number, wait: number): number {
  return Math.min(1, Math.max(0, seat * dish * wait));
}

/** A gift in whole fish, scaling with satisfaction, always at least the kind's minimum. */
export function giftSize(kind: VisitorKind, sat: number): number {
  const [min, max] = kind.gift;
  return Math.max(min, Math.round(min + (max - min) * Math.min(1, Math.max(0, (sat - 0.5) / 0.5))));
}

/**
 * One visiting cat's visit: walk in, sit, order, wait (never impatient), be served, linger, walk out. Pure: it
 * moves along a list of waypoints and reports where it is; the scene draws it. Time only passes in `update`.
 */
export class Visitor {
  state: VisitorState = 'entering';
  /** Who this is, to match the visitor with their order in the kitchen. Set by whoever creates the visit. */
  id = 0;
  /** Set when this is a regular the café knows by name (see systems/Regulars.ts). */
  regularId: string | null = null;
  name: string | null = null;
  x: number;
  y: number;
  /** What they ordered. */
  readonly order: string;
  /** What they were served, once they have been (the right dish or not). */
  served: string | null = null;

  private route: Point[];
  private outbound: Point[];
  private facing: 1 | -1 = 1;
  private stateMs = 0;
  private waitedMs = 0;
  private dozing = false;
  private phaseMs: number;
  private stayMs: number;
  private fitOfSeat: number;
  private fitOfDish = 1;
  private gift = 0;
  /** Added to their satisfaction (decoration such as an aquarium makes a visit a little nicer). Set by whoever creates the visit. */
  moodBonus = 0;
  private petBonus = 0;
  private petCount = 0;
  private petCooldownMs = 0;
  private petRelaxMs = 0;
  private companyBonus = 0;

  constructor(
    readonly kind: VisitorKind,
    readonly seat: Seat,
    order: string,
    private readonly cfg: VisitorConfig,
    /** From the door, in order: where to walk before the seat itself. */
    inbound: Point[],
    private readonly rng: Rng = Math.random,
  ) {
    this.order = order;
    this.x = inbound[0].x;
    this.y = inbound[0].y;
    this.route = [...inbound.slice(1), seat];
    this.outbound = [seat.approach, ...[...inbound].reverse()];
    this.fitOfSeat = seatFit(kind, seat, cfg.seatFit);
    this.phaseMs = between(cfg.watchMs, rng());
    this.stayMs = between(kind.stayMs, rng());
  }

  /** Tap on a waiting visitor: give them a dish. Returns false when they are not waiting for one. */
  serve(itemId: string): boolean {
    if (this.state !== 'waiting') return false;
    this.served = itemId;
    this.fitOfDish = itemId === this.order ? 1 : this.cfg.wrongDishFit;
    this.enter('eating');
    return true;
  }

  /** Is this visitor waiting for a dish right now (is the bubble showing)? */
  get isWaiting(): boolean {
    return this.state === 'waiting';
  }

  /** Give a seated visitor a gentle pet. Shy strays warm up after the first pet; capped so spam-tapping does not max mood. */
  pet(): { ok: boolean; shy: boolean } {
    if (this.state !== 'waiting' && this.state !== 'eating' && this.state !== 'content') return { ok: false, shy: false };
    if (this.petCooldownMs > 0) return { ok: false, shy: false };
    this.petCooldownMs = 3000;
    const shy = this.kind.id === 'stray' && this.petCount === 0;
    this.petCount++;
    this.petBonus = Math.min(0.12, this.petBonus + (shy ? 0.02 : 0.04));
    if (!shy) this.petRelaxMs = 2000;
    return { ok: true, shy };
  }

  /** Enjoy the company of nearby cats (residents or other visitors) while seated. */
  tickCompany(dtMs: number, nearbyCats: number): void {
    if (nearbyCats <= 0 || dtMs <= 0) return;
    if (this.state !== 'waiting' && this.state !== 'content') return;
    // Scales gently up to +0.08 over ~16 seconds of nearby company.
    this.companyBonus = Math.min(0.08, this.companyBonus + (dtMs / 1000) * 0.005 * Math.min(2, nearbyCats));
  }

  /** How content they are right now, 0..1 (what the gift will be based on). */
  get mood(): number {
    return Math.min(1, satisfaction(this.fitOfSeat, this.fitOfDish, waitMood(this.waitedMs, this.cfg)) + this.moodBonus + this.petBonus + this.companyBonus);
  }

  private enter(state: VisitorState): void {
    this.state = state;
    this.stateMs = 0;
  }

  update(dtMs: number): VisitorOutput {
    let event: VisitorOutput['event'] = null;
    let speed = 0;
    this.stateMs += dtMs;
    if (this.petCooldownMs > 0) this.petCooldownMs = Math.max(0, this.petCooldownMs - dtMs);
    if (this.petRelaxMs > 0) this.petRelaxMs = Math.max(0, this.petRelaxMs - dtMs);

    switch (this.state) {
      case 'entering':
      case 'leaving': {
        speed = this.cfg.walkSpeed * this.kind.pace;
        this.walk(dtMs, speed);
        if (this.route.length === 0) {
          if (this.state === 'entering') {
            this.facing = this.seat.facing;
            this.enter('settling');
          } else {
            this.enter('gone');
            event = 'left';
          }
          speed = 0;
        }
        break;
      }
      case 'settling':
        if (this.stateMs >= this.cfg.settleMs) {
          this.enter('waiting');
          this.dozing = false;
          event = 'ordered';
        }
        break;
      case 'waiting': {
        this.waitedMs += dtMs;
        // Watch the room, doze, watch again: the wait is never a chore.
        if (this.stateMs >= this.phaseMs) {
          this.dozing = !this.dozing;
          this.stateMs = 0;
          this.phaseMs = between(this.dozing ? this.cfg.dozeMs : this.cfg.watchMs, this.rng());
        }
        break;
      }
      case 'eating':
        if (this.stateMs >= this.cfg.eatMs) {
          event = 'served';
          this.enter('content');
        }
        break;
      case 'content':
        if (this.stateMs >= this.stayMs) {
          this.route = [...this.outbound];
          this.gift = giftSize(this.kind, this.mood);
          event = 'gift';
          this.enter('leaving');
        }
        break;
      case 'gone':
        break;
    }

    return this.output(speed, event);
  }

  private walk(dtMs: number, speed: number): void {
    let left = (speed * dtMs) / 1000;
    while (left > 0 && this.route.length > 0) {
      const next = this.route[0];
      const d = dist(this, next);
      if (d <= left) {
        this.x = next.x;
        this.y = next.y;
        this.route.shift();
        left -= d;
      } else {
        const dx = next.x - this.x;
        if (Math.abs(dx) > 0.5) this.facing = dx < 0 ? -1 : 1;
        this.x += ((next.x - this.x) / d) * left;
        this.y += ((next.y - this.y) / d) * left;
        left = 0;
      }
    }
  }

  private output(speed: number, event: VisitorOutput['event']): VisitorOutput {
    const seated = this.state === 'settling' || this.state === 'waiting' || this.state === 'eating' || this.state === 'content';
    const anim: VisitorOutput['anim'] =
      this.state === 'entering' || this.state === 'leaving'
        ? 'walk'
        : this.state === 'eating'
          ? 'eat'
          : this.state === 'content' || (this.state === 'waiting' && this.petRelaxMs > 0)
            ? 'relaxed'
            : this.state === 'waiting' && this.dozing
              ? 'sleep'
              : 'idle';
    return {
      state: this.state,
      anim,
      x: this.x,
      y: this.y,
      facing: this.facing,
      depth: seated ? this.seat.depth : Math.round(this.y),
      speed,
      bubble: this.state === 'waiting' ? this.order : null,
      event,
      gift: event === 'gift' ? this.gift : 0,
    };
  }
}
