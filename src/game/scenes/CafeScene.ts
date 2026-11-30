import Phaser from 'phaser';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../constants';
import { TEX } from '../art/keys';
import { CatSprite } from '../entities/CatSprite';
import { CatSelection } from '../systems/CatSelection';
import { PettingController } from '../systems/PettingController';
import { CatAutonomy } from '../systems/CatAutonomy';
import { MOCHI_START, TABLES } from '../data/cafeLayout';
import { DebugOverlay, debugEnabled, hooksEnabled, type NekoHooks } from '../debug/DebugOverlay';

const TILE = 16;
const WALL_BOTTOM = 240; // y where wall meets floor
const WAINSCOT_TOP = 208;

/**
 * The café: the room, its furniture and Mochi, who wanders, naps and can be petted.
 * Walkable area and obstacles live in data/cafeLayout.ts so the cat AI and the scene agree.
 */
export class CafeScene extends Phaser.Scene {
  constructor() {
    super('Cafe');
  }

  private mochi!: CatSprite;
  private selection!: CatSelection;
  private petting!: PettingController;
  private mochiAI!: CatAutonomy;
  private debug: DebugOverlay | null = null;

  create(): void {
    this.drawRoom();
    this.drawFurniture();
    this.drawMochi();
    this.drawLighting();
    this.setupInput();
    if (hooksEnabled()) {
      // Read-only hook for the screenshot script (scripts/screenshots.mjs); see debug/DebugOverlay.ts.
      const hooks: NekoHooks = {
        cat: () => ({ x: this.mochi.x, y: this.mochi.y, scale: this.mochi.scaleX, facing: this.mochi.getFacing() }),
        phase: () => this.petting.phase,
      };
      (window as unknown as { __neko?: NekoHooks }).__neko = hooks;
    }
    if (debugEnabled()) {
      this.debug = new DebugOverlay(this, [this.mochi], this.selection, this.petting, () => this.mochiAI.debugInfo());
    }
  }

  update(time: number): void {
    this.petting.update(time);
    // Busy while being petted (touching, or still settled/rolled over): he stays put and the petting owns his animation.
    const busy = this.petting.state.touching || this.petting.phase !== 'idle';
    this.mochiAI.update(time, busy);
    this.selection.update();
    this.debug?.update();
  }

  /** Mochi starts on the rug, then wanders, naps and blinks on his own. */
  private drawMochi(): void {
    this.mochi = new CatSprite(this, MOCHI_START.x, MOCHI_START.y, 'mochi').setDepth(MOCHI_START.y).setScale(2);
    this.mochiAI = new CatAutonomy(this.mochi);
    this.scheduleBlink();
  }

  /**
   * Touch a cat to select it (ring, it turns to face your finger) and start petting straight away:
   * drag over it to pet. Touch anywhere else to deselect. The generous hit area lives on CatSprite;
   * this only reacts to what Phaser says was hit.
   */
  private setupInput(): void {
    this.selection = new CatSelection(this);
    this.petting = new PettingController(this);

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      const cat = over.find((o): o is CatSprite => o instanceof CatSprite);
      if (cat) {
        this.selection.select(cat);
        cat.lookToward(pointer.worldX);
        this.petting.begin(cat, pointer);
      } else {
        this.selection.deselect();
      }
    });
    // Deselecting (or the cat otherwise going away) silences the purr straight away.
    this.selection.on('deselected', () => this.petting.cancel());
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => this.petting.move(pointer));
    // 'pointerup' also fires when the finger is released outside the canvas; 'gameout' covers leaving it mid-drag.
    this.input.on('pointerup', () => this.petting.end());
    this.input.on('gameout', () => this.petting.end());
  }

  /**
   * Blink now and then, but only while idling (a petted, walking or sleeping cat has other eyes to
   * mind). Uses timers, not animation events, so an interrupted blink can never leave a stale listener behind.
   */
  private scheduleBlink(): void {
    this.time.delayedCall(Phaser.Math.Between(2500, 5000), () => {
      if (this.mochi.getAnimName() === 'idle') {
        this.mochi.playAnim('blink');
        this.time.delayedCall(160, () => {
          if (this.mochi.getAnimName() === 'blink') this.mochi.playAnim('idle');
        });
      }
      this.scheduleBlink();
    });
  }

  private drawRoom(): void {
    // Wall, wainscot, baseboard, floor as tiled sprites (cheap, crisp).
    this.add.tileSprite(0, 0, LOGICAL_WIDTH, WAINSCOT_TOP, TEX.wall).setOrigin(0);
    this.add.tileSprite(0, WAINSCOT_TOP, LOGICAL_WIDTH, WALL_BOTTOM - WAINSCOT_TOP, TEX.wainscot).setOrigin(0);
    this.add.tileSprite(0, WALL_BOTTOM - 8, LOGICAL_WIDTH, 8, TEX.baseboard).setOrigin(0);
    this.add.tileSprite(0, WALL_BOTTOM, LOGICAL_WIDTH, LOGICAL_HEIGHT - WALL_BOTTOM, TEX.floor).setOrigin(0);
  }

  private drawFurniture(): void {
    // Windows on the back wall (Yuki's future sleeping spot).
    this.add.image(40, 80, TEX.window).setOrigin(0).setDepth(1);
    this.add.image(256, 80, TEX.window).setOrigin(0).setDepth(1);
    this.add.image(170, 168, TEX.lamp).setOrigin(0.5, 0).setDepth(1);

    // Counter + machine along the back wall, right side.
    this.add.image(200, 184, TEX.counter).setOrigin(0).setDepth(2);
    this.add.image(212, 150, TEX.coffeeMachine).setOrigin(0).setDepth(2);

    // Plants.
    this.add.image(8, 176, TEX.plant).setOrigin(0).setDepth(2);
    // Depth-sorted by its base (y = 564 + 48) so cats walk behind and in front of it correctly.
    this.add.image(LOGICAL_WIDTH - 36, LOGICAL_HEIGHT - 76, TEX.plant).setOrigin(0).setDepth(LOGICAL_HEIGHT - 28);

    // Rug in the middle: the cat-petting area for Phase 1.
    this.add.image(LOGICAL_WIDTH / 2, 330, TEX.rug).setDepth(3);

    // Two customer tables with chairs (Level 1: two tables).
    for (const { x, y } of TABLES) {
      this.add.image(x - 34, y + 6, TEX.chair).setOrigin(0.5, 1).setDepth(y + 20);
      this.add.image(x + 34, y + 6, TEX.chair).setOrigin(0.5, 1).setDepth(y + 20).setFlipX(true);
      this.add.image(x, y, TEX.table).setOrigin(0.5, 1).setDepth(y + 10);
    }
  }

  private drawLighting(): void {
    // Soft warm tint over everything: cheap "interior lighting".
    this.add
      .rectangle(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 0xffd98a, 0.08)
      .setOrigin(0)
      .setDepth(1000);
    void TILE;
  }
}
