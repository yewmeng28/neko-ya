import { OBSTACLES, WALK_BOUNDS } from '../data/cafeLayout';
import { traitsFor } from '../data/cats';
import { TUNING } from '../tuning';
import type { CatSprite } from '../entities/CatSprite';
import { Autonomy, NO_CONTEXT, type AutonomyContext, type AutoOutput } from './Autonomy';

/**
 * Glue between the pure Autonomy brain and a CatSprite: moves the sprite, keeps it depth-sorted by
 * its feet (so it walks behind and in front of furniture correctly), and plays the matching animation.
 *
 * While `busy` (being petted) the PettingController owns the animation, so this stays out of the way
 * and only keeps the sprite where the brain says it is (stationary).
 */
export class CatAutonomy {
  private readonly brain: Autonomy;
  private playing = '';
  private last: AutoOutput;

  constructor(
    private readonly cat: CatSprite,
    energy?: number,
  ) {
    this.brain = new Autonomy(
      TUNING.autonomy,
      traitsFor(cat.catId),
      { bounds: WALK_BOUNDS, obstacles: OBSTACLES },
      { x: cat.x, y: cat.y },
    );
    if (energy !== undefined) this.brain.energy = energy;
    this.last = { state: 'sit', anim: 'idle', x: cat.x, y: cat.y, facing: cat.getFacing(), energy: TUNING.autonomy.startEnergy, eatingFrom: null, event: null };
  }

  /**
   * Advance him and move his sprite. Returns what happened this frame so the scene can react: `event` when he
   * has finished a meal or a drink (empty the bowl, feed the cat), `startedEating` on the frame he begins.
   */
  update(time: number, busy: boolean, ctx: AutonomyContext = NO_CONTEXT): { event: AutoOutput['event']; startedEating: boolean } {
    const before = this.last.state;
    const out = this.brain.update(time, busy, ctx);
    this.last = out;

    this.cat.setPosition(Math.round(out.x), Math.round(out.y));
    this.cat.setDepth(Math.round(out.y));

    const result = { event: out.event, startedEating: before !== 'eat' && out.state === 'eat' };
    if (busy) {
      this.playing = ''; // when petting ends, re-issue whatever he should be doing
      return result;
    }
    if (out.state === 'walk' || out.state === 'eat') this.cat.setFacing(out.facing);
    if (out.anim !== this.playing) {
      this.playing = out.anim;
      this.cat.playAnim(out.anim);
    }
    return result;
  }

  /** What to remember about him when the scene is left (see state/catState.ts). */
  snapshot(): { x: number; y: number; energy: number; facing: 1 | -1 } {
    return { x: this.brain.x, y: this.brain.y, energy: this.brain.energy, facing: this.cat.getFacing() };
  }

  debugInfo(): string {
    return `auto ${this.last.state}${this.last.eatingFrom ? ' ' + this.last.eatingFrom : ''} · energy ${this.last.energy.toFixed(2)}`;
  }
}
