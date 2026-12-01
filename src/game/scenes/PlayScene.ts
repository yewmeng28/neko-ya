import Phaser from 'phaser';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../constants';
import { PAL } from '../art/palette';
import { TEX } from '../art/keys';
import { CatSprite } from '../entities/CatSprite';
import { ensureHeartTexture, HEART_KEY, PettingController } from '../systems/PettingController';
import type { PetReaction } from '../systems/PetBehaviour';
import { addPoints, heartsOf, SLOW_BLINK_TRUST, trustOf } from '../systems/Friendship';
import { afterTreat, tickNeeds } from '../systems/Needs';
import { startBlinking } from '../systems/blink';
import { audio } from '../audio/audio';
import { catStateFor } from '../state/catState';
import { catDef } from '../data/cats';
import { TUNING } from '../tuning';
import { DebugOverlay, debugEnabled, hooksEnabled, type NekoHooks } from '../debug/DebugOverlay';

const css = (n: number) => '#' + n.toString(16).padStart(6, '0');

/**
 * How big the cat is drawn here. The café's camera zooms in 3x on a cat drawn at 2x, which is exactly 6x,
 * so the zoom lands on this screen without a jump. Always a whole number, so the pixels stay crisp.
 */
export const PLAY_CAT_SCALE = 6;
const TREAT_KEY = 'fx:treat';
const FEET = { x: LOGICAL_WIDTH / 2, y: 430 };

/** A small fish, drawn in code (11x5). */
function ensureTreatTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(TREAT_KEY)) return;
  const rows = ['...ooooo...', '..obbbbbo.o', '.obbebbbboo', '..obbbbbo.o', '...ooooo...'];
  const g = scene.add.graphics();
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      g.fillStyle(ch === 'b' ? PAL.terracotta : PAL.outline, 1);
      g.fillRect(x, y, 1, 1);
    }),
  );
  g.generateTexture(TREAT_KEY, 11, 5);
  g.destroy();
}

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
  private happyFill!: Phaser.GameObjects.Rectangle;
  private fullFill!: Phaser.GameObjects.Rectangle;
  private treatButton!: Phaser.GameObjects.Container;
  private nextTreatAt = 0;
  private hint!: Phaser.GameObjects.Text;
  private heartIcons: Phaser.GameObjects.Image[] = [];
  private debug: DebugOverlay | null = null;
  private leaving = false;

  constructor() {
    super('Play');
  }

  init(data: PlayData): void {
    this.catId = data?.catId ?? 'mochi';
    this.heartIcons = []; // see CafeScene.init: a restarted scene keeps its fields
    this.nextTreatAt = 0;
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

    const state = catStateFor(this.catId);
    this.cat = new CatSprite(this, FEET.x, FEET.y, this.catId).setScale(PLAY_CAT_SCALE).setDepth(10);
    this.cat.setFacing(state.facing);
    this.petting = new PettingController(this);
    this.petting.attach(this.cat, state.comfort);
    this.petting.onReaction = (reaction, fingerX) => this.react(reaction, fingerX);
    this.petting.onHeartEarned = () => this.celebrateHeart();
    const def = catDef(this.catId);
    startBlinking(this, this.cat, {
      slow: () => def.traits.slowBlink && trustOf(catStateFor(this.catId).friendship, TUNING.friendship) > SLOW_BLINK_TRUST,
    });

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

  update(time: number, delta: number): void {
    // Needs only change while the game is being played, and one frame never counts for more than a quarter second.
    const st = catStateFor(this.catId);
    Object.assign(st, tickNeeds(st, Math.min(delta, 250), TUNING.needs));
    this.petting.update(time);
    this.happyFill.width = Math.max(1, 140 * st.happiness);
    this.fullFill.width = Math.max(1, 140 * (1 - st.hunger));
    this.treatButton.setAlpha(this.petting.canTreat() && this.time.now >= this.nextTreatAt ? 1 : 0.45);
    this.refreshHearts();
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
    const name = catDef(this.catId).name;

    // Name and mood, on a small cream panel.
    this.add.rectangle(cx, 48, 220, 84, PAL.cream, 0.95).setStrokeStyle(2, PAL.outline).setDepth(900);
    this.add
      .text(cx, 22, name, { fontFamily: 'monospace', fontSize: '18px', color: css(PAL.outline) })
      .setOrigin(0.5)
      .setDepth(901);
    // Five hearts of friendship.
    ensureHeartTexture(this);
    this.heartIcons = [];
    for (let i = 0; i < 5; i++) {
      this.heartIcons.push(this.add.image(cx - 40 + i * 20, 42, HEART_KEY).setScale(2).setDepth(901));
    }
    // Two needs: how happy he is, and how full his tummy is.
    const bar = (y: number, label: string, colour: number): Phaser.GameObjects.Rectangle => {
      this.add.text(cx - 86, y, label, { fontFamily: 'monospace', fontSize: '10px', color: css(PAL.walnut) }).setOrigin(0, 0.5).setDepth(901);
      this.add.rectangle(cx - 52, y, 140, 8, PAL.creamShade).setOrigin(0, 0.5).setStrokeStyle(1, PAL.outline).setDepth(901);
      return this.add.rectangle(cx - 52, y, 1, 6, colour).setOrigin(0, 0.5).setDepth(902);
    };
    this.happyFill = bar(62, 'happy', PAL.terracotta);
    this.fullFill = bar(76, 'full', PAL.sage);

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

    // His favourite treat. Bottom-right; dimmed while he is busy or the last one was just now.
    const treat = catDef(this.catId).favourite.treat;
    this.treatButton = this.add.container(272, by).setDepth(900);
    this.treatButton.add([
      this.add.rectangle(0, 0, 148, 40, PAL.sage).setStrokeStyle(2, PAL.outline),
      this.add.text(0, 0, `treat: ${treat}`, { fontFamily: 'monospace', fontSize: '14px', color: css(PAL.cream) }).setOrigin(0.5),
    ]);
    this.treatButton.setSize(148, 40).setInteractive();
    this.treatButton.on('pointerup', () => this.giveTreat());
  }

  /**
   * Give his favourite treat: he stops what he is doing and eats it, then he is less hungry, happier, and
   * fonder of you. Only when he is calm and not being touched, and not too often, so petting stays the heart of it.
   */
  private giveTreat(): void {
    if (this.leaving || !this.petting.canTreat() || this.time.now < this.nextTreatAt) return;
    const needs = TUNING.needs;
    this.nextTreatAt = this.time.now + needs.treatCooldownMs;
    this.hint.setVisible(false);
    this.petting.hold(2600, 'eat');
    audio.eat();

    // The treat itself, at his mouth, until it is eaten.
    ensureTreatTexture(this);
    const cat = this.cat;
    const s = PLAY_CAT_SCALE;
    const treat = this.add
      .image(cat.x + cat.getFacing() * 11 * s, cat.y - 7 * s, TREAT_KEY)
      .setScale(4)
      .setDepth(cat.depth + 5);
    this.tweens.add({ targets: treat, alpha: 0, delay: 1500, duration: 400, onComplete: () => treat.destroy() });

    this.time.delayedCall(2200, () => {
      if (this.leaving) return;
      const st = catStateFor(this.catId);
      const before = heartsOf(st.friendship, TUNING.friendship).hearts;
      Object.assign(st, afterTreat(st, needs));
      st.friendship = addPoints(st.friendship, needs.treatFriendship, TUNING.friendship);
      audio.chirp();
      this.pop('yum!');
      if (heartsOf(st.friendship, TUNING.friendship).hearts > before) this.celebrateHeart();
    });
  }

  /** Full hearts shine, the next one fills in as friendship grows, the rest are faint. */
  private refreshHearts(): void {
    const h = heartsOf(catStateFor(this.catId).friendship, TUNING.friendship);
    this.heartIcons.forEach((icon, i) => {
      if (i < h.hearts) icon.setAlpha(1).clearTint();
      else if (i === h.hearts) icon.setAlpha(0.3 + 0.7 * h.progress).setTint(0xcccccc);
      else icon.setAlpha(0.22).setTint(0x888888);
    });
  }

  /** A new whole heart of friendship: a happy chirp and a big heart blooming over him. */
  private celebrateHeart(): void {
    audio.chirp();
    const heart = this.add.image(this.cat.x, this.cat.y - 200, HEART_KEY).setScale(6).setDepth(950);
    this.tweens.add({ targets: heart, scale: 11, alpha: 0, y: heart.y - 30, duration: 1100, ease: 'Sine.easeOut', onComplete: () => heart.destroy() });
  }

  /** A small word that pops up above the cat and drifts away. */
  private pop(text: string): void {
    const label = this.add
      .text(this.cat.x, this.cat.y - 190, text, { fontFamily: 'monospace', fontSize: '30px', color: css(PAL.cream), stroke: css(PAL.outline), strokeThickness: 5 })
      .setOrigin(0.5)
      .setDepth(950);
    this.tweens.add({ targets: label, y: label.y - 26, alpha: 0, duration: 800, ease: 'Sine.easeOut', onComplete: () => label.destroy() });
  }

  /**
   * Act out a reaction the behaviour decided on. The timings match the behaviour's own (TUNING.personality),
   * which is also when it switches the cat's animation to walking and back.
   */
  private react(reaction: PetReaction, fingerX: number): void {
    const cat = this.cat;
    const p = TUNING.personality;
    const home = FEET.x;
    const clampX = (x: number) => Phaser.Math.Clamp(x, 100, LOGICAL_WIDTH - 100);
    const walk = (x: number, ms: number, facing: 1 | -1, ease = 'Sine.easeInOut') => {
      if (this.leaving) return;
      cat.setFacing(facing);
      this.tweens.add({ targets: cat, x: clampX(x), duration: ms, ease });
    };

    switch (reaction) {
      case 'flinch': {
        // Shuffle away from the finger, watch, then come back.
        const away: 1 | -1 = fingerX < cat.x ? 1 : -1;
        walk(cat.x + away * 44, p.waryAwayMs, away, 'Sine.easeOut');
        this.time.delayedCall(p.waryMs - p.waryBackMs, () => walk(home, p.waryBackMs, away === 1 ? -1 : 1));
        break;
      }
      case 'dash': {
        // Bound off to one side to play, and come back.
        const dir = Phaser.Math.RND.sign() as 1 | -1;
        walk(home + dir * 70, 500, dir, 'Sine.easeOut');
        this.time.delayedCall(700, () => walk(home, 500, dir === 1 ? -1 : 1));
        break;
      }
      case 'grab':
        this.pop('!');
        break;
      case 'pull-away':
        this.pop('…');
        break;
    }
  }

  /** Leave for the café: stop the purr, remember how comfortable he is, fade out. */
  private leave(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.petting.cancel();
    this.saveState();
    const cam = this.cameras.main;
    cam.fadeOut(250, 0, 0, 0);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Cafe', { fromPlay: true, catId: this.catId }));
  }

  private saveState(): void {
    if (!this.cat?.active) return;
    const state = catStateFor(this.catId);
    state.comfort = this.petting.comfort;
    state.facing = this.cat.getFacing();
    audio.stopPurr();
  }
}
