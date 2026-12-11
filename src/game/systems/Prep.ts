import type { Sound, Step } from '../data/recipes';

/** What happened because of a tap. */
export interface TapResult {
  /** The tap did something (it was not a tap during a waiting step). */
  counted: boolean;
  /** The step this tap finished, if it did. */
  stepDone: boolean;
  /** The sound to play for a counted tap. */
  sound: Sound | null;
}

/**
 * One stage of a dish being made at a station: its steps in order. Tapping during a `tap` step counts towards it; a `wait` step
 * passes by itself with time. Tapping at the wrong moment does nothing at all (it never spoils the dish).
 * Pure, and time only passes in `update`.
 */
/** Returned from `Prep.update` when a timed tap step expires without a tap. */
export interface StepExpired {
  kind: 'repeat' | 'restart';
  message: string;
}

export class Prep {
  private stepIndex = 0;
  private taps = 0;
  private waitedMs = 0;
  private idleMs = 0;

  constructor(readonly recipe: { steps: Step[] }) {}

  /** Which step he is on (0-based), how many taps it has had, and how many steps there are. */
  get index(): number {
    return this.stepIndex;
  }

  get tapsDone(): number {
    return this.taps;
  }

  get stepCount(): number {
    return this.recipe.steps.length;
  }

  get done(): boolean {
    return this.stepIndex >= this.recipe.steps.length;
  }

  get step(): Step | null {
    return this.recipe.steps[this.stepIndex] ?? null;
  }

  /** What to tell the player right now. */
  get prompt(): string {
    const s = this.step;
    if (!s) return 'Done!';
    return s.kind === 'tap' && s.taps > 1 ? `${s.prompt} ${this.taps}/${s.taps}` : s.prompt;
  }

  /** True while the station is waiting for the player (rather than doing something by itself). */
  get wantsTap(): boolean {
    return this.step?.kind === 'tap';
  }

  /** How far along the whole dish is, 0..1. */
  get progress(): number {
    const steps = this.recipe.steps;
    const part = this.step ? (this.step.kind === 'tap' ? this.taps / this.step.taps : this.waitedMs / this.step.ms) : 0;
    return Math.min(1, (this.stepIndex + part) / steps.length);
  }

  /** How far through the current step, 0..1 (what a steaming bar shows). */
  get stepProgress(): number {
    const s = this.step;
    if (!s) return 1;
    return Math.min(1, s.kind === 'tap' ? this.taps / s.taps : this.waitedMs / s.ms);
  }

  /** Remaining fraction (1..0) on a timed tap step, or null when the step has no timeout. */
  get timeoutLeft(): number | null {
    const s = this.step;
    if (!s || s.kind !== 'tap' || !s.timeout) return null;
    return Math.max(0, 1 - this.idleMs / s.timeout.ms);
  }

  tap(): TapResult {
    const s = this.step;
    if (!s || s.kind !== 'tap') return { counted: false, stepDone: false, sound: null };
    this.taps++;
    this.idleMs = 0;
    if (this.taps >= s.taps) {
      this.next();
      return { counted: true, stepDone: true, sound: s.sound };
    }
    return { counted: true, stepDone: false, sound: s.sound };
  }

  update(dtMs: number): StepExpired | null {
    const s = this.step;
    if (!s) return null;
    if (s.kind === 'wait') {
      this.waitedMs += dtMs;
      if (this.waitedMs >= s.ms) this.next();
      return null;
    }
    if (!s.timeout) return null;
    this.idleMs += dtMs;
    if (this.idleMs >= s.timeout.ms) {
      const expired: StepExpired = { kind: s.timeout.onExpire, message: s.timeout.message };
      this.stepIndex = s.timeout.onExpire === 'repeat' ? Math.max(0, this.stepIndex - 1) : 0;
      this.taps = 0;
      this.waitedMs = 0;
      this.idleMs = 0;
      return expired;
    }
    return null;
  }

  private next(): void {
    this.stepIndex++;
    this.taps = 0;
    this.waitedMs = 0;
    this.idleMs = 0;
  }
}
