import Phaser from 'phaser';
import type { CatSprite } from '../entities/CatSprite';

/**
 * Make a cat blink now and then, but only while idling (a petted, walking or sleeping cat has other
 * eyes to mind). Uses timers, not animation events, so an interrupted blink can never leave a stale
 * listener behind. Stops when the scene shuts down (scene timers are cleared with it).
 */
export function startBlinking(scene: Phaser.Scene, cat: CatSprite): void {
  const schedule = (): void => {
    scene.time.delayedCall(Phaser.Math.Between(2500, 5000), () => {
      if (!cat.active) return;
      if (cat.getAnimName() === 'idle') {
        cat.playAnim('blink');
        scene.time.delayedCall(160, () => {
          if (cat.active && cat.getAnimName() === 'blink') cat.playAnim('idle');
        });
      }
      schedule();
    });
  };
  schedule();
}
