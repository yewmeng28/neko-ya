import Phaser from 'phaser';
import { animKey, atlasKey, ensureShadowTexture, SHADOW_KEY } from '../art/atlas';
import { FRAME_SIZE } from '../art/frames';
import { TUNING } from '../tuning';
import { facingToward, type Facing } from '../systems/facing';
import { hitLocalRect, hitWorldRect, type Rect } from '../systems/hit';
import { wardrobe } from '../state/wardrobeState';
import { CosmeticOverlay } from '../ui/CosmeticOverlay';

/**
 * A cat drawn from frame-by-frame pixel animations. Holds no game state; it just plays
 * whichever animation it is told to. Origin is bottom-centre, so (x, y) is where the
 * cat's feet touch the floor. Frames face right; `setFacing(-1)` mirrors.
 *
 * It is interactive with a generous invisible hit area (the frame plus padding), so
 * touches do not need to be pixel-perfect.
 */
export class CatSprite extends Phaser.GameObjects.Sprite {
  private readonly shadow: Phaser.GameObjects.Image;
  /** How far he is currently lifted off the floor, in px (a pounce hop), so his shadow can stay on the ground. */
  lift = 0;
  /** What he is wearing (hats, neckwear), drawn over him; the wardrobe says what, every frame. */
  private readonly cosmetics: CosmeticOverlay;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    readonly catId: string,
    initialAnim = 'idle',
  ) {
    super(scene, x, y, atlasKey(catId), `${initialAnim}_0`);
    this.setOrigin(0.5, 1);
    ensureShadowTexture(scene);
    this.shadow = scene.add.image(x, y, SHADOW_KEY).setOrigin(0.5, 0.5).setAlpha(0.22);
    scene.add.existing(this);

    const r = hitLocalRect(FRAME_SIZE, TUNING.hitPadding);
    this.setInteractive(new Phaser.Geom.Rectangle(r.x, r.y, r.w, r.h), Phaser.Geom.Rectangle.Contains);

    this.cosmetics = new CosmeticOverlay(scene, this);
    this.playAnim(initialAnim);
    this.on(Phaser.GameObjects.Events.DESTROY, () => {
      this.shadow.destroy();
      this.cosmetics.destroy();
    });
  }

  /** Play an animation by name, optionally backwards. Does nothing if it is already the one playing. */
  playAnim(name: string, reverse = false): this {
    const config = { key: animKey(this.catId, name) };
    if (reverse) this.playReverse(config, true);
    else this.play(config, true);
    return this;
  }

  getAnimName(): string {
    const key = this.anims.currentAnim?.key ?? '';
    return key.slice(this.catId.length + 1);
  }

  /** Face left (-1) or right (1). */
  setFacing(dir: Facing): this {
    return this.setFlipX(dir < 0);
  }

  getFacing(): Facing {
    return this.flipX ? -1 : 1;
  }

  /** Turn to look at a world x position (ignores touches right over the cat). */
  lookToward(worldX: number): this {
    return this.setFacing(facingToward(this.x, worldX, this.getFacing(), TUNING.facingDeadzone));
  }

  /** The touch area in world coordinates (for debugging and tests). */
  worldHitRect(): Rect {
    return hitWorldRect(this.x, this.y, this.scaleX, FRAME_SIZE, TUNING.hitPadding);
  }

  override setDepth(value: number): this {
    super.setDepth(value);
    this.shadow?.setDepth(value - 1);
    return this;
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    this.shadow.setPosition(this.x, this.y + this.lift - 1);
    this.cosmetics.update(wardrobe.wornBy(this.catId), this.getAnimName(), (this.anims.currentFrame?.index ?? 1) - 1, this.depth);
  }
}
