import type { PetState } from './PettingSystem';
import type { CatTraits } from '../data/cats';
import type { ComfortConfig, PettingConfig } from '../tuning';

export type PetPhase = 'idle' | 'relaxed' | 'rolling' | 'belly' | 'unrolling';

export interface PetOutput {
  phase: PetPhase;
  /** Which animation to show. */
  anim: 'idle' | 'relaxed' | 'roll' | 'belly';
  /** Play `anim` backwards (the roll back). */
  reverse: boolean;
  /** Animation speed: he kneads and wiggles faster the more he enjoys it. */
  timeScale: number;
  /** 0..1, how comfortable he is right now (distinct from long-term friendship). */
  comfort: number;
  /** True for the single update in which he starts rolling over. */
  justStartedRolling: boolean;
}

/**
 * The cat's response to being petted, as a small state machine. Pure: no Phaser, no clock of its own.
 *
 *   idle -> relaxed       settles in once petting is enjoyable
 *   relaxed -> rolling    when comfortable enough, by chance (Mochi: often), never right after a roll
 *   rolling -> belly      after the roll animation
 *   belly -> unrolling    when the rub stops for a while, comfort fades, or he has had enough
 *   unrolling -> relaxed  after the roll-back animation
 *   relaxed -> idle       when things have been calm for a while
 *
 * Comfort is short-term (this session of petting); friendship is separate and arrives in Phase 2.
 */
export class PetBehaviour {
  phase: PetPhase = 'idle';
  comfort = 0;

  private lastT: number | null = null;
  private phaseSince = 0;
  private calmSince: number | null = null;
  private lastRubAt = 0;
  private lastRollEnd = -Infinity;

  constructor(
    private readonly comfortCfg: ComfortConfig,
    private readonly pettingCfg: PettingConfig,
    private readonly traits: CatTraits,
    private readonly rng: () => number = Math.random,
  ) {}

  update(t: number, pet: PetState): PetOutput {
    const dt = this.lastT === null ? 0 : Math.max(0, t - this.lastT);
    this.lastT = t;
    const cc = this.comfortCfg;
    let justStartedRolling = false;

    // Comfort builds while he is being touched on the cat, and slowly fades otherwise.
    if (pet.touching && pet.zone) {
      this.comfort += cc.gainPerSec * this.traits.comfortGain * pet.intensity * (dt / 1000);
    } else {
      this.comfort -= cc.decayPerSec * (dt / 1000);
    }
    this.comfort = Math.min(1, Math.max(0, this.comfort));

    const enjoying =
      pet.touching && pet.zone !== null && pet.zone !== 'paws' && pet.intensity >= this.pettingCfg.relaxThreshold;

    switch (this.phase) {
      case 'idle':
        if (enjoying) this.enter('relaxed', t);
        break;

      case 'relaxed':
        if (enjoying) {
          this.calmSince = null;
          const canRoll =
            this.comfort >= cc.rollComfort &&
            t - this.lastRollEnd >= cc.rollCooldownMs &&
            (pet.zone === 'head' || pet.zone === 'chin' || pet.zone === 'back');
          if (canRoll && this.rng() < this.traits.rollChancePerSec * (dt / 1000)) {
            this.enter('rolling', t);
            justStartedRolling = true;
          }
        } else {
          this.calmSince ??= t;
          if (t - this.calmSince >= this.pettingCfg.calmDelayMs && pet.intensity < 0.08) this.enter('idle', t);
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

    return this.output(pet, justStartedRolling);
  }

  private enter(phase: PetPhase, t: number): void {
    this.phase = phase;
    this.phaseSince = t;
    if (phase === 'relaxed') this.calmSince = null;
  }

  private output(pet: PetState, justStartedRolling: boolean): PetOutput {
    const lively = 0.8 + pet.intensity * 1.2;
    const base = { phase: this.phase, comfort: this.comfort, justStartedRolling };
    switch (this.phase) {
      case 'idle':
        return { ...base, anim: 'idle', reverse: false, timeScale: 1 };
      case 'relaxed':
        return { ...base, anim: 'relaxed', reverse: false, timeScale: lively };
      case 'rolling':
        return { ...base, anim: 'roll', reverse: false, timeScale: 1 };
      case 'belly':
        return { ...base, anim: 'belly', reverse: false, timeScale: lively };
      case 'unrolling':
        return { ...base, anim: 'roll', reverse: true, timeScale: 1 };
    }
  }
}
