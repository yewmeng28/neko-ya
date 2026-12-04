import type { Seat } from '../data/cafeLayout';
import type { CatTraits } from '../data/cats';
import type { AutonomyConfig } from '../tuning';
import type { Rect } from './hit';
import { pointInRect, segmentIntersectsRect } from './geometry';
import { activityFactor, foodDrive, NEUTRAL_HUNGER } from './Needs';
import { TUNING, type NeedsConfig } from '../tuning';

export type AutoState = 'sit' | 'walk' | 'sleep' | 'eat' | 'work' | 'perch';

export interface AutoOutput {
  state: AutoState;
  anim: 'idle' | 'walk' | 'sleep' | 'eat';
  x: number;
  y: number;
  facing: 1 | -1;
  energy: number;
  /** His walking speed right now, px/s (0 unless walking). */
  speed: number;
  /** Where he is heading, if he is walking. */
  target: { x: number; y: number } | null;
  /** What he is eating or drinking from, while he is. */
  eatingFrom: 'food' | 'water' | null;
  /** Set for the single update in which he finishes a meal or a drink, so the scene can empty the bowl and feed the cat. */
  event: 'ate' | 'drank' | null;
  /** The seat he has claimed: heading for it, or sitting on it (so nobody else takes it). */
  seatId: string | null;
  /** Draw him at this depth, if set (sitting on furniture, he goes in front of its back and behind its front). */
  depth: number | null;
}

/** Where a cat stands to use a bowl, and which way he faces to reach it. */
export interface BowlSpot {
  x: number;
  y: number;
  facing: 1 | -1;
}

/**
 * What the cat can see of the café right now: how hungry he is, and a bowl spot for each bowl that
 * has something in it (null when empty). Supplied by the scene on every update.
 */
export interface AutonomyContext {
  hunger: number;
  food: BowlSpot | null;
  water: BowlSpot | null;
  /** Where the other cats are, and where they are heading: he picks somewhere else to go. */
  others?: { x: number; y: number }[];
  /** A place he is posted to work at: he goes there (if he can walk straight to it) and stays until it is withdrawn. */
  post?: BowlSpot | null;
  /** He is due a rest: he naps rather than wandering. */
  rest?: boolean;
  /** Seats that are free right now (nobody on them or heading for them). He may hop onto one that suits him. */
  seats?: Seat[];
}

/** Hungry-neutral and no bowls: a cat that behaves as he always has. */
export const NO_CONTEXT: AutonomyContext = { hunger: NEUTRAL_HUNGER, food: null, water: null };

export interface Layout {
  bounds: Rect;
  obstacles: Rect[];
}

/** Choose an index by weight. `r` is a uniform random number in [0, 1). */
export function pickWeighted(weights: number[], r: number): number {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return 0;
  let acc = 0;
  for (let i = 0; i < weights.length; i++) {
    acc += weights[i] / total;
    if (r < acc) return i;
  }
  return weights.length - 1;
}

/** How a cat chooses where to wander (see CatTraits.wanderRange and homePull). All optional: none of it changes the default. */
export interface WaypointStyle {
  /** Never further than this from where he starts the walk. */
  maxDist?: number;
  /** Sometimes (homePull) pick somewhere within homeRadius of his favourite spot instead. */
  home?: { x: number; y: number };
  homePull?: number;
  homeRadius?: number;
  /** Keep at least avoidDist from each of these points. */
  avoid?: { x: number; y: number }[];
  avoidDist?: number;
}

/**
 * A walk target that is far enough, inside the walkable area, outside every obstacle, with a clear
 * straight line to it. Null if none is found after a few tries (he just keeps sitting).
 */
export function pickWaypoint(
  from: { x: number; y: number },
  layout: Layout,
  minDist: number,
  rng: () => number,
  tries = 16,
  style: WaypointStyle = {},
): { x: number; y: number } | null {
  const b = layout.bounds;
  // Some walks stay close to home. (Only draws a random number when this cat has a home pull.)
  const stayHome = !!style.home && (style.homePull ?? 0) > 0 && rng() < (style.homePull ?? 0);
  for (let i = 0; i < tries; i++) {
    const x = b.x + rng() * b.w;
    const y = b.y + rng() * b.h;
    if (Math.hypot(x - from.x, y - from.y) < minDist) continue;
    if (style.maxDist !== undefined && Math.hypot(x - from.x, y - from.y) > style.maxDist) continue;
    if (stayHome && style.home && Math.hypot(x - style.home.x, y - style.home.y) > (style.homeRadius ?? 120)) continue;
    if (style.avoid?.some((o) => Math.hypot(x - o.x, y - o.y) < (style.avoidDist ?? 70))) continue;
    if (layout.obstacles.some((o) => pointInRect(o, x, y) || segmentIntersectsRect(from.x, from.y, x, y, o))) continue;
    return { x, y };
  }
  return null;
}

/**
 * What a cat does when nobody is touching it: sit, wander, nap. Pure (no Phaser, injected clock and
 * random numbers) so it can be tested. Choices are weighted by personality (activity, sleepiness) and
 * by energy: walking tires him, sleeping restores him, and a tired cat is much more likely to nap.
 *
 * Hunger shapes it too, as a mood and never an obligation: a hungry cat goes to the food bowl (if it has
 * something in it and he can walk there) and is a little less keen to wander; any cat may stop for a drink.
 *
 * While `busy` (being petted, or just after) he stops whatever he was doing and stays put.
 */
export class Autonomy {
  state: AutoState = 'sit';
  x: number;
  y: number;
  /** His favourite spot: where he started. */
  readonly home: { x: number; y: number };
  facing: 1 | -1 = 1;
  energy: number;

  private until = -1;
  private target: { x: number; y: number } | null = null;
  private lastT: number | null = null;
  /** What a walk in progress is for: a bowl, or nothing in particular. */
  private purpose: 'food' | 'water' | 'seat' | null = null;
  /** Further stops after the current target (onto a seat from its approach). */
  private route: { x: number; y: number }[] = [];
  private seat: Seat | null = null;
  private perchSleeping = false;
  private spot: BowlSpot | null = null;
  /** Speed of the walk in progress: his pace, varied a little for each walk. */
  private speed = 0;
  private eatingFrom: 'food' | 'water' | null = null;
  private event: 'ate' | 'drank' | null = null;

  constructor(
    private readonly cfg: AutonomyConfig,
    private readonly traits: CatTraits,
    private readonly layout: Layout,
    start: { x: number; y: number },
    private readonly rng: () => number = Math.random,
    private readonly needs: NeedsConfig = TUNING.needs,
    /** Wait this long before his first move, so cats that are created together do not all set off together. */
    private readonly startDelayMs = 0,
  ) {
    this.x = start.x;
    this.y = start.y;
    this.home = { x: start.x, y: start.y };
    this.speed = cfg.walkSpeed * traits.pace;
    this.energy = cfg.startEnergy;
  }

  /** Put him somewhere else at once (furniture was placed where he stood) and let him decide afresh. */
  relocate(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.state = 'sit';
    this.target = null;
    this.purpose = null;
    this.spot = null;
    this.eatingFrom = null;
    this.until = -1;
  }

  update(t: number, busy: boolean, ctx: AutonomyContext = NO_CONTEXT): AutoOutput {
    const dt = this.lastT === null ? 0 : Math.max(0, t - this.lastT);
    this.lastT = t;
    if (this.until < 0) this.until = t + this.sitDuration() + this.startDelayMs;
    this.event = null;

    if (busy) {
      // Touched: drop everything. Wake up, stop walking or eating, stay put a moment after the touch ends.
      // Hopping off a seat, he lands on its approach, on clear floor.
      if (this.seat) this.hopOff();
      this.state = 'sit';
      this.target = null;
      this.purpose = null;
      this.route = [];
      this.eatingFrom = null;
      this.until = t + this.cfg.busyGraceMs;
    } else {
      this.step(t, dt, ctx);
    }
    this.updateEnergy(dt);
    return {
      state: this.state,
      anim: this.anim(),
      x: this.x,
      y: this.y,
      facing: this.facing,
      energy: this.energy,
      speed: this.state === 'walk' ? this.speed : 0,
      target: this.state === 'walk' ? this.target : null,
      eatingFrom: this.state === 'eat' ? this.eatingFrom : null,
      event: this.event,
      seatId: this.seat?.id ?? null,
      depth: this.state === 'perch' && this.seat ? this.seat.depth : null,
    };
  }

  private step(t: number, dt: number, ctx: AutonomyContext): void {
    if (ctx.post && this.state === 'perch') this.leaveSeat(); // called to work: down from the seat first
    if (ctx.post && (this.state === 'work' || this.reachable(ctx.post))) this.claimPost(ctx.post);
    else if (this.state === 'work') this.sit(t); // the post is withdrawn: back to his own business
    switch (this.state) {
      case 'work':
        break;

      case 'perch':
        if (t >= this.until || (this.perchSleeping && this.energy >= 0.98)) this.leaveSeat();
        break;

      case 'sit':
        if (t >= this.until) this.decide(t, ctx);
        break;

      case 'walk': {
        const target = this.target;
        if (!target) {
          this.sit(t);
          break;
        }
        const dx = target.x - this.x;
        const dy = target.y - this.y;
        const dist = Math.hypot(dx, dy);
        const stepLen = (this.speed * dt) / 1000;
        if (Math.abs(dx) > 0.5) this.facing = dx > 0 ? 1 : -1;
        if (dist <= stepLen) {
          this.x = target.x;
          this.y = target.y;
          const next = this.route.shift();
          if (next) this.target = next; // on to the next stop (from a seat's approach onto the seat)
          else if (this.purpose === 'seat' && this.seat) this.startPerch(t, this.seat);
          else if ((this.purpose === 'food' || this.purpose === 'water') && this.spot) this.startEating(t, this.purpose, this.spot);
          else this.sit(t);
        } else {
          this.x += (dx / dist) * stepLen;
          this.y += (dy / dist) * stepLen;
        }
        break;
      }

      case 'sleep':
        if (t >= this.until || this.energy >= 0.98) this.sit(t);
        break;

      case 'eat':
        if (t >= this.until) {
          this.event = this.eatingFrom === 'food' ? 'ate' : 'drank';
          this.sit(t);
        }
        break;
    }
  }

  private decide(t: number, ctx: AutonomyContext): void {
    const c = this.cfg;
    const e = this.energy;
    const walk = c.walkWeight * this.traits.activity * activityFactor(ctx.hunger) * (e > 0.25 ? 1 : 0.2);
    const sleep = c.sleepWeight * this.traits.sleepiness * (1.4 - e) * (e < 0.2 ? 4 : 1) * (e < 0.85 ? 1 : 0.15) * (ctx.rest ? c.restSleepBoost : 1);
    const again = c.sitAgainWeight;
    // A hungry cat wants his food; any cat may fancy a drink. Only bowls he can actually reach count.
    const food = ctx.food && this.reachable(ctx.food) ? c.eatWeight * foodDrive(ctx.hunger, this.needs) : 0;
    const water = ctx.water && this.reachable(ctx.water) ? c.drinkWeight : 0;

    const pick = this.chooseSeat(ctx);
    const seatWeight = pick ? c.seatWeight * pick.fit * (ctx.rest ? 2 : 1) : 0;

    const choice = pickWeighted([walk, sleep, again, food, water, seatWeight], this.rng());
    if (choice === 5 && pick) {
      this.goToSeat(pick.seat);
      return;
    }
    if (choice === 3 && ctx.food) {
      this.goTo(ctx.food, 'food');
      return;
    }
    if (choice === 4 && ctx.water) {
      this.goTo(ctx.water, 'water');
      return;
    }
    if (choice === 0) {
      const wp = pickWaypoint(this, this.layout, c.minWalkDist, this.rng, 16, {
        maxDist: this.traits.wanderRange,
        home: this.home,
        homePull: this.traits.homePull,
        homeRadius: c.homeRadius,
        avoid: ctx.others,
        avoidDist: c.avoidDist,
      });
      if (wp) {
        this.state = 'walk';
        this.target = wp;
        this.speed = this.walkSpeed();
        return;
      }
    } else if (choice === 1) {
      this.state = 'sleep';
      this.until = t + this.between(c.sleepMinMs, c.sleepMaxMs);
      return;
    }
    this.sit(t);
  }

  /**
   * The free seat he fancies most: the best match for what he likes, reachable in a straight walk to its approach. Any seat
   * will do a little; one that suits him is much more tempting. Null if there is none.
   */
  private chooseSeat(ctx: AutonomyContext): { seat: Seat; fit: number } | null {
    let best: { seat: Seat; fit: number; score: number } | null = null;
    for (const seat of ctx.seats ?? []) {
      if (!this.reachable(seat.approach)) continue;
      const i = this.traits.seatLikes.findIndex((tag) => seat.tags.includes(tag));
      const fit = i < 0 ? 0.12 : i === 0 ? 1 : i === 1 ? 0.7 : 0.5;
      const score = fit + this.rng() * 0.1;
      if (!best || score > best.score) best = { seat, fit, score };
    }
    return best;
  }

  /** Walk to the seat's approach, then step onto it. */
  private goToSeat(seat: Seat): void {
    this.speed = this.walkSpeed();
    this.state = 'walk';
    this.target = { x: seat.approach.x, y: seat.approach.y };
    this.route = [{ x: seat.x, y: seat.y }];
    this.purpose = 'seat';
    this.seat = seat;
    this.spot = null;
  }

  /** Settle on the seat, and doze if he is tired or sleepy, otherwise sit and watch the room. */
  private startPerch(t: number, seat: Seat): void {
    this.state = 'perch';
    this.facing = seat.facing;
    this.target = null;
    this.purpose = null;
    const sleepy = Math.min(0.9, 0.25 * this.traits.sleepiness + (1 - this.energy) * 0.8);
    this.perchSleeping = this.rng() < sleepy;
    this.until = t + this.between(this.cfg.perchMinMs, this.cfg.perchMaxMs);
  }

  /** Step down from the seat to its approach, and carry on from there. */
  private leaveSeat(): void {
    const seat = this.seat;
    this.seat = null;
    this.perchSleeping = false;
    if (!seat) return;
    this.state = 'walk';
    this.target = { x: seat.approach.x, y: seat.approach.y };
    this.route = [];
    this.purpose = null;
    this.speed = this.walkSpeed();
  }

  /** Jump off at once, onto the seat's approach (touched, or the seat is gone). */
  private hopOff(): void {
    const seat = this.seat;
    this.seat = null;
    this.perchSleeping = false;
    if (seat) {
      this.x = seat.approach.x;
      this.y = seat.approach.y;
    }
  }

  /** Where he should be remembered as being: on the floor beside his seat, not inside the furniture. */
  restPosition(): { x: number; y: number } {
    const onIt = this.state === 'perch' || (this.state === 'walk' && this.target?.x === this.seat?.x && this.target?.y === this.seat?.y);
    return this.seat && onIt ? { x: this.seat.approach.x, y: this.seat.approach.y } : { x: this.x, y: this.y };
  }

  /** A clear straight walk from where he is to the bowl's spot, around no furniture. */
  private reachable(spot: { x: number; y: number }): boolean {
    const o = this.layout.obstacles;
    return !o.some((r) => pointInRect(r, spot.x, spot.y) || segmentIntersectsRect(this.x, this.y, spot.x, spot.y, r));
  }

  /** This walk's speed: his own pace, varied a little each time (only draws a random number if he varies). */
  private walkSpeed(): number {
    const j = this.traits.paceJitter;
    return this.cfg.walkSpeed * this.traits.pace * (j > 0 ? 1 + (this.rng() * 2 - 1) * j : 1);
  }

  private goTo(spot: BowlSpot, purpose: 'food' | 'water'): void {
    this.speed = this.walkSpeed();
    this.state = 'walk';
    this.target = { x: spot.x, y: spot.y };
    this.purpose = purpose;
    this.spot = spot;
  }

  /** Head for the post, and once there stand at it, facing the way it says. Interrupts whatever he was doing. */
  private claimPost(post: BowlSpot): void {
    if (this.state === 'work') return;
    this.eatingFrom = null;
    if (Math.hypot(post.x - this.x, post.y - this.y) <= 0.5) {
      this.x = post.x;
      this.y = post.y;
      this.state = 'work';
      this.facing = post.facing;
      this.target = null;
      this.purpose = null;
      return;
    }
    if (this.state !== 'walk' || this.target?.x !== post.x || this.target?.y !== post.y || this.purpose) {
      this.state = 'walk';
      this.target = { x: post.x, y: post.y };
      this.purpose = null;
      this.spot = null;
      this.speed = this.walkSpeed();
    }
  }

  private startEating(t: number, from: 'food' | 'water', spot: BowlSpot): void {
    this.state = 'eat';
    this.eatingFrom = from;
    this.facing = spot.facing;
    this.target = null;
    this.purpose = null;
    this.until = t + (from === 'food' ? this.cfg.eatMs : this.cfg.drinkMs);
  }

  private sit(t: number): void {
    this.state = 'sit';
    this.target = null;
    this.purpose = null;
    this.eatingFrom = null;
    this.until = t + this.sitDuration();
  }

  private sitDuration(): number {
    return this.between(this.cfg.sitMinMs, this.cfg.sitMaxMs) * this.traits.sitScale;
  }

  private between(a: number, b: number): number {
    return a + this.rng() * (b - a);
  }

  private updateEnergy(dt: number): void {
    const c = this.cfg;
    const perSec =
      this.state === 'sleep' || (this.state === 'perch' && this.perchSleeping) ? c.gainSleepPerSec : this.state === 'walk' ? -c.drainWalkPerSec : this.state === 'work' ? -c.drainWorkPerSec : -c.drainSitPerSec;
    this.energy = Math.min(1, Math.max(0, this.energy + (perSec * dt) / 1000));
  }

  private anim(): 'idle' | 'walk' | 'sleep' | 'eat' {
    if (this.state === 'perch') return this.perchSleeping ? 'sleep' : 'idle';
    return this.state === 'walk' ? 'walk' : this.state === 'sleep' ? 'sleep' : this.state === 'eat' ? 'eat' : 'idle';
  }
}
