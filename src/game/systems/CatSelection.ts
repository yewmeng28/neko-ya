import Phaser from 'phaser';
import { PAL } from '../art/palette';
import { ellipseOutlineRows } from '../art/shapes';
import { TUNING } from '../tuning';
import type { CatSprite } from '../entities/CatSprite';

const RING_KEY = 'ui:selection-ring';

/** Draws a two-tone pixel ring (cream over a 1px dark offset) so it reads on any floor colour. */
function ensureRingTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(RING_KEY)) return;
  const { width, height } = TUNING.ring;
  const rows = ellipseOutlineRows(width, height);
  const g = scene.add.graphics();
  const draw = (colour: number, dy: number) => {
    g.fillStyle(colour, 1);
    rows.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (ch === '#') g.fillRect(x, y + dy, 1, 1);
      }),
    );
  };
  draw(PAL.outline, 1);
  draw(PAL.cream, 0);
  g.generateTexture(RING_KEY, width, height + 1);
  g.destroy();
}

/**
 * Tracks which cat is selected and shows a soft pulsing ring under it.
 * Emits `selected` (cat) and `deselected` (cat) so other systems can react.
 */
export class CatSelection extends Phaser.Events.EventEmitter {
  private current: CatSprite | null = null;
  private readonly ring: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene) {
    super();
    ensureRingTexture(scene);
    this.ring = scene.add.image(0, 0, RING_KEY).setVisible(false).setOrigin(0.5, 0.5);
    scene.tweens.add({
      targets: this.ring,
      alpha: { from: TUNING.ring.alphaLow, to: TUNING.ring.alphaHigh },
      duration: TUNING.ring.pulseMs,
      yoyo: true,
      repeat: -1,
    });
  }

  get selected(): CatSprite | null {
    return this.current;
  }

  select(cat: CatSprite): void {
    if (this.current === cat) return;
    const previous = this.current;
    this.current = cat;
    if (previous) this.emit('deselected', previous);
    this.ring.setVisible(true);
    this.update();
    this.emit('selected', cat);
  }

  deselect(): void {
    if (!this.current) return;
    const previous = this.current;
    this.current = null;
    this.ring.setVisible(false);
    this.emit('deselected', previous);
  }

  /** Keep the ring under the selected cat. Call once per frame. */
  update(): void {
    const cat = this.current;
    if (!cat) return;
    const scale = Math.max(1, Math.round(cat.scaleX));
    this.ring.setScale(scale).setPosition(Math.round(cat.x), Math.round(cat.y - 2 * scale)).setDepth(cat.depth - 2);
  }
}
