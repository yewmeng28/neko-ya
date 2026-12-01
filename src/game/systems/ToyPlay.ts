import type { PlayConfig } from '../tuning';

/** The toy the wand mode is built around, matched against each cat's favourite toy. */
export const WAND_NAME = 'Feather wand';

export type ToyPhase = 'idle' | 'watch' | 'chase' | 'pounce' | 'tired';

/** The feather: where it is, how fast the finger is moving it, and how high above the cat's feet it is. */
export interface ToyInput {
  x: number;
  speed: number;
  height: number;
}

export interface ToyCat {
  x: number;
  /** 0..1 (CatState.energy): chasing spends it. */
  energy: number;
  /** How playful he is (CatTraits.activity). */
  activity: number;
  /** How shy he is, and how much he trusts you: a shy cat does not romp with someone he does not trust. */
  shyness: number;
  trust: number;
  /** The ends of where he can walk. A feather beyond them is something he looks at but cannot go to. */
  minX?: number;
  maxX?: number;
}

export interface ToyOutput {
  phase: ToyPhase;
  /** Horizontal velocity to move the cat at, px/s (signed). */
  vx: number;
  /** Which way to face, or null to keep facing as he is. */
  facing: 1 | -1 | null;
  /** True for the single update in which a pounce starts. */
  pounce: boolean;
  /** How high to hop on this pounce, in px (0 when not starting one). */
  hop: number;
  /** True for the single update in which he runs out of puff. */
  tiredNow: boolean;
  /** 0..1, how worked up he is about the feather. */
  excitement: number;
  /** Energy spent this update (subtract it from the cat's energy). */
  energyCost: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * How readily this cat gets into the game, 0..1.5: playful cats (Mochi 1.3, Kuro 1.6) more than calm ones
 * (Yuki 0.55), and a shy cat who does not trust you yet hardly at all. Trust brings her round.
 */
export function engagement(cat: Pick<ToyCat, 'activity' | 'shyness' | 'trust'>): number {
  const warmth = 1 - cat.shyness * (1 - cat.trust) * 0.8;
  return clamp((cat.activity / 1.3) * warmth, 0, 1.5);
}

/** What one pounce earns: happiness and friendship, more with his favourite toy. */
export function pounceReward(favouriteToy: string, cfg: PlayConfig): { happiness: number; friendship: number } {
  const m = favouriteToy === WAND_NAME ? cfg.favouriteMultiplier : 1;
  return { happiness: cfg.pounceHappiness * m, friendship: cfg.pounceFriendship * m };
}

/**
 * A cat playing with a feather wand. Pure: no Phaser, injected random numbers and a time step.
 *
 *   idle     no feather
 *   watch    the feather is there but he is not (yet) interested, or he is next to it: he just looks
 *   chase    excited, he goes after it
 *   pounce   close and the feather flicks: a quick hop and a small lunge (the screen acts out the hop)
 *   tired    worn out, he rests until he has his energy back
 *
 * Excitement builds only while the feather MOVES, so a still feather gets a stare and a lively one a chase.
 *
 * Movement is deliberately steady, because a cat that jerks about with every wiggle of a finger looks like a cursor, not a cat:
 * he follows a smoothed feather rather than the raw finger, has hysteresis on starting, stopping and turning round, speeds up
 * and slows down gradually, eases in as he arrives, and does not change his mind between chasing and watching more than a few
 * times a second.
 */
export class ToyPlay {
  excitement = 0;
  phase: ToyPhase = 'idle';

  private vx = 0;
  private targetX: number | null = null;
  private moving = false;
  private facing: 1 | -1 | null = null;
  private shownFor = 0;
  private pounceLeft = 0;
  private sincePounce = Infinity;
  private tired = false;

  constructor(
    private readonly cfg: PlayConfig,
    private readonly rng: () => number = Math.random,
  ) {}

  update(dtMs: number, toy: ToyInput | null, cat: ToyCat): ToyOutput {
    const c = this.cfg;
    const dt = dtMs / 1000;
    const eng = engagement(cat);
    const minX = cat.minX ?? -Infinity;
    const maxX = cat.maxX ?? Infinity;
    let pounce = false;
    let hop = 0;
    let tiredNow = false;
    let energyCost = 0;
    this.sincePounce += dtMs;

    // Worn out? He stops, and only plays again once he has some energy back.
    if (!this.tired && cat.energy < c.tiredBelow) {
      this.tired = true;
      tiredNow = true;
      this.pounceLeft = 0;
    } else if (this.tired && cat.energy >= c.recoverAt) {
      this.tired = false;
    }

    // Excitement: builds while the feather moves, fades when it is still, fades quickly when it is gone.
    if (this.tired || !toy) this.excitement -= c.noToyFallRate * dt;
    else if (toy.speed >= c.moveSpeed) this.excitement += c.riseRate * eng * dt;
    else this.excitement -= c.fallRate * dt;
    this.excitement = Math.min(1, Math.max(0, this.excitement));

    // Where he is heading: a smoothed feather (so a sudden flick does not whip him round), kept within where he can walk.
    if (!toy || this.tired) {
      this.targetX = null;
    } else {
      const raw = clamp(toy.x, minX, maxX);
      this.targetX = this.targetX === null ? raw : this.targetX + (raw - this.targetX) * (1 - Math.exp(-dtMs / c.followMs));
    }

    let wanted: ToyPhase = this.tired ? 'tired' : 'idle';
    let targetV = 0;
    if (!this.tired && toy && this.targetX !== null) {
      const dx = this.targetX - cat.x;
      const dist = Math.abs(dx);
      const dir: 1 | -1 = dx >= 0 ? 1 : -1;

      // Turn to face it only when it is clearly on the other side (or he is going after it), so he does not flip about
      // when the feather is nearly overhead.
      if (this.facing === null ? dist > 4 : dist > c.faceDist || this.moving) this.facing = dir;

      // Set off when it is a good way off, stop when he is close: the gap between the two stops him flickering at the boundary.
      if (this.excitement < c.chaseAt) this.moving = false;
      else if (!this.moving && dist > c.startDist) this.moving = true;
      else if (this.moving && dist <= c.stopDist) this.moving = false;

      const speed = (c.chaseMin + (c.chaseMax - c.chaseMin) * this.excitement) * Math.min(1, 0.6 + 0.4 * eng);
      const ease = clamp(dist / c.easeDist, 0.25, 1); // slow down as he arrives

      const rawDist = Math.abs(clamp(toy.x, minX, maxX) - cat.x);
      if (this.pounceLeft > 0) {
        this.pounceLeft -= dtMs;
        wanted = 'pounce';
        targetV = dist > c.stopDist ? dir * c.chaseMax * 0.55 * Math.min(1, eng) : 0; // a small lunge, not a dash
      } else if (
        this.excitement >= c.chaseAt &&
        rawDist <= c.pounceRange &&
        toy.speed >= c.pounceSpeed &&
        this.sincePounce >= c.pounceCooldownMs &&
        this.rng() < c.pounceChancePerSec * eng * dt
      ) {
        this.pounceLeft = c.pounceMs;
        this.sincePounce = 0;
        wanted = 'pounce';
        pounce = true;
        hop = clamp(toy.height * 0.3, 24, 72);
        energyCost += c.pounceEnergy;
      } else if (this.moving) {
        wanted = 'chase';
        targetV = dir * speed * ease;
      } else {
        wanted = 'watch';
      }
    } else {
      this.moving = false;
      this.pounceLeft = 0;
      if (!toy) this.facing = null;
    }

    // Speed up gradually, and slow down (or turn round) a little faster, but never instantly.
    const braking = Math.abs(targetV) < Math.abs(this.vx) || Math.sign(targetV) !== Math.sign(this.vx);
    const maxStep = (braking ? c.decel : c.accel) * dt;
    this.vx += clamp(targetV - this.vx, -maxStep, maxStep);
    if (Math.abs(this.vx) < 0.5 && targetV === 0) this.vx = 0;
    if (Math.abs(this.vx) > 6) energyCost += c.chaseEnergyPerSec * dt;

    // Do not change his mind between chasing and watching more than a few times a second.
    this.shownFor += dtMs;
    const settled = (p: ToyPhase) => p === 'chase' || p === 'watch';
    if (wanted !== this.phase && (!(settled(wanted) && settled(this.phase)) || this.shownFor >= c.minDwellMs)) {
      this.phase = wanted;
      this.shownFor = 0;
    }

    return { phase: this.phase, vx: this.vx, facing: this.facing, pounce, hop, tiredNow, excitement: this.excitement, energyCost };
  }
}
