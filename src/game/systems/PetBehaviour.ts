import type { PetState } from './PettingSystem';
import type { CatTraits } from '../data/cats';
import { comfortFactor } from './Needs';
import { TUNING, type ComfortConfig, type PersonalityConfig, type PettingConfig } from '../tuning';

export type PetPhase = 'idle' | 'relaxed' | 'rolling' | 'belly' | 'unrolling' | 'wary' | 'playing';

/** A one-off thing a cat does in response to being touched, for the screen to act out. */
export type PetReaction =
  | 'flinch' // a shy cat backs away from a new touch
  | 'dash' // a mischievous cat runs off to play
  | 'grab' // a playful cat grabs a finger on his paws
  | 'pull-away'; // a shy cat pulls his paws away from a belly-up touch

export interface PetOutput {
  phase: PetPhase;
  /** Which animation to show. */
  anim: 'idle' | 'relaxed' | 'roll' | 'belly' | 'walk';
  /** Play `anim` backwards (the roll back). */
  reverse: boolean;
  /** Animation speed: he kneads and wiggles faster the more he enjoys it. */
  timeScale: number;
  /** 0..1, how comfortable he is right now (distinct from long-term friendship). */
  comfort: number;
  /** True for the single update in which he starts rolling over. */
  justStartedRolling: boolean;
  /** Set for the single update in which a reaction starts. */
  reaction: PetReaction | null;
  /** True while he is holding a finger with his paws. */
  grabbing: boolean;
}

/**
 * The cat's response to being petted, as a small state machine. Pure: no Phaser, no clock of its own.
 *
 *   idle -> relaxed       settles in once petting is enjoyable
 *   relaxed -> rolling    when comfortable enough AND trusting enough, by chance
 *   rolling -> belly      after the roll animation
 *   belly -> unrolling    when the rub stops for a while, comfort fades, or he has had enough
 *   unrolling -> relaxed  after the roll-back animation
 *   relaxed -> idle       when things have been calm for a while
 *
 * Personality (CatTraits) bends this, and trust (from friendship, 0..1) softens shyness:
 *   shy       a new touch can make him back away (idle/relaxed -> wary -> idle); he warms up more slowly,
 *             will not roll over until he trusts you, and pulls his paws away from belly-up touches
 *   mischief  while enjoying, he may run off to play (relaxed -> playing -> relaxed)
 *   grab      touching his paws when he is on his back may make him grab the finger
 *   affection long, slow strokes build comfort faster
 *   rollComfort / rollMinTrust  how readily he rolls over (a low rollComfort makes it a surprise)
 *
 * Comfort is short-term (this session of petting); friendship is long-term and lives elsewhere.
 */
export class PetBehaviour {
  phase: PetPhase = 'idle';
  comfort = 0;

  private lastT: number | null = null;
  private phaseSince = 0;
  private calmSince: number | null = null;
  private lastRubAt = 0;
  private lastRollEnd = -Infinity;
  private wasTouching = false;
  private lastFlinchAt = -Infinity;
  private lastMischiefAt = -Infinity;
  private grabUntil = -Infinity;

  constructor(
    private readonly comfortCfg: ComfortConfig,
    private readonly pettingCfg: PettingConfig,
    private readonly traits: CatTraits,
    private readonly rng: () => number = Math.random,
    private readonly personality: PersonalityConfig = TUNING.personality,
  ) {}

  /**
   * `trust` is 0..1 (from friendship). The default of 1 means "fully trusted": shyness has no effect.
   * `happiness` is 0..1 (from his needs): a happy cat warms up to petting faster. The default of 0.5 changes nothing.
   */
  update(t: number, pet: PetState, trust = 1, happiness = 0.5): PetOutput {
    const dt = this.lastT === null ? 0 : Math.max(0, t - this.lastT);
    this.lastT = t;
    const cc = this.comfortCfg;
    const pc = this.personality;
    const tr = this.traits;
    let justStartedRolling = false;
    let reaction: PetReaction | null = null;

    const began = pet.touching && !this.wasTouching; // a finger has just touched down
    this.wasTouching = pet.touching;

    // A shy cat may back away from a new touch, unless he has done so recently.
    if (
      began &&
      (this.phase === 'idle' || this.phase === 'relaxed') &&
      tr.shyness > 0 &&
      t - this.lastFlinchAt >= pc.flinchCooldownMs &&
      this.rng() < tr.shyness * (1 - trust)
    ) {
      this.enter('wary', t);
      this.lastFlinchAt = t;
      reaction = 'flinch';
    }

    // While backing away or running off to play he is not receptive to petting.
    const receptive = this.phase !== 'wary' && this.phase !== 'playing';

    // Comfort builds while he is touched on the cat (more slowly if he is shy with you, faster for long
    // strokes if he is affectionate), and slowly fades otherwise.
    if (receptive && pet.touching && pet.zone) {
      const warmth = 1 - tr.shyness * (1 - trust);
      const stroke = pet.gesture === 'stroke' ? 1 + tr.affection : 1;
      this.comfort += cc.gainPerSec * tr.comfortGain * warmth * stroke * comfortFactor(happiness) * pet.intensity * (dt / 1000);
    } else {
      this.comfort -= cc.decayPerSec * (dt / 1000);
    }
    this.comfort = Math.min(1, Math.max(0, this.comfort));

    const enjoying =
      receptive &&
      pet.touching &&
      pet.zone !== null &&
      pet.zone !== 'paws' &&
      pet.intensity >= this.pettingCfg.relaxThreshold;

    switch (this.phase) {
      case 'idle':
        if (enjoying) this.enter('relaxed', t);
        break;

      case 'relaxed':
        if (enjoying) {
          this.calmSince = null;
          if (tr.mischief > 0 && t - this.lastMischiefAt >= pc.mischiefCooldownMs && this.rng() < tr.mischief * (dt / 1000)) {
            this.enter('playing', t);
            this.lastMischiefAt = t;
            reaction = 'dash';
            break;
          }
          const canRoll =
            this.comfort >= tr.rollComfort &&
            trust >= tr.rollMinTrust &&
            t - this.lastRollEnd >= cc.rollCooldownMs &&
            (pet.zone === 'head' || pet.zone === 'chin' || pet.zone === 'back');
          if (canRoll && this.rng() < tr.rollChancePerSec * (dt / 1000)) {
            this.enter('rolling', t);
            justStartedRolling = true;
          }
        } else {
          this.calmSince ??= t;
          if (t - this.calmSince >= this.pettingCfg.calmDelayMs && pet.intensity < 0.08) this.enter('idle', t);
        }
        break;

      case 'wary':
        if (t - this.phaseSince >= pc.waryMs) this.enter('idle', t);
        break;

      case 'playing':
        if (t - this.phaseSince >= pc.playMs) {
          this.enter('relaxed', t);
          this.calmSince = t;
        }
        break;

      case 'rolling':
        if (t - this.phaseSince >= cc.rollMs) {
          this.enter('belly', t);
          this.lastRubAt = t;
        }
        break;

      case 'belly': {
        if (pet.touching && pet.zone === 'belly' && pet.intensity >= cc.rubIntensity) this.lastRubAt = t;

        // A touch on his waving paws: a shy cat pulls away, a playful one grabs the finger.
        const onPaws = pet.touching && pet.zone === 'paws' && pet.intensity >= 0.15;
        if (onPaws && tr.shyness * (1 - trust) > pc.pullAwayThreshold) {
          this.enter('unrolling', t);
          reaction = 'pull-away';
          break;
        }
        if (onPaws && tr.grab > 0 && t >= this.grabUntil && this.rng() < tr.grab * (dt / 1000)) {
          this.grabUntil = t + pc.grabMs;
          reaction = 'grab';
        }

        const tired = t - this.phaseSince >= cc.bellyMaxMs;
        const unattended = t - this.lastRubAt >= cc.bellyLingerMs;
        if (tired || unattended || this.comfort < cc.unrollComfort) this.enter('unrolling', t);
        break;
      }

      case 'unrolling':
        if (t - this.phaseSince >= cc.rollMs) {
          this.lastRollEnd = t;
          this.enter('relaxed', t);
          this.calmSince = t;
        }
        break;
    }

    return this.output(t, pet, justStartedRolling, reaction);
  }

  private enter(phase: PetPhase, t: number): void {
    this.phase = phase;
    this.phaseSince = t;
    if (phase === 'relaxed') this.calmSince = null;
  }

  private output(t: number, pet: PetState, justStartedRolling: boolean, reaction: PetReaction | null): PetOutput {
    const lively = 0.8 + pet.intensity * 1.2;
    const grabbing = this.phase === 'belly' && t < this.grabUntil;
    const base = { phase: this.phase, comfort: this.comfort, justStartedRolling, reaction, grabbing };
    const pc = this.personality;
    switch (this.phase) {
      case 'idle':
        return { ...base, anim: 'idle', reverse: false, timeScale: 1 };
      case 'relaxed':
        return { ...base, anim: 'relaxed', reverse: false, timeScale: lively };
      case 'rolling':
        return { ...base, anim: 'roll', reverse: false, timeScale: 1 };
      case 'belly':
        return { ...base, anim: 'belly', reverse: false, timeScale: grabbing ? pc.grabTimeScale : lively };
      case 'unrolling':
        return { ...base, anim: 'roll', reverse: true, timeScale: 1 };
      case 'playing':
        return { ...base, anim: 'walk', reverse: false, timeScale: 1 };
      case 'wary': {
        // Walk away, stand and watch, walk back.
        const since = t - this.phaseSince;
        const walking = since < pc.waryAwayMs || since >= pc.waryMs - pc.waryBackMs;
        return { ...base, anim: walking ? 'walk' : 'idle', reverse: false, timeScale: 1 };
      }
    }
  }
}
