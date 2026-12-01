import type { CatTraits } from '../data/cats';
import type { AutonomyConfig } from '../tuning';
import type { Rect } from './hit';
import { pointInRect, segmentIntersectsRect } from './geometry';
import { activityFactor, foodDrive, NEUTRAL_HUNGER } from './Needs';
import { TUNING, type NeedsConfig } from '../tuning';

export type AutoState = 'sit' | 'walk' | 'sleep' | 'eat';

export interface AutoOutput {
  state: AutoState;
  anim: 'idle' | 'walk' | 'sleep' | 'eat';
  x: number;
  y: number;
  facing: 1 | -1;
  energy: number;
  /** What he is eating or drinking from, while he is. */
  eatingFrom: 'food' | 'water' | null;
  /** Set for the single update in which he finishes a meal or a drink, so the scene can empty the bowl and feed the cat. */
  event: 'ate' | 'drank' | null;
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
): { x: number; y: number } | null {
  const b = layout.bounds;
  for (let i = 0; i < tries; i++) {
    const x = b.x + rng() * b.w;
    const y = b.y + rng() * b.h;
    if (Math.hypot(x - from.x, y - from.y) < minDist) continue;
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
  facing: 1 | -1 = 1;
  energy: number;

  private until = -1;
  private target: { x: number; y: number } | null = null;
  private lastT: number | null = null;
  /** What a walk in progress is for: a bowl, or nothing in particular. */
  private purpose: 'food' | 'water' | null = null;
  private spot: BowlSpot | null = null;
  private eatingFrom: 'food' | 'water' | null = null;
  private event: 'ate' | 'drank' | null = null;

  constructor(
    private readonly cfg: AutonomyConfig,
    private readonly traits: CatTraits,
    private readonly layout: Layout,
    start: { x: number; y: number },
    private readonly rng: () => number = Math.random,
    private readonly needs: NeedsConfig = TUNING.needs,
  ) {
    this.x = start.x;
    this.y = start.y;
    this.energy = cfg.startEnergy;
  }

  update(t: number, busy: boolean, ctx: AutonomyContext = NO_CONTEXT): AutoOutput {
    const dt = this.lastT === null ? 0 : Math.max(0, t - this.lastT);
    this.lastT = t;
    if (this.until < 0) this.until = t + this.sitDuration();
    this.event = null;

    if (busy) {
      // Touched: drop everything. Wake up, stop walking or eating, stay put a moment after the touch ends.
      this.state = 'sit';
      this.target = null;
      this.purpose = null;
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
      eatingFrom: this.state === 'eat' ? this.eatingFrom : null,
      event: this.event,
    };
  }

  private step(t: number, dt: number, ctx: AutonomyContext): void {
    switch (this.state) {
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
        const stepLen = (this.cfg.walkSpeed * dt) / 1000;
        if (Math.abs(dx) > 0.5) this.facing = dx > 0 ? 1 : -1;
        if (dist <= stepLen) {
          this.x = target.x;
          this.y = target.y;
          if (this.purpose && this.spot) this.startEating(t, this.purpose, this.spot);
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
    const sleep = c.sleepWeight * this.traits.sleepiness * (1.4 - e) * (e < 0.2 ? 4 : 1) * (e < 0.85 ? 1 : 0.15);
    const again = c.sitAgainWeight;
    // A hungry cat wants his food; any cat may fancy a drink. Only bowls he can actually reach count.
    const food = ctx.food && this.reachable(ctx.food) ? c.eatWeight * foodDrive(ctx.hunger, this.needs) : 0;
    const water = ctx.water && this.reachable(ctx.water) ? c.drinkWeight : 0;

    const choice = pickWeighted([walk, sleep, again, food, water], this.rng());
    if (choice === 3 && ctx.food) {
      this.goTo(ctx.food, 'food');
      return;
    }
    if (choice === 4 && ctx.water) {
      this.goTo(ctx.water, 'water');
      return;
    }
    if (choice === 0) {
      const wp = pickWaypoint(this, this.layout, c.minWalkDist, this.rng);
      if (wp) {
        this.state = 'walk';
        this.target = wp;
        return;
      }
    } else if (choice === 1) {
      this.state = 'sleep';
      this.until = t + this.between(c.sleepMinMs, c.sleepMaxMs);
      return;
    }
    this.sit(t);
  }

  /** A clear straight walk from where he is to the bowl's spot, around no furniture. */
  private reachable(spot: BowlSpot): boolean {
    const o = this.layout.obstacles;
    return !o.some((r) => pointInRect(r, spot.x, spot.y) || segmentIntersectsRect(this.x, this.y, spot.x, spot.y, r));
  }

  private goTo(spot: BowlSpot, purpose: 'food' | 'water'): void {
    this.state = 'walk';
    this.target = { x: spot.x, y: spot.y };
    this.purpose = purpose;
    this.spot = spot;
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
    return this.between(this.cfg.sitMinMs, this.cfg.sitMaxMs);
  }

  private between(a: number, b: number): number {
    return a + this.rng() * (b - a);
  }

  private updateEnergy(dt: number): void {
    const c = this.cfg;
    const perSec =
      this.state === 'sleep' ? c.gainSleepPerSec : this.state === 'walk' ? -c.drainWalkPerSec : -c.drainSitPerSec;
    this.energy = Math.min(1, Math.max(0, this.energy + (perSec * dt) / 1000));
  }

  private anim(): 'idle' | 'walk' | 'sleep' | 'eat' {
    return this.state === 'walk' ? 'walk' : this.state === 'sleep' ? 'sleep' : this.state === 'eat' ? 'eat' : 'idle';
  }
}
