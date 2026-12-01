import Phaser from 'phaser';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../constants';
import { TEX } from '../art/keys';
import { CatSprite } from '../entities/CatSprite';
import { CatSelection } from '../systems/CatSelection';
import { CatAutonomy } from '../systems/CatAutonomy';
import { startBlinking } from '../systems/blink';
import { clampPan } from '../systems/zoom';
import { catStateFor } from '../state/catState';
import { TABLES } from '../data/cafeLayout';
import { CATS } from '../data/cats';
import { SLOW_BLINK_TRUST, trustOf } from '../systems/Friendship';
import { TUNING } from '../tuning';
import { DebugOverlay, debugEnabled, hooksEnabled, type NekoHooks } from '../debug/DebugOverlay';

const TILE = 16;
const WALL_BOTTOM = 240; // y where wall meets floor
const WAINSCOT_TOP = 208;

/**
 * The camera zoom used to dive into a cat. The café draws cats at 2x, so 3x of that is the 6x cat of the
 * play screen. The zoom is a whole number so the pixels stay crisp throughout.
 */
const ZOOM_IN = 3;
const ZOOM_MS = 450;

export interface CafeData {
  /** True when arriving back from the play screen: zoom back out instead of just appearing. */
  fromPlay?: boolean;
  /** The cat that was being played with. */
  catId?: string;
}

/**
 * The café: the room, its furniture and its cats, who each wander, nap and blink on their own.
 * Tapping a cat zooms in and opens the play screen (see PlayScene), where he can be petted.
 * Walkable area and obstacles live in data/cafeLayout.ts so the cat AI and the scene agree.
 */
export class CafeScene extends Phaser.Scene {
  constructor() {
    super('Cafe');
  }

  /** Every cat in the café, each with his own sprite and his own wandering brain. */
  private cats: { id: string; sprite: CatSprite; ai: CatAutonomy }[] = [];
  private selection!: CatSelection;
  private debug: DebugOverlay | null = null;
  /** True while zooming in or out: the cats hold still and touches are ignored. */
  private transitioning = false;
  private fromPlay = false;
  /** The cat we are coming back from the play screen with, so the camera zooms out of the right one. */
  private returnCatId = CATS[0].id;

  init(data: CafeData): void {
    this.fromPlay = !!data?.fromPlay;
    this.returnCatId = data?.catId ?? CATS[0].id;
    this.transitioning = false;
    this.debug = null;
  }

  create(): void {
    // A restarted scene can inherit the previous camera (zoom, scroll, a half-finished fade): start clean.
    const cam = this.cameras.main;
    cam.resetFX();
    cam.setZoom(1);
    cam.setScroll(0, 0);

    this.drawRoom();
    this.drawFurniture();
    this.drawCats();
    this.drawLighting();
    this.setupInput();
    if (hooksEnabled()) {
      // Read-only hook for the screenshot script (scripts/screenshots.mjs); see debug/DebugOverlay.ts.
      // It always points at the first cat (Mochi), whoever else is in the room.
      const first = this.cats[0].sprite;
      const hooks: NekoHooks = {
        scene: () => 'Cafe',
        cat: () => ({ x: first.x, y: first.y, scale: first.scaleX, facing: first.getFacing() }),
        phase: () => 'idle',
      };
      (window as unknown as { __neko?: NekoHooks }).__neko = hooks;
    }
    if (debugEnabled()) {
      this.debug = new DebugOverlay(
        this,
        this.cats.map((c) => c.sprite),
        this.selection,
        null,
        () => this.cats.map((c) => `${c.id}: ${c.ai.debugInfo()}`).join('\n'),
      );
    }
    this.events.once('shutdown', () => this.cats.forEach((c) => this.saveCatState(c)));
    if (this.fromPlay) this.zoomBackOut();
  }

  update(time: number): void {
    for (const cat of this.cats) {
      cat.ai.update(time, this.transitioning);
      this.saveCatState(cat); // keep the shared state current, so autosave never writes a stale position
    }
    this.selection.update();
    this.debug?.update();
  }

  /** Every cat starts where his definition says (or where he was when we last left), then wanders, naps and blinks on his own. */
  private drawCats(): void {
    for (const def of CATS) {
      const st = catStateFor(def.id);
      const sprite = new CatSprite(this, st.x, st.y, def.id).setDepth(st.y).setScale(2);
      sprite.setFacing(st.facing);
      this.cats.push({ id: def.id, sprite, ai: new CatAutonomy(sprite, st.energy) });
      startBlinking(this, sprite, { slow: () => def.traits.slowBlink && trustOf(catStateFor(def.id).friendship, TUNING.friendship) > SLOW_BLINK_TRUST });
    }
  }

  /** Remember where a cat is and how tired, so the café carries on from the same moment when we come back. */
  private saveCatState(cat: { id: string; ai: CatAutonomy }): void {
    Object.assign(catStateFor(cat.id), cat.ai.snapshot());
  }

  /** Touch a cat to zoom in and play with him. The generous hit area lives on CatSprite. */
  private setupInput(): void {
    this.selection = new CatSelection(this);
    this.input.on('pointerdown', (_pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.transitioning) return;
      const cat = over.find((o): o is CatSprite => o instanceof CatSprite);
      if (cat) this.openPlay(cat);
    });
  }

  /** Ring on the cat, camera glides in on him, then fade into the play screen. */
  private openPlay(cat: CatSprite): void {
    this.transitioning = true;
    this.selection.select(cat);
    const target = clampPan(cat.x, cat.y - 24, ZOOM_IN, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    const cam = this.cameras.main;
    cam.pan(target.x, target.y, ZOOM_MS, 'Sine.easeInOut');
    cam.zoomTo(ZOOM_IN, ZOOM_MS, 'Sine.easeInOut');
    this.time.delayedCall(ZOOM_MS, () => cam.fadeOut(200, 0, 0, 0));
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Play', { catId: cat.catId }));
  }

  /** Arrive zoomed in on the cat (where the play screen left off), then glide back out to the whole café. */
  private zoomBackOut(): void {
    this.transitioning = true;
    const cat = this.cats.find((c) => c.id === this.returnCatId)?.sprite ?? this.cats[0].sprite;
    const target = clampPan(cat.x, cat.y - 24, ZOOM_IN, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    const cam = this.cameras.main;
    cam.setZoom(ZOOM_IN);
    cam.centerOn(target.x, target.y);
    cam.fadeIn(250, 0, 0, 0);
    this.time.delayedCall(200, () => {
      cam.pan(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2, ZOOM_MS, 'Sine.easeInOut');
      cam.zoomTo(1, ZOOM_MS, 'Sine.easeInOut');
    });
    this.time.delayedCall(200 + ZOOM_MS + 50, () => {
      this.transitioning = false;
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
