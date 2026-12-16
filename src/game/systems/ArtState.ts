import type { Action, Step } from '../data/recipes';
import type { Job } from './Kitchen';
import { jobProgress } from './Kitchen';

/**
 * What the kitchen's animations need to know about a station right now, worked out from its job so the drawing code has no
 * rules of its own. For a job the player is doing it follows the steps and taps exactly; for one a staff cat is doing (which
 * has no taps) it runs through the same steps by itself, in proportion to how far along she is. Pure.
 */
export interface ArtState {
  /** The dish being made. */
  item: string;
  /** Which stage of the recipe this station is doing (0 for a one-station dish). */
  stage: number;
  /** The current step: what is being done, and whether it waits for a tap or passes by itself. */
  action: Action;
  kind: Step['kind'];
  /** Which step, of how many; the last step is the one that takes the finished stage out. */
  stepIndex: number;
  stepCount: number;
  isLast: boolean;
  /** Taps so far and needed in this step (a wait step has 0 of 0). */
  tapsDone: number;
  taps: number;
  /** How far through this step (0..1), and through the whole stage (0..1). */
  stepProgress: number;
  progress: number;
  /** A staff cat is making it: nobody taps, so the animation plays the taps itself. */
  auto: boolean;
  /** Remaining fraction (1..0) on a timed tap step, or null when untimed. */
  timeoutLeft: number | null;
  /** For a hold step, whether the finger is down (a staff cat always is); for a stir step, how many circles it needs and are done. */
  holding: boolean;
  turns: number;
  turnsDone: number;
}

/** Which step a fraction (0..1) of a stage falls in, with steps weighted equally, and how far through that step. */
export function stepAt(count: number, fraction: number): { index: number; local: number } {
  const f = Math.min(Math.max(fraction, 0), 0.999999);
  const x = f * count;
  const index = Math.min(count - 1, Math.floor(x));
  return { index, local: x - index };
}

/** How many taps or swipes a step needs (0 for the others). */
const countOf = (s: Step): number => (s.kind === 'tap' ? s.taps : s.kind === 'swipe' ? s.count : 0);

export function artStateOf(job: Job | null, item: string, stage: number): ArtState | null {
  if (!job) return null;
  const steps = job.prep.recipe.steps;
  if (job.staff) {
    const { index, local } = stepAt(steps.length, jobProgress(job));
    const step = steps[index];
    const taps = countOf(step);
    return {
      item, stage, action: step.action, kind: step.kind, stepIndex: index, stepCount: steps.length, isLast: index === steps.length - 1,
      tapsDone: taps ? Math.min(taps, Math.floor(local * taps) + 1) : 0, taps, stepProgress: local, progress: jobProgress(job), auto: true, timeoutLeft: null,
      holding: step.kind === 'hold', turns: step.kind === 'stir' ? step.turns : 0, turnsDone: step.kind === 'stir' ? local * step.turns : 0,
    };
  }
  const step = job.prep.step;
  if (!step) return null;
  return {
    item, stage, action: step.action, kind: step.kind, stepIndex: job.prep.index, stepCount: steps.length, isLast: job.prep.index === steps.length - 1,
    tapsDone: job.prep.tapsDone, taps: countOf(step), stepProgress: job.prep.stepProgress, progress: job.prep.progress, auto: false, timeoutLeft: job.prep.timeoutLeft,
    holding: job.prep.holding, turns: job.prep.turns, turnsDone: job.prep.turnsDone,
  };
}
