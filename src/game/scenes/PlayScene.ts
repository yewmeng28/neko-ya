import Phaser from 'phaser';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../constants';
import { PAL } from '../art/palette';
import { TEX } from '../art/keys';
import { CatSprite } from '../entities/CatSprite';
import { PettingController } from '../systems/PettingController';
import { startBlinking } from '../systems/blink';
import { audio } from '../audio/audio';
import { getCatState } from '../state/catState';
import { MOCHI_START } from '../data/cafeLayout';
import { TUNING } from '../tuning';
import { DebugOverlay, debugEnabled, hooksEnabled, type NekoHooks } from '../debug/DebugOverlay';

const css = (n: number) => '#' + n.toString(16).padStart(6, '0');

/**
 * How big the cat is drawn here. The café's camera zooms in 3x on a cat drawn at 2x, which is exactly 6x,
 * so the zoom lands on this screen without a jump. Always a whole number, so the pixels stay crisp.
 */
export const PLAY_CAT_SCALE = 6;
const FEET = { x: LOGICAL_WIDTH / 2, y: 430 };

export interface PlayData {
  catId?: string;
}

/**
 * The play screen: one cat, close up, on a cosy rug. Everything about petting (the zones, the purr,
 * the roll onto his back, the belly rub) happens here. The petting maths is in cat-frame pixels, so
 * it works unchanged at this bigger scale; the controller only normalises finger speed for the size.
 *
 * Comfort carries in from and back out to state/catState.ts, so it survives going back to the café.
 */
export class PlayScene extends Phaser.Scene {
  private catId = 'mochi';
  private cat!: CatSprite;
  private petting!: PettingController;
  private moodFill!: Phaser.GameObjects.Rectangle;
  private hint!: Phaser.GameObjects.Text;
  private debug: DebugOverlay | null = null;
  private leaving = false;

  constructor() {
    super('Play');
  }

  init(data: PlayData): void {
    this.catId = data?.catId ?? 'mochi';
    this.leaving = false;
    this.debug = null;
  }

  create(): void {
    // A restarted scene can inherit the previous camera (zoom, scroll, a half-finished fade): start clean.
    const cam = this.cameras.main;
    cam.resetFX();
    cam.setZoom(1);
    cam.setScroll(0, 0);
    cam.fadeIn(300, 0, 0, 0);
    this.drawBackdrop();

    const state = getCatState(this.catId, { x: MOCHI_START.x, y: MOCHI_START.y, energy: TUNING.autonomy.startEnergy });
    this.cat = new CatSprite(this, FEET.x, FEET.y, this.catId).setScale(PLAY_CAT_SCALE).setDepth(10);
    this.cat.setFacing(state.facing);
    this.petting = new PettingController(this);
    this.petting.attach(this.cat, state.comfort);
    startBlinking(this, this.cat);

    this.setupInput();
    this.drawHud();

    if (hooksEnabled()) {
      // Read-only hook for the screenshot script (scripts/screenshots.mjs); see debug/DebugOverlay.ts.
      const hooks: NekoHooks = {
        scene: () => 'Play',
        cat: () => ({ x: this.cat.x, y: this.cat.y, scale: this.cat.scaleX, facing: this.cat.getFacing() }),
        phase: () => this.petting.phase,
      };
      (window as unknown as { __neko?: NekoHooks }).__neko = hooks;
    }
    if (debugEnabled()) {
      this.debug = new DebugOverlay(this, [this.cat], { selected: this.cat }, this.petting);
    }
    this.events.once('shutdown', () => this.saveState());
  }

  update(time: number): void {
    this.petting.update(time);
    this.moodFill.width = 140 * this.petting.comfort;
    this.debug?.update();
  }

  /** Warm wall, plank floor, a rug, a window and a bit of furniture. Backdrop pixels are 3x; the cat is 6x. */
  private drawBackdrop(): void {
    const W = LOGICAL_WIDTH;
    this.add.tileSprite(0, 0, W, 300, TEX.wall).setOrigin(0).setTileScale(3);
    this.add.tileSprite(0, 300, W, 48, TEX.wainscot).setOrigin(0).setTileScale(3);
    this.add.tileSprite(0, 348, W, 24, TEX.baseboard).setOrigin(0).setTileScale(3);
    this.add.tileSprite(0, 372, W, LOGICAL_HEIGHT - 372, TEX.floor).setOrigin(0).setTileScale(3);

    this.add.image(W / 2, 70, TEX.window).setOrigin(0.5, 0).setScale(3).setDepth(1);
    this.add.image(W / 2, 440, TEX.rug).setScale(3).setDepth(2);
    this.add.image(4, 560, TEX.plant).setOrigin(0, 1).setScale(3).setDepth(3);
    this.add.image(300, 575, TEX.cushion).setOrigin(0.5, 1).setScale(3).setDepth(3);

    // The same soft warm tint as the café.
    this.add.rectangle(0, 0, W, LOGICAL_HEIGHT, 0xffd98a, 0.08).setOrigin(0).setDepth(1000);
  }

  /** Touch the cat to start petting; drag over him to pet. The back button leaves. */
  private setupInput(): void {
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.leaving) return;
      const cat = over.find((o): o is CatSprite => o instanceof CatSprite);
      if (!cat) return;
      cat.lookToward(pointer.worldX);
      this.petting.begin(cat, pointer);
      this.hint.setVisible(false);
    });
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => this.petting.move(pointer));
    // 'pointerup' also fires when the finger is released outside the canvas; 'gameout' covers leaving it mid-drag.
    this.input.on('pointerup', () => this.petting.end());
    this.input.on('gameout', () => this.petting.end());
  }

  private drawHud(): void {
    const cx = LOGICAL_WIDTH / 2;
    const name = this.catId.charAt(0).toUpperCase() + this.catId.slice(1);

    // Name and mood, on a small cream panel.
    this.add.rectangle(cx, 34, 220, 52, PAL.cream, 0.95).setStrokeStyle(2, PAL.outline).setDepth(900);
    this.add
      .text(cx, 22, name, { fontFamily: 'monospace', fontSize: '18px', color: css(PAL.outline) })
      .setOrigin(0.5)
      .setDepth(901);
    this.add.text(cx - 86, 46, 'mood', { fontFamily: 'monospace', fontSize: '10px', color: css(PAL.walnut) }).setOrigin(0, 0.5).setDepth(901);
    this.add.rectangle(cx - 52, 46, 140, 8, PAL.creamShade).setOrigin(0, 0.5).setStrokeStyle(1, PAL.outline).setDepth(901);
    this.moodFill = this.add.rectangle(cx - 52, 46, 1, 6, PAL.terracotta).setOrigin(0, 0.5).setDepth(902);

    // A hint that disappears with the first touch.
    this.hint = this.add
      .text(cx, 540, 'drag to pet', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: css(PAL.cream),
        stroke: css(PAL.outline),
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(900);
    this.tweens.add({ targets: this.hint, alpha: 0.4, duration: 800, yoyo: true, repeat: -1 });

    // Back to the café. Bottom-left, where a thumb rests, and well clear of the home-indicator edge.
    const bx = 74;
    const by = 596;
    const back = this.add.container(bx, by).setDepth(900);
    back.add([
      this.add.rectangle(0, 0, 120, 40, PAL.terracotta).setStrokeStyle(2, PAL.outline),
      this.add.text(0, 0, '← café', { fontFamily: 'monospace', fontSize: '16px', color: css(PAL.cream) }).setOrigin(0.5),
    ]);
    back.setSize(120, 40).setInteractive();
    back.on('pointerup', () => this.leave());
  }

  /** Leave for the café: stop the purr, remember how comfortable he is, fade out. */
  private leave(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.petting.cancel();
    this.saveState();
    const cam = this.cameras.main;
    cam.fadeOut(250, 0, 0, 0);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Cafe', { fromPlay: true }));
  }

  private saveState(): void {
    if (!this.cat?.active) return;
    const state = getCatState(this.catId, { x: MOCHI_START.x, y: MOCHI_START.y, energy: TUNING.autonomy.startEnergy });
    state.comfort = this.petting.comfort;
    state.facing = this.cat.getFacing();
    audio.stopPurr();
  }
}
