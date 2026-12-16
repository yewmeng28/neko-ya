import Phaser from 'phaser';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH, view } from '../constants';
import { PAL } from '../art/palette';
import { TEX } from '../art/keys';
import { CatSprite } from '../entities/CatSprite';
import { ensureHeartTexture, HEART_KEY, PettingController } from '../systems/PettingController';
import type { PetReaction } from '../systems/PetBehaviour';
import { addPoints, heartsOf, SLOW_BLINK_TRUST, trustOf } from '../systems/Friendship';
import { afterPlay, afterTreat, tickNeeds } from '../systems/Needs';
import { pounceReward, ToyPlay } from '../systems/ToyPlay';
import { startBlinking } from '../systems/blink';
import { audio } from '../audio/audio';
import { catStateFor } from '../state/catState';
import { catDef } from '../data/cats';
import { CatProfilePanel } from '../ui/CatProfilePanel';
import { TUNING } from '../tuning';
import { DebugOverlay, debugEnabled, hooksEnabled, type NekoHooks } from '../debug/DebugOverlay';

const css = (n: number) => '#' + n.toString(16).padStart(6, '0');

/**
 * How big the cat is drawn here. The café's camera zooms in 3x on a cat drawn at 2x, which is exactly 6x,
 * so the zoom lands on this screen without a jump. Always a whole number, so the pixels stay crisp.
 */
export const PLAY_CAT_SCALE = 6;
/** How far in from the screen edges the cat may walk while playing. */
const PLAY_MIN_X = 100;
const TREAT_KEY = 'fx:treat';
const FEATHER_KEY = 'fx:feather';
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

/** The feather wand: a pink plume on a stick (9x22), drawn in code. */
function ensureFeatherTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(FEATHER_KEY)) return;
  const plume = ['....o....', '...oco...', '..opcpo..', '.opppppo.', '.opppcpo.', '..opppo..', '...opo...', '....w....'];
  const rows = [...plume, ...Array.from({ length: 14 }, () => '....w....')];
  const colours: Record<string, number> = { o: PAL.outline, p: PAL.dustyPink, c: PAL.cream, w: PAL.walnut };
  const g = scene.add.graphics();
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      g.fillStyle(colours[ch], 1);
      g.fillRect(x, y, 1, 1);
    }),
  );
  g.generateTexture(FEATHER_KEY, 9, rows.length);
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
  private wandButton!: Phaser.GameObjects.Container;
  private wandLabel!: Phaser.GameObjects.Text;
  private feather!: Phaser.GameObjects.Image;
  private toyPlay = new ToyPlay(TUNING.play);
  /** Wand mode: the finger moves a feather and the cat plays with it, instead of being petted. */
  private wandMode = false;
  private fingerDown = false;
  private fingerX = 0;
  private fingerY = 0;
  private lastFingerAt = 0;
  /** How fast the finger is moving the feather, px/s (smoothed). */
  private toySpeed = 0;
  private wandAnim = '';
  private hop = { h: 0 };
  private hint!: Phaser.GameObjects.Text;
  private heartIcons: Phaser.GameObjects.Image[] = [];
  private debug: DebugOverlay | null = null;
  private leaving = false;
  private profile!: CatProfilePanel;

  constructor() {
    super('Play');
  }

  init(data: PlayData): void {
    this.catId = data?.catId ?? 'mochi';
    this.heartIcons = []; // see CafeScene.init: a restarted scene keeps its fields
    this.nextTreatAt = 0;
    this.toyPlay = new ToyPlay(TUNING.play);
    this.wandMode = false;
    this.fingerDown = false;
    this.toySpeed = 0;
    this.wandAnim = '';
    this.hop = { h: 0 };
    this.leaving = false;
    this.debug = null;
  }

  create(): void {
    // A restarted scene can inherit the previous camera (zoom, scroll, a half-finished fade): start clean.
    const cam = this.cameras.main;
    cam.resetFX();
    cam.setZoom(1);
    cam.setScroll(0, -view.top);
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
    this.profile = new CatProfilePanel(this);
    this.drawProfileButton();
    ensureFeatherTexture(this);
    this.feather = this.add.image(0, 0, FEATHER_KEY).setOrigin(0.5, 0.2).setScale(4).setDepth(920).setVisible(false);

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
    if (this.wandMode) this.updateWand(Math.min(delta, 250));
    this.happyFill.width = Math.max(1, 140 * st.happiness);
    this.fullFill.width = Math.max(1, 140 * (1 - st.hunger));
    this.treatButton.setAlpha(this.petting.canTreat() && this.time.now >= this.nextTreatAt ? 1 : 0.45);
    this.refreshHearts();
    this.debug?.update();
  }

  private endTouch(): void {
    this.fingerDown = false;
    this.petting.end();
  }

  /** The finger moves the feather; how fast it moves is what the cat reacts to. */
  private moveFinger(pointer: Phaser.Input.Pointer): void {
    const now = this.time.now;
    const dt = Math.max(1, now - this.lastFingerAt);
    const dist = Math.hypot(pointer.worldX - this.fingerX, pointer.worldY - this.fingerY);
    this.toySpeed += ((dist / dt) * 1000 - this.toySpeed) * Math.min(1, dt / 80);
    this.fingerX = pointer.worldX;
    this.fingerY = pointer.worldY;
    this.lastFingerAt = now;
  }

  /** Warm wall, plank floor, a rug, a window and a bit of furniture. Backdrop pixels are 3x; the cat is 6x. */
  private drawBackdrop(): void {
    const W = LOGICAL_WIDTH;
    this.add.tileSprite(0, -view.top, W, 300 + view.top, TEX.wall).setOrigin(0).setTileScale(3);
    this.add.tileSprite(0, 300, W, 48, TEX.wainscot).setOrigin(0).setTileScale(3);
    this.add.tileSprite(0, 348, W, 24, TEX.baseboard).setOrigin(0).setTileScale(3);
    this.add.tileSprite(0, 372, W, LOGICAL_HEIGHT - 372 + view.bottom, TEX.floor).setOrigin(0).setTileScale(3);
    // Soft ambient-occlusion shadow where the wall meets the floor.
    this.add.rectangle(0, 372, W, 12, PAL.outline, 0.14).setOrigin(0).setDepth(1);

    this.add.image(W / 2, 70, TEX.window).setOrigin(0.5, 0).setScale(3).setDepth(1);
    this.add.image(W / 2, 440, TEX.rug).setScale(3).setDepth(2);
    this.add.image(4, 560, TEX.plant).setOrigin(0, 1).setScale(3).setDepth(3);
    this.add.image(300, 575, TEX.cushion).setOrigin(0.5, 1).setScale(3).setDepth(3);

    // Diagonal golden sunbeam from the window onto the woven rug + floating dust motes.
    const beam = this.add.graphics().setDepth(995);
    beam.fillStyle(PAL.lampGlow, 0.09);
    beam.fillPoints([
      new Phaser.Geom.Point(96, 260),
      new Phaser.Geom.Point(264, 260),
      new Phaser.Geom.Point(330, 520),
      new Phaser.Geom.Point(50, 520),
    ], true);
    for (let i = 0; i < 4; i++) {
      const m = this.add.rectangle(110 + i * 48, 300 + (i % 2) * 56, 3, 3, PAL.creamWarm, 0.5).setDepth(996);
      this.tweens.add({ targets: m, y: m.y - 22, x: m.x + (i % 2 === 0 ? 12 : -10), alpha: { from: 0.2, to: 0.65 }, duration: 2800 + i * 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    // The same soft warm tint as the café.
    this.add.rectangle(0, -view.top, W, view.height, PAL.lampGlow, 0.06).setOrigin(0).setDepth(1000);
  }

  /** Touch the cat to start petting; drag over him to pet. The back button leaves. */
  private setupInput(): void {
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.leaving || this.profile.isOpen) return;
      if (this.wandMode) {
        // In wand mode a touch on the play area grabs the feather (a touch on a button is just that button).
        if (over.some((o) => o.getData('ui'))) return;
        this.fingerDown = true;
        this.toySpeed = 0;
        this.lastFingerAt = this.time.now;
        this.fingerX = pointer.worldX;
        this.fingerY = pointer.worldY;
        this.hint.setVisible(false);
        return;
      }
      const cat = over.find((o): o is CatSprite => o instanceof CatSprite);
      if (!cat) return;
      cat.lookToward(pointer.worldX);
      this.petting.begin(cat, pointer);
      this.hint.setVisible(false);
    });
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.wandMode) {
        if (this.fingerDown) this.moveFinger(pointer);
        return;
      }
      this.petting.move(pointer);
    });
    // 'pointerup' also fires when the finger is released outside the canvas; 'gameout' covers leaving it mid-drag.
    this.input.on('pointerup', () => this.endTouch());
    this.input.on('gameout', () => this.endTouch());
  }

  /** A small "profile" button at the top-right: his card, with hearts, mood, favourites and role. */
  private drawProfileButton(): void {
    const b = this.add.container(LOGICAL_WIDTH - 44, 28).setDepth(900);
    b.add([
      this.add.rectangle(0, 0, 72, 28, PAL.sageDark).setStrokeStyle(2, PAL.outline),
      this.add.text(0, 0, 'profile', { fontFamily: 'monospace', fontSize: '12px', color: css(PAL.cream) }).setOrigin(0.5),
    ]);
    b.setData('ui', true);
    b.setSize(72, 28).setInteractive();
    b.on('pointerup', () => {
      if (this.leaving) return;
      this.petting.cancel();
      this.profile.openResident(this.catId);
    });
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
    const bx = 48;
    const by = 596;
    const back = this.add.container(bx, by).setDepth(900);
    back.add([
      this.add.rectangle(0, 0, 80, 40, PAL.terracotta).setStrokeStyle(2, PAL.outline),
      this.add.text(0, 0, '← café', { fontFamily: 'monospace', fontSize: '13px', color: css(PAL.cream) }).setOrigin(0.5),
    ]);
    back.setData('ui', true);
    back.setSize(80, 40).setInteractive();
    back.on('pointerup', () => this.leave());

    // His favourite treat. Bottom-right; dimmed while he is busy or the last one was just now.
    const treat = catDef(this.catId).favourite.treat;
    this.treatButton = this.add.container(280, by).setDepth(900);
    this.treatButton.add([
      this.add.rectangle(0, 0, 140, 40, PAL.sage).setStrokeStyle(2, PAL.outline),
      this.add.text(0, 0, `treat: ${treat}`, { fontFamily: 'monospace', fontSize: '13px', color: css(PAL.cream) }).setOrigin(0.5),
    ]);
    this.treatButton.setData('ui', true);
    this.treatButton.setSize(140, 40).setInteractive();
    this.treatButton.on('pointerup', () => this.giveTreat());

    // The feather wand. A toggle: while it is on, dragging a finger plays instead of petting.
    this.wandButton = this.add.container(150, by).setDepth(900);
    this.wandLabel = this.add.text(0, 0, 'wand', { fontFamily: 'monospace', fontSize: '13px', color: css(PAL.cream) }).setOrigin(0.5);
    this.wandButton.add([this.add.rectangle(0, 0, 76, 40, PAL.dustyPink).setStrokeStyle(2, PAL.outline).setName('wandBg'), this.wandLabel]);
    this.wandButton.setData('ui', true);
    this.wandButton.setSize(76, 40).setInteractive();
    this.wandButton.on('pointerup', () => this.toggleWand());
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

  /** Turn wand mode on or off. Only on when he is calm and not being touched. */
  private toggleWand(): void {
    if (this.leaving) return;
    const bg = this.wandButton.getByName('wandBg') as Phaser.GameObjects.Rectangle;
    if (!this.wandMode) {
      if (!this.petting.canTreat()) return;
      this.wandMode = true;
      this.petting.suspend();
      this.wandLabel.setText('put away');
      bg.setFillStyle(PAL.terracotta);
      this.hint.setText('drag the feather').setVisible(true);
    } else {
      this.wandMode = false;
      this.fingerDown = false;
      this.feather.setVisible(false);
      this.tweens.killTweensOf(this.hop);
      this.hop.h = 0;
      this.cat.y = FEET.y;
      this.cat.lift = 0;
      this.wandAnim = '';
      this.petting.resume();
      this.wandLabel.setText('wand');
      bg.setFillStyle(PAL.dustyPink);
      this.hint.setText('drag to pet').setVisible(true);
    }
  }

  /** One frame of wand play: move the feather, let the cat react, act it out, and pay out the rewards. */
  private updateWand(dt: number): void {
    const cat = this.cat;
    const def = catDef(this.catId);
    const st = catStateFor(this.catId);
    if (this.time.now - this.lastFingerAt > 80) this.toySpeed *= Math.exp(-dt / 150); // a finger that has stopped is not fast

    const toy = this.fingerDown ? { x: this.fingerX, speed: this.toySpeed, height: Math.max(0, FEET.y - this.fingerY) } : null;
    const out = this.toyPlay.update(dt, toy, {
      x: cat.x,
      energy: st.energy,
      activity: def.traits.activity,
      shyness: def.traits.shyness,
      trust: trustOf(st.friendship, TUNING.friendship),
      minX: PLAY_MIN_X,
      maxX: LOGICAL_WIDTH - PLAY_MIN_X,
    });

    cat.x = Phaser.Math.Clamp(cat.x + (out.vx * dt) / 1000, PLAY_MIN_X, LOGICAL_WIDTH - PLAY_MIN_X);
    if (out.facing) cat.setFacing(out.facing);
    st.energy = Math.min(1, Math.max(0, st.energy - out.energyCost));

    // Resting when worn out (he curls up), walking while chasing or pouncing, otherwise watching.
    // His legs move whenever he is actually moving, not just when he has decided to chase (he slows down as he arrives).
    const anim = out.phase === 'tired' ? 'sleep' : out.phase === 'pounce' || Math.abs(out.vx) > 8 ? 'walk' : 'idle';
    if (anim !== this.wandAnim) {
      this.wandAnim = anim;
      cat.playAnim(anim);
    }
    cat.anims.timeScale = Math.abs(out.vx) > 8 ? Math.min(2.2, Math.max(0.6, Math.abs(out.vx) / 40)) : 1;

    this.feather.setVisible(this.fingerDown).setPosition(Math.round(this.fingerX), Math.round(this.fingerY));
    if (out.pounce) this.pounce(out.hop);
    if (out.tiredNow) this.pop('zzz');
  }

  /** A pounce: a hop (with his shadow staying on the floor), a chirp, and the reward. */
  private pounce(height: number): void {
    const cat = this.cat;
    const def = catDef(this.catId);
    const st = catStateFor(this.catId);
    this.tweens.add({
      targets: this.hop,
      h: height,
      duration: 170,
      yoyo: true,
      ease: 'Quad.easeOut',
      onUpdate: () => {
        cat.y = FEET.y - this.hop.h;
        cat.lift = this.hop.h;
      },
      onComplete: () => {
        this.hop.h = 0;
        cat.y = FEET.y;
        cat.lift = 0;
      },
    });

    const reward = pounceReward(def.favourite.toy, TUNING.play);
    const before = heartsOf(st.friendship, TUNING.friendship).hearts;
    Object.assign(st, afterPlay(st, reward.happiness, TUNING.play.pounceHunger));
    st.friendship = addPoints(st.friendship, reward.friendship, TUNING.friendship);
    audio.chirp();
    this.pop('!');
    if (heartsOf(st.friendship, TUNING.friendship).hearts > before) this.celebrateHeart();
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
