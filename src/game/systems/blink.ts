import Phaser from 'phaser';
import type { CatSprite } from '../entities/CatSprite';

export interface BlinkOptions {
  /** True when this blink should be a slow, trusting one (the eyes stay shut longer), as a cat does at someone he loves. */
  slow?: () => boolean;
}

const QUICK_MS = 160;
const SLOW_MS = 480;

/**
 * Make a cat blink now and then, but only while idling (a petted, walking or sleeping cat has other eyes to
 * mind). Uses timers, not animation events, so an interrupted blink can never leave a stale listener behind.
 * Stops when the scene shuts down (scene timers are cleared with it).
 */
export function startBlinking(scene: Phaser.Scene, cat: CatSprite, options: BlinkOptions = {}): void {
  const schedule = (): void => {
    scene.time.delayedCall(Phaser.Math.Between(2500, 5000), () => {
      if (!cat.active) return;
      if (cat.getAnimName() === 'idle') {
        cat.playAnim('blink');
        // The blink animation is one closed-eye frame, so how long the eyes stay shut is how long we wait.
        scene.time.delayedCall(options.slow?.() ? SLOW_MS : QUICK_MS, () => {
          if (cat.active && cat.getAnimName() === 'blink') cat.playAnim('idle');
        });
      }
      schedule();
    });
  };
  schedule();
}
