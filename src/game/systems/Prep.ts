import type { InputKind, InputStep, Sound, Step, SwipeDir } from '../data/recipes';

/** What happened because of a tap, a stir, a swipe or a hold. */
export interface TapResult {
  /** The action did something (it was the kind this step wants, and the step is one that needs the player). */
  counted: boolean;
  /** The step this action finished, if it did. */
  stepDone: boolean;
  /** The sound to play for a counted action. */
  sound: Sound | null;
}

/** Returned from `Prep.update` when a timed step expires without the player acting. */
export interface StepExpired {
  kind: 'repeat' | 'restart';
  message: string;
}

const NOTHING: TapResult = { counted: false, stepDone: false, sound: null };
const TURN = Math.PI * 2;

/** Does a swipe in direction `got` satisfy a step that wants `want`? */
export function swipeMatches(want: SwipeDir, got: Exclude<SwipeDir, 'side' | 'vertical' | 'any'>): boolean {
  if (want === 'any') return true;
  if (want === 'vertical') return got === 'up' || got === 'down';
  if (want === 'side') return got === 'left' || got === 'right';
  return want === got;
}

/**
 * One stage of a dish being made at a station: its steps in order. A step is one of four ways to use a finger (tap it, hold it,
 * stir it in circles, swipe across it) or a `wait` that passes by itself. An action of the wrong kind does nothing at all (it never
 * spoils the dish). Pure, and time only passes in `update`.
 */
export class Prep {
  private stepIndex = 0;
  /** Taps or swipes counted so far in this step. */
  private taps = 0;
  private waitedMs = 0;
  private idleMs = 0;
  /** Time spent pressing in a `hold` step, and whether the finger is down right now. */
  private heldMs = 0;
  private pressing = false;
  /** Net rotation so far in a `stir` step (radians, in the direction the player started), and that direction. */
  private swept = 0;
  private stirDir = 0;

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

  /** How the player acts in this step (null for a wait, or when it is all done). */
  get inputKind(): InputKind | null {
    const s = this.step;
    return s && s.kind !== 'wait' ? s.kind : null;
  }

  /** Is the finger pressing right now (in a hold step)? */
  get holding(): boolean {
    return this.pressing && this.step?.kind === 'hold';
  }

  /** How many full circles a stir step needs (0 otherwise), and how far round it is, in turns. */
  get turns(): number {
    const s = this.step;
    return s?.kind === 'stir' ? s.turns : 0;
  }

  get turnsDone(): number {
    return this.swept / TURN;
  }

  /** What to tell the player right now. */
  get prompt(): string {
    const s = this.step;
    if (!s) return 'Done!';
    if (s.kind === 'tap' && s.taps > 1) return `${s.prompt} ${this.taps}/${s.taps}`;
    if (s.kind === 'swipe' && s.count > 1) return `${s.prompt} ${this.taps}/${s.count}`;
    return s.prompt;
  }

  /** True while the station is waiting for the player (rather than doing something by itself). */
  get wantsTap(): boolean {
    const s = this.step;
    return !!s && s.kind !== 'wait';
  }

  /** How far through the current step, 0..1 (what a steaming bar shows). */
  get stepProgress(): number {
    const s = this.step;
    if (!s) return 1;
    switch (s.kind) {
      case 'tap':
        return Math.min(1, this.taps / s.taps);
      case 'swipe':
        return Math.min(1, this.taps / s.count);
      case 'hold':
        return Math.min(1, this.heldMs / s.ms);
      case 'stir':
        return Math.min(1, this.swept / (s.turns * TURN));
      default:
        return Math.min(1, this.waitedMs / s.ms);
    }
  }

  /** How far along the whole stage is, 0..1. */
  get progress(): number {
    if (!this.step) return 1;
    return Math.min(1, (this.stepIndex + this.stepProgress) / this.recipe.steps.length);
  }

  /** Remaining fraction (1..0) on a timed step, or null when the step has no timeout. */
  get timeoutLeft(): number | null {
    const s = this.step;
    if (!s || s.kind === 'wait' || !s.timeout) return null;
    return Math.max(0, 1 - this.idleMs / s.timeout.ms);
  }

  tap(): TapResult {
    const s = this.step;
    if (!s || s.kind !== 'tap') return NOTHING;
    this.taps++;
    this.idleMs = 0;
    return this.finishIf(this.taps >= s.taps, s);
  }

  /** A swipe across the station in a direction. Counts when the step wants a swipe that way. */
  swipe(dir: Exclude<SwipeDir, 'side' | 'vertical' | 'any'>): TapResult {
    const s = this.step;
    if (!s || s.kind !== 'swipe' || !swipeMatches(s.dir, dir)) return NOTHING;
    this.taps++;
    this.idleMs = 0;
    return this.finishIf(this.taps >= s.count, s);
  }

  /**
   * The finger rotated by `angle` radians round the station's middle (positive or negative). The first movement of a stir fixes
   * which way the stirring goes; going back the other way undoes some of it, so scribbling to and fro gets nowhere.
   */
  stir(angle: number): TapResult {
    const s = this.step;
    if (!s || s.kind !== 'stir' || angle === 0 || !Number.isFinite(angle)) return NOTHING;
    if (this.stirDir === 0) this.stirDir = Math.sign(angle);
    this.swept = Math.max(0, this.swept + angle * this.stirDir);
    this.idleMs = 0;
    return this.finishIf(this.swept >= s.turns * TURN, s);
  }

  /** The finger goes down (true) or lifts (false) on a hold step. Time only counts while it is down. */
  press(down: boolean): void {
    this.pressing = down;
  }

  update(dtMs: number): StepExpired | null {
    const s = this.step;
    if (!s) return null;
    if (s.kind === 'wait') {
      this.waitedMs += dtMs;
      if (this.waitedMs >= s.ms) this.next();
      return null;
    }
    if (s.kind === 'hold' && this.pressing) {
      this.heldMs += dtMs;
      this.idleMs = 0;
      if (this.heldMs >= s.ms) {
        this.next();
        return null;
      }
    }
    if (!s.timeout) return null;
    this.idleMs += dtMs;
    if (this.idleMs >= s.timeout.ms) {
      const expired: StepExpired = { kind: s.timeout.onExpire, message: s.timeout.message };
      this.stepIndex = s.timeout.onExpire === 'repeat' ? Math.max(0, this.stepIndex - 1) : 0;
      this.resetStep();
      return expired;
    }
    return null;
  }

  private finishIf(complete: boolean, s: InputStep): TapResult {
    if (complete) {
      this.next();
      return { counted: true, stepDone: true, sound: s.sound };
    }
    return { counted: true, stepDone: false, sound: s.sound };
  }

  private resetStep(): void {
    this.taps = 0;
    this.waitedMs = 0;
    this.idleMs = 0;
    this.heldMs = 0;
    this.swept = 0;
    this.stirDir = 0;
    this.pressing = false;
  }

  private next(): void {
    this.stepIndex++;
    this.resetStep();
  }
}
