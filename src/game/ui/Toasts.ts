import Phaser from 'phaser';
import { ToastQueue } from '../systems/ToastQueue';

const LANE_H = 19;

/**
 * Short messages floating over the café ("Biscuit would love to stay!"), stacked so two never overlap. The placing is
 * systems/ToastQueue.ts; this only draws. Call `update` every frame.
 */
export class Toasts {
  private readonly queue = new ToastQueue(8);

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly centreX: number,
    /** The y of the top lane. */
    private readonly top: number,
  ) {}

  /** A one-line message. A bigger announcement (several lines) uses `big`. */
  show(text: string, ms = 2600): void {
    this.queue.push(text, ms);
  }

  big(text: string, ms = 3400): void {
    this.queue.push(text, ms);
  }

  update(now: number): void {
    for (const { item, lane } of this.queue.tick(now)) {
      const big = item.span > 1;
      const y = this.top + lane * LANE_H + (item.span * LANE_H) / 2;
      const t = this.scene.add
        .text(this.centreX, y, item.text, { fontFamily: 'monospace', fontSize: big ? '14px' : '12px', color: '#ffe9a8', stroke: '#3b2a20', strokeThickness: 4, align: 'center', lineSpacing: 2 })
        .setOrigin(0.5)
        .setDepth(1200)
        .setAlpha(0);
      this.scene.tweens.add({ targets: t, alpha: 1, duration: 160 });
      this.scene.tweens.add({ targets: t, alpha: 0, delay: Math.max(0, item.ms - 600), duration: 600, onComplete: () => t.destroy() });
    }
  }
}
