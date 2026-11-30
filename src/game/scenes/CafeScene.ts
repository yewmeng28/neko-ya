import Phaser from 'phaser';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../config';
import { TEX } from '../art/keys';

const TILE = 16;
const WALL_BOTTOM = 240; // y where wall meets floor
const WAINSCOT_TOP = 208;

/**
 * Phase 0 café: static environment only. Cats arrive in Phase 1.
 * Layout is expressed as data-ish constants so Phase 5 furniture placement can reuse it.
 */
export class CafeScene extends Phaser.Scene {
  constructor() {
    super('Cafe');
  }

  create(): void {
    this.drawRoom();
    this.drawFurniture();
    this.drawLighting();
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
    this.add.image(LOGICAL_WIDTH - 36, LOGICAL_HEIGHT - 76, TEX.plant).setOrigin(0).setDepth(6);

    // Rug in the middle: the cat-petting area for Phase 1.
    this.add.image(LOGICAL_WIDTH / 2, 330, TEX.rug).setDepth(3);

    // Two customer tables with chairs (Level 1: two tables).
    for (const [x, y] of [
      [78, 470],
      [282, 470],
    ] as const) {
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
