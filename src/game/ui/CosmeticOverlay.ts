import Phaser from 'phaser';
import { CAT_ANIMS } from '../art/cats/template';
import { FRAME_SIZE } from '../art/frames';
import type { Cosmetic, CosmeticSlot } from '../data/cosmetics';
import { anchorsFor, type HeadAnchor } from '../systems/CatAnchors';

/** Where each frame's head is, worked out once from the shared frames. */
const ANCHORS = anchorsFor(CAT_ANIMS);

/**
 * Where a hat sits and where neckwear hangs, relative to the ear tips (frame pixels): a hat's base rests on the crown of the
 * head, three rows below the ear tips; neckwear hangs from the neck, eleven rows below them, a touch toward the chest.
 */
const HAT_BASE = 3;
const NECK_DROP = 11;
const NECK_SHIFT = 1;

/**
 * What a cat is wearing, drawn over him. It follows his head from frame to frame (the anchors above), mirrors with him, grows
 * with him (2x in the café, 6x in the play screen) and hides when his head cannot be found (he is on his back). It never decides
 * what he wears: it is told, each frame, so a change in the wardrobe shows at once.
 */
export class CosmeticOverlay {
  private readonly images: Partial<Record<CosmeticSlot, Phaser.GameObjects.Image>> = {};

  constructor(
    private readonly scene: Phaser.Scene,
    /** The cat's sprite or portrait: frames are 32x32, and its origin and scale are taken into account. */
    private readonly target: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image,
  ) {}

  /** Place what he wears for the animation and frame he is showing. `worn` is by slot; `depth` is where the cat is drawn. */
  update(worn: Partial<Record<CosmeticSlot, Cosmetic>>, anim: string, frameIndex: number, depth: number): void {
    const anchor: HeadAnchor | null = ANCHORS[anim]?.[frameIndex] ?? null;
    for (const slot of ['hat', 'neck'] as const) {
      const c = worn[slot];
      let img = this.images[slot];
      if (!c || !anchor || !this.target.visible) {
        img?.setVisible(false);
        continue;
      }
      if (!img) img = this.images[slot] = this.scene.add.image(0, 0, c.texture);
      if (img.texture.key !== c.texture) img.setTexture(c.texture);
      const t = this.target;
      const flip = t.flipX ? -1 : 1;
      // A point in the frame (fx, fy) is on screen at the cat's position plus its offset from the frame's origin, scaled and mirrored.
      const at = (fx: number, fy: number) => ({
        x: t.x + (fx - FRAME_SIZE * t.originX) * t.scaleX * flip,
        y: t.y + (fy - FRAME_SIZE * t.originY) * t.scaleY,
      });
      // Neckwear never hangs below the cat's feet (a cat lying down has his head low): it is lifted to fit inside the frame.
      const neckTop = Math.min(anchor.y + NECK_DROP, FRAME_SIZE - img.height);
      const p = slot === 'hat' ? at(anchor.x, anchor.y + HAT_BASE) : at(anchor.x + NECK_SHIFT, neckTop);
      img
        .setOrigin(0.5, slot === 'hat' ? 1 : 0)
        .setScale(t.scaleX)
        .setFlipX(t.flipX)
        .setPosition(p.x, p.y)
        .setDepth(depth + 0.4)
        .setVisible(true);
    }
  }

  destroy(): void {
    for (const img of Object.values(this.images)) img?.destroy();
  }
}
