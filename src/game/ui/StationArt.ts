import Phaser from 'phaser';
import { PAL } from '../art/palette';
import { K, LIQUID, MEAT } from '../art/kitchenArt';
import type { StationId } from '../data/recipes';
import type { ArtState } from '../systems/ArtState';

const S = 2; // props are drawn at 1x and shown at 2x, so the pixels stay chunky and crisp
const DEPTH = 3;

const mix = (a: number, b: number, t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  const r = ((a >> 16) & 255) * (1 - k) + ((b >> 16) & 255) * k;
  const g = ((a >> 8) & 255) * (1 - k) + ((b >> 8) & 255) * k;
  const bl = (a & 255) * (1 - k) + (b & 255) * k;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
};

/** Which meat a dish is made of (for the colours of what is sliced and seared). */
export const meatOf = (item: string): string => (item.includes('chicken') || item === 'yaki-onigiri' ? 'chicken' : item.includes('tuna') || item.includes('taiyaki') ? 'tuna' : 'salmon');

/** Dishes that end up in a bowl rather than a cup, and the ones whose pot stage cooks rice first. */
const BOWL_DISHES = ['rice-bowl', 'yaki-onigiri', 'seared-tuna-bowl', 'chicken-soup', 'chowder'];
const RICE_FIRST = ['rice-bowl', 'yaki-onigiri', 'seared-tuna-bowl'];

/**
 * One station's animated scene: the props, and what happens to them in each step. Subclasses draw a station; the rules (which
 * step, how many taps, how far along) come from an ArtState, so nothing here decides anything about the game.
 */
abstract class Art {
  protected objs: Phaser.GameObjects.GameObject[] = [];
  private timers: Phaser.Time.TimerEvent[] = [];

  constructor(
    protected scene: Phaser.Scene,
    protected cx: number,
    /** The line the props stand on. */
    protected baseY: number,
  ) {}

  protected keep<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.objs.push(o);
    return o;
  }

  protected img(key: string, x: number, y: number, ox = 0.5, oy = 1): Phaser.GameObjects.Image {
    return this.keep(this.scene.add.image(x, y, key).setOrigin(ox, oy).setScale(S).setDepth(DEPTH));
  }

  protected box(x: number, y: number, w: number, h: number, colour: number, ox = 0, oy = 1): Phaser.GameObjects.Rectangle {
    return this.keep(this.scene.add.rectangle(x, y, w, h, colour).setOrigin(ox, oy).setDepth(DEPTH));
  }

  protected after(ms: number, fn: () => void): void {
    this.timers.push(this.scene.time.delayedCall(ms, fn));
  }

  /** A puff of steam or smoke that rises and fades. */
  protected puff(x: number, y: number, colour: number = PAL.cream, size = 4): void {
    const c = this.scene.add.circle(x, y, size, colour, 0.85).setDepth(DEPTH + 1);
    this.scene.tweens.add({ targets: c, y: y - 22, x: x + Phaser.Math.Between(-5, 5), alpha: 0, scale: 1.6, duration: 900, onComplete: () => c.destroy() });
  }

  /** A little burst of sparkles: something is done. */
  protected burst(x: number, y: number, colour: number = PAL.lampGlow, n = 7): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const c = this.scene.add.circle(x, y, 2, colour).setDepth(DEPTH + 1);
      this.scene.tweens.add({ targets: c, x: x + Math.cos(a) * 20, y: y + Math.sin(a) * 16, alpha: 0, duration: 520, onComplete: () => c.destroy() });
    }
  }

  /** A fresh dish is about to be made here. */
  abstract begin(s: ArtState): void;
  /** A step starts. */
  abstract enter(s: ArtState): void;
  /** A tap lands (the state is as it is after the tap). */
  abstract tap(s: ArtState): void;
  /** Nothing is being made: the station rests. */
  abstract reset(): void;
  /** The last stage has been finished. */
  finish(): void {
    this.burst(this.cx, this.baseY - 24);
  }
  update(_dtMs: number, _s: ArtState | null): void {}

  destroy(): void {
    for (const t of this.timers) t.remove(false);
    for (const o of this.objs) {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    }
    this.objs = [];
  }
}

/** The cutting board: a fillet, a knife that chops, and slices that fall into a pile. */
class BoardArt extends Art {
  private board = this.img(K.board, this.cx, this.baseY);
  private fillet = this.img(K.fillet('tuna'), this.cx - 14, this.baseY - 14).setVisible(false);
  private knife = this.img(K.knife, this.cx + 36, this.baseY - 62, 0.5, 0).setAngle(26);
  private pile: Phaser.GameObjects.Image[] = [];
  private meat = 'tuna';

  begin(): void {
    this.clearPile();
  }

  enter(s: ArtState): void {
    this.meat = meatOf(s.item);
    this.fillet.setTexture(K.fillet(this.meat)).setVisible(true).setCrop();
    this.knife.setPosition(this.cx + 36, this.baseY - 62).setAngle(26);
  }

  tap(s: ArtState): void {
    const left = this.fillet.x - 16 * S;
    const remaining = 1 - s.tapsDone / Math.max(1, s.taps);
    const cutX = left + 32 * S * remaining;
    this.knife.x = cutX + 2;
    this.scene.tweens.add({ targets: this.knife, angle: { from: 24, to: 0 }, duration: 70, yoyo: true });
    this.fillet.setCrop(0, 0, Math.max(0, 32 * remaining), 14);
    if (remaining <= 0.001) this.fillet.setVisible(false);
    // The slice falls onto the pile at the right.
    const n = this.pile.length;
    const slice = this.img(K.slice(this.meat), cutX + 6, this.baseY - 14);
    this.pile.push(slice);
    this.scene.tweens.add({ targets: slice, x: this.cx + 24 + (n % 3) * 13, y: this.baseY - 16 - Math.floor(n / 3) * 4, duration: 260, ease: 'Bounce.easeOut' });
  }

  reset(): void {
    this.fillet.setVisible(false);
    this.knife.setPosition(this.cx + 36, this.baseY - 62).setAngle(26);
    this.clearPile();
  }

  finish(): void {
    for (const p of this.pile) this.scene.tweens.add({ targets: p, scale: S * 1.25, duration: 120, yoyo: true });
    this.burst(this.cx + 36, this.baseY - 24);
  }

  private clearPile(): void {
    for (const p of this.pile) {
      this.objs = this.objs.filter((o) => o !== p);
      this.scene.tweens.killTweensOf(p);
      p.destroy();
    }
    this.pile = [];
  }

  override destroy(): void {
    void this.board;
    super.destroy();
  }
}

/** The grill: slices laid on the grate over flickering flames, sizzling, flipped, and taken off. */
class GrillArt extends Art {
  private grill = this.img(K.grill, this.cx, this.baseY);
  private flames = [-30, 0, 30].map((dx) => this.img(K.flame(0), this.cx + dx, this.baseY - 2));
  private meat = [-24, 0, 24].map((dx) => this.img(K.slice('salmon'), this.cx + dx, this.baseY - 30).setVisible(false));
  private clock = 0;
  private heat = 0.4;
  private sizzle = 0;

  begin(s: ArtState): void {
    const key = K.slice(meatOf(s.item));
    for (const m of this.meat) m.setTexture(key).setVisible(false).clearTint().setAngle(0).setAlpha(1);
  }

  enter(): void {}

  tap(s: ArtState): void {
    if (s.action === 'lay') {
      this.meat.forEach((m, i) => {
        m.setVisible(true).setAlpha(1).clearTint();
        m.y = this.baseY - 76;
        this.scene.tweens.add({ targets: m, y: this.baseY - 30, duration: 320, delay: i * 90, ease: 'Bounce.easeOut' });
      });
    } else if (s.action === 'flip') {
      this.meat.forEach((m, i) => this.scene.tweens.add({ targets: m, y: this.baseY - 58, angle: m.angle + 360, duration: 260, delay: i * 70, yoyo: false, onComplete: () => this.scene.tweens.add({ targets: m, y: this.baseY - 30, duration: 180, ease: 'Bounce.easeOut' }) }));
    } else if (s.action === 'takeout') {
      this.meat.forEach((m, i) => this.scene.tweens.add({ targets: m, y: this.baseY - 70, alpha: 0, duration: 420, delay: i * 70, onComplete: () => m.setVisible(false) }));
    }
  }

  reset(): void {
    for (const m of this.meat) m.setVisible(false);
    this.heat = 0.4;
  }

  override update(dt: number, s: ArtState | null): void {
    this.clock += dt;
    this.sizzle += dt;
    this.heat += ((s ? (s.action === 'sear' ? 1 : 0.8) : 0.4) - this.heat) * Math.min(1, dt / 200);
    const frame = Math.floor(this.clock / 140) % 2;
    this.flames.forEach((f, i) => {
      f.setTexture(K.flame((frame + i) % 2));
      f.setAlpha(0.35 + 0.65 * this.heat);
      f.setScale(S * (0.55 + 0.5 * this.heat));
    });
    if (s) {
      // Raw to seared as the stage goes on.
      const seared = MEAT[meatOf(s.item)].seared;
      const tint = mix(0xffffff, mix(0xffffff, seared, 0.55), Math.min(1, s.progress * 1.25));
      for (const m of this.meat) m.setTint(tint);
      if (s.action === 'sear' && this.sizzle > 200) {
        this.sizzle = 0;
        const x = this.cx + Phaser.Math.Between(-34, 34);
        const spark = this.scene.add.circle(x, this.baseY - 34, 1.5, PAL.lampGlow).setDepth(DEPTH + 1);
        this.scene.tweens.add({ targets: spark, y: spark.y - 12, x: x + Phaser.Math.Between(-6, 6), alpha: 0, duration: 380, onComplete: () => spark.destroy() });
        if (Math.random() < 0.4) this.puff(x, this.baseY - 38, PAL.steel, 3);
      }
    }
  }

  override destroy(): void {
    void this.grill;
    super.destroy();
  }
}

/** What a glass vessel looks like, in texture pixels: its size, and where its inside is. */
interface Vessel {
  key: string;
  w: number;
  h: number;
  /** The inside: left column and width, and the first and (exclusive) last row. */
  ix: number;
  iw: number;
  itop: number;
  ibottom: number;
}

const POT: Vessel = { key: K.pot, w: 44, h: 26, ix: 3, iw: 28, itop: 5, ibottom: 24 };
const KETTLE: Vessel = { key: K.kettle, w: 40, h: 30, ix: 7, iw: 22, itop: 10, ibottom: 27 };
const MIXER: Vessel = { key: K.mixer, w: 20, h: 26, ix: 4, iw: 12, itop: 7, ibottom: 17 };
/** The cup that drinks are poured into: inside columns 3..12, rows 5..14. */
const CUP: Vessel = { key: K.cup, w: 18, h: 16, ix: 3, iw: 10, itop: 5, ibottom: 14 };

/**
 * The drink stations (saucepot, tea kettle and mixer) share one scene: a glass vessel with a liquid in it, a jug that pours
 * milk, ingredients that fall in, steam, bubbles, a whisk, a spinning blend, a ladle, and a cup or bowl to pour out into.
 */
class VesselArt extends Art {
  private vessel: Vessel;
  private vx: number;
  private grp: Phaser.GameObjects.Container;
  private glassImg: Phaser.GameObjects.Image;
  private liquid: Phaser.GameObjects.Rectangle;
  private cupImg: Phaser.GameObjects.Image;
  private bowlImg: Phaser.GameObjects.Image;
  private cupLiquid: Phaser.GameObjects.Rectangle;
  private rice: Phaser.GameObjects.Ellipse;
  private jug: Phaser.GameObjects.Image;
  private whisk: Phaser.GameObjects.Image;
  private ladle: Phaser.GameObjects.Image;
  private stream: Phaser.GameObjects.Rectangle;
  private floaters: { img: Phaser.GameObjects.Image; phase: number }[] = [];
  private foam: Phaser.GameObjects.Arc[] = [];
  /** Things that fell in and were not kept on the surface, to tidy away. */
  private dropped: Phaser.GameObjects.Image[] = [];
  private liq = { level: 0, colour: LIQUID.water as number };
  private cup = { level: 0, colour: LIQUID.milk as number };
  private from = LIQUID.water as number;
  private to = LIQUID.water as number;
  private clock = 0;
  private emit = 0;
  private serveBowl = false;
  /** The liquid as this step began (a hold or a stir moves it gradually from here), and the spoon turning in a stir. */
  private stepStart = { level: 0, colour: LIQUID.water as number };
  private spoon: Phaser.GameObjects.Image | null = null;
  private swirlAcc = 0;
  private lastTurns = 0;
  private shake = 0;
  private holdPouring = false;

  constructor(scene: Phaser.Scene, cx: number, baseY: number, station: StationId) {
    super(scene, cx, baseY);
    this.vessel = station === 'pot' ? POT : station === 'kettle' ? KETTLE : MIXER;
    this.vx = cx - (station === 'mixer' ? 6 : 16);
    // The vessel and its liquid in a group, so they tilt together when poured out.
    this.grp = this.keep(scene.add.container(this.vx, baseY).setDepth(DEPTH));
    this.liquid = scene.add.rectangle(this.localLeft() + this.vessel.ix * S, this.localBottom(), this.vessel.iw * S, 0, LIQUID.water).setOrigin(0, 1);
    this.glassImg = scene.add.image(0, 0, this.vessel.key).setOrigin(0.5, 1).setScale(S);
    this.grp.add([this.liquid, this.glassImg]);
    // The cup (or bowl) it is poured into.
    const cupX = cx + 54;
    this.cupLiquid = this.box(cupX - (CUP.w * S) / 2 + CUP.ix * S, baseY - (CUP.h - CUP.ibottom) * S, CUP.iw * S, 0, LIQUID.milk);
    this.cupImg = this.img(K.cup, cupX, baseY);
    this.bowlImg = this.img(K.bowl, cupX, baseY).setVisible(false);
    this.rice = this.keep(scene.add.ellipse(cupX, baseY - 18, 36, 14, LIQUID.rice).setDepth(DEPTH).setVisible(false));
    this.jug = this.img(K.jug, this.vx + 22, baseY - this.vessel.h * S - 6, 0.5, 0.5).setVisible(false);
    this.whisk = this.img(K.whisk, this.vx, baseY - 6, 0.5, 1).setVisible(false);
    this.ladle = this.img(K.ladle, this.vx, baseY - 6, 0.5, 1).setVisible(false);
    this.stream = this.box(0, 0, 4, 0, LIQUID.milk, 0.5, 0).setVisible(false);
    this.redraw();
  }

  private localLeft(): number {
    return -(this.vessel.w * S) / 2;
  }
  private localBottom(): number {
    return -(this.vessel.h - this.vessel.ibottom) * S;
  }
  /** Where the surface of the liquid is, in the world. */
  private surfaceY(level = this.liq.level): number {
    return this.baseY - (this.vessel.h - this.vessel.ibottom) * S - level * (this.vessel.ibottom - this.vessel.itop) * S;
  }
  private rimY(): number {
    return this.baseY - this.vessel.h * S + (this.vessel.itop - 3) * S;
  }

  private redraw(): void {
    this.liquid.setFillStyle(this.liq.colour).setSize(this.vessel.iw * S, Math.max(0, this.liq.level * (this.vessel.ibottom - this.vessel.itop) * S)).setVisible(this.liq.level > 0.01);
    this.cupLiquid.setFillStyle(this.cup.colour).setSize(CUP.iw * S, Math.max(0, this.cup.level * (CUP.ibottom - CUP.itop) * S)).setVisible(this.cup.level > 0.01 && !this.serveBowl);
    this.rice.setVisible(this.serveBowl && this.cup.level > 0.01).setFillStyle(this.cup.colour);
  }

  /** Tween the liquid to a level and colour. */
  private fillTo(level: number, colour: number, ms: number): void {
    const start = { ...this.liq };
    this.scene.tweens.addCounter({ from: 0, to: 1, duration: ms, onUpdate: (t) => {
      const k = t.getValue() ?? 0;
      this.liq.level = start.level + (level - start.level) * k;
      this.liq.colour = mix(start.colour, colour, k);
    } });
  }

  private fillCup(level: number, colour: number, ms: number): void {
    this.cup.colour = colour;
    const start = this.cup.level;
    this.scene.tweens.addCounter({ from: 0, to: 1, duration: ms, onUpdate: (t) => (this.cup.level = start + (level - start) * (t.getValue() ?? 0)) });
  }

  begin(s: ArtState): void {
    this.clearBits();
    this.cup.level = 0;
    this.serveBowl = BOWL_DISHES.includes(s.item);
    this.cupImg.setVisible(!this.serveBowl);
    this.bowlImg.setVisible(this.serveBowl);
    this.grp.setAngle(0);
    const station = this.vessel === POT ? 'pot' : this.vessel === KETTLE ? 'kettle' : 'mixer';
    if (station === 'kettle') this.liq = { level: 0.6, colour: LIQUID.water };
    else if (s.item === 'milk-tea' && station === 'pot') this.liq = { level: 0.35, colour: LIQUID.tea };
    else if (s.item === 'grass-latte' && station === 'pot') this.liq = { level: 0.5, colour: LIQUID.smoothie }; // carried over from the mixer
    else if (station === 'pot' && (s.item === 'broth' || s.item === 'chicken-soup' || s.item === 'chowder' || (s.stage === 0 && RICE_FIRST.includes(s.item)))) this.liq = { level: 0.4, colour: LIQUID.water };
    else this.liq = { level: 0, colour: LIQUID.milk };
    this.from = this.to = this.liq.colour;
  }

  enter(s: ArtState): void {
    this.from = this.liq.colour;
    this.stepStart = { level: this.liq.level, colour: this.liq.colour };
    if (s.action === 'warm') this.to = mix(this.liq.colour, 0xf4d6c0, 0.55);
    else if (s.action === 'steep') this.to = LIQUID.tea;
    else if (s.action === 'simmer') this.to = s.item === 'chowder' ? 0xe8dcc0 : s.item === 'broth' || s.item === 'chicken-soup' ? LIQUID.broth : LIQUID.rice;
    else this.to = this.liq.colour;
    // A stir uses a whisk for frothing and blending, a ladle for soups and custards; the finger moves it (see `update`).
    this.spoon = s.kind === 'stir' ? (s.action === 'whisk' || s.action === 'blend' ? this.whisk : this.ladle) : null;
    this.whisk.setVisible(this.spoon === this.whisk);
    this.ladle.setVisible(this.spoon === this.ladle);
    this.lastTurns = s.turnsDone;
    if (s.kind === 'hold' && s.action === 'pour' && !s.isLast) {
      // Holding to pour: the jug tips over the vessel and stays there while the finger does.
      this.holdPouring = true;
      this.jug.setVisible(true).setAlpha(1).setAngle(-12).setPosition(this.vx + 24, this.rimY() - 22);
    } else if (this.holdPouring) {
      // The hold is over: put the jug away (a tapped pour puts its own away when it has finished).
      this.holdPouring = false;
      this.jug.setVisible(false);
      this.stream.setVisible(false);
    }
  }

  tap(s: ArtState): void {
    const pos = this.vx;
    switch (s.action) {
      case 'add':
        this.dropIn(s);
        break;
      case 'pour':
        if (s.isLast) this.pourOut();
        else this.pourIn(s);
        break;
      case 'whisk': {
        this.scene.tweens.add({ targets: this.whisk, x: { from: pos - 10, to: pos + 10 }, angle: { from: -14, to: 14 }, duration: 150, yoyo: true });
        const n = this.foam.length;
        if (n < 10) {
          const f = this.scene.add.circle(pos - 24 + (n % 5) * 12, this.surfaceY() + 2 - Math.floor(n / 5) * 3, 5, PAL.cream).setDepth(DEPTH + 1);
          this.foam.push(f);
        }
        this.liq.colour = mix(this.liq.colour, 0xe6d6b0, 0.3);
        this.puff(pos, this.rimY(), PAL.cream, 3);
        break;
      }
      case 'blend':
        this.scene.tweens.add({ targets: this.grp, x: { from: this.vx - 3, to: this.vx + 3 }, duration: 55, yoyo: true, repeat: 2, onComplete: () => (this.grp.x = this.vx) });
        this.liq.colour = mix(this.liq.colour, LIQUID.smoothie, 0.45 + 0.2 * (s.tapsDone / Math.max(1, s.taps)));
        this.burst(this.vx, this.surfaceY(), LIQUID.grass, 5);
        break;
      case 'scoop': {
        // The ladle dips in, comes up full, and tips into the cup or bowl.
        this.ladle.setVisible(true).setPosition(this.vx, this.rimY() - 30).setAngle(0);
        this.scene.tweens.chain({
          targets: this.ladle,
          tweens: [
            { y: this.surfaceY() + 4, duration: 260 },
            { y: this.rimY() - 26, duration: 240 },
            { x: this.cx + 54, duration: 320 },
            { angle: 50, duration: 200 },
          ],
          onComplete: () => {
            this.ladle.setVisible(false);
            this.fillCup(this.serveBowl ? 0.9 : 0.8, this.liq.colour, 500);
            this.fillTo(this.liq.level * 0.45, this.liq.colour, 500);
            this.burst(this.cx + 54, this.baseY - 28, PAL.cream, 5);
          },
        });
        break;
      }
      default:
        break;
    }
  }

  /** Ingredients fall into the vessel: leaves, grass, grains of rice, or a slice of salmon. */
  private dropIn(s: ArtState): void {
    const top = this.rimY() - 30;
    const item = s.item;
    const specs: { key: string; n: number; tint?: number }[] =
      this.vessel === KETTLE ? [{ key: K.leaf, n: 5 }] : this.vessel === MIXER ? [{ key: K.grass, n: 4 }] : s.stage === 0 && RICE_FIRST.includes(item) ? [{ key: K.grain, n: 12 }] : [{ key: K.slice(item.includes('chicken') ? 'chicken' : 'salmon'), n: 2 }];
    for (const sp of specs) {
      for (let i = 0; i < sp.n; i++) {
        const x = this.vx - 18 + Phaser.Math.Between(0, 36);
        const img = this.img(sp.key, x, top - Phaser.Math.Between(0, 20), 0.5, 0.5);
        this.dropped.push(img);
        const floating = sp.key === K.leaf || sp.key === K.grass;
        this.scene.tweens.add({
          targets: img,
          y: this.surfaceY() + (floating ? 2 : 8),
          duration: 380 + i * 50,
          delay: i * 60,
          ease: 'Quad.easeIn',
          onComplete: () => {
            if (floating) this.floaters.push({ img, phase: Math.random() * 6 });
            else this.scene.tweens.add({ targets: img, alpha: 0, duration: 500, onComplete: () => img.setVisible(false) });
          },
        });
      }
    }
    // The first ingredient clouds the liquid a little, and a grass-and-milk mix starts to look green.
    if (this.vessel === MIXER) this.fillTo(0.25, LIQUID.grass, 500);
    else if (s.stage === 0 && RICE_FIRST.includes(item)) this.fillTo(this.liq.level, mix(LIQUID.water, LIQUID.rice, 0.4), 600);
    else if (item === 'broth' || item === 'chicken-soup') this.fillTo(this.liq.level, mix(LIQUID.water, LIQUID.broth, 0.35), 600);
  }

  /** A jug tips and a white stream fills the vessel. */
  /** What the liquid becomes when milk has been poured in: how high it stands, and what colour. */
  private pourTarget(s: ArtState): { level: number; colour: number } {
    const item = s.item;
    if (item === 'milk-tea') return { level: 0.75, colour: 0xd8c49a };
    if (item === 'smoothie' || item === 'grass-latte') return { level: 0.55, colour: mix(LIQUID.grass, LIQUID.milk, 0.5) };
    if (item === 'chowder') return { level: 0.7, colour: mix(this.stepStart.colour, LIQUID.milk, 0.6) };
    return { level: 0.62, colour: LIQUID.milk };
  }

  private pourIn(s: ArtState): void {
    const { colour, level } = this.pourTarget(s);
    this.jug.setVisible(true).setAngle(0).setPosition(this.vx + 24, this.rimY() - 22);
    this.stream.setFillStyle(LIQUID.milk).setPosition(this.vx + 2, this.rimY() - 12).setSize(5, 0).setVisible(true);
    this.scene.tweens.add({ targets: this.jug, angle: -42, duration: 220 });
    this.scene.tweens.add({ targets: this.stream, height: Math.max(8, this.surfaceY(level) - (this.rimY() - 12)), duration: 260, delay: 160 });
    this.after(180, () => this.fillTo(level, colour, 700));
    this.after(900, () => {
      this.stream.setVisible(false);
      this.scene.tweens.add({ targets: this.jug, angle: 0, alpha: 0, duration: 240, onComplete: () => this.jug.setVisible(false).setAlpha(1) });
    });
  }

  /** The vessel tips and everything pours into the cup. */
  private pourOut(): void {
    const cupX = this.cx + 54;
    this.scene.tweens.add({ targets: this.grp, angle: 26, duration: 320 });
    this.stream.setFillStyle(this.liq.colour).setPosition(this.vx + 40, this.rimY() - 4).setSize(4, 0).setVisible(true);
    this.scene.tweens.add({ targets: this.stream, height: this.baseY - 30 - (this.rimY() - 4), duration: 260, delay: 280 });
    this.after(300, () => {
      this.fillCup(this.vessel === MIXER ? 0.9 : 0.85, this.liq.colour, 900);
      this.fillTo(0, this.liq.colour, 900);
    });
    this.after(1250, () => {
      this.stream.setVisible(false);
      this.scene.tweens.add({ targets: this.grp, angle: 0, duration: 320 });
      this.burst(cupX, this.baseY - 30, PAL.cream, 6);
    });
    this.stream.x = cupX - 22;
  }

  private clearBits(): void {
    for (const f of this.floaters) {
      this.objs = this.objs.filter((o) => o !== f.img);
      f.img.destroy();
    }
    this.floaters = [];
    for (const d of this.dropped) {
      this.objs = this.objs.filter((o) => o !== d);
      this.scene.tweens.killTweensOf(d);
      d.destroy();
    }
    this.dropped = [];
    for (const f of this.foam) f.destroy();
    this.foam = [];
    this.whisk.setVisible(false);
    this.ladle.setVisible(false);
    this.jug.setVisible(false);
    this.stream.setVisible(false);
  }

  reset(): void {
    this.clearBits();
    this.grp.setAngle(0);
    this.liq.level = 0;
    this.cup.level = 0;
    this.redraw();
  }

  finish(): void {
    this.burst(this.cx + 54, this.baseY - 34);
  }

  override update(dt: number, s: ArtState | null): void {
    this.clock += dt;
    this.emit += dt;
    this.fingerWork(dt, s);
    if (s && (s.action === 'warm' || s.action === 'steep' || s.action === 'simmer')) {
      this.liq.colour = mix(this.from, this.to, s.stepProgress);
      if (this.emit > (s.action === 'simmer' ? 260 : 340)) {
        this.emit = 0;
        const x = this.vx + Phaser.Math.Between(-20, 20);
        this.puff(x, this.rimY() - 2, s.action === 'steep' ? PAL.glassLight : PAL.cream, 3);
        if (s.action === 'simmer') {
          const b = this.scene.add.circle(this.vx + Phaser.Math.Between(-22, 22), this.surfaceY() + 3, 2, PAL.cream).setDepth(DEPTH + 1);
          this.scene.tweens.add({ targets: b, y: b.y - 6, scale: 1.8, alpha: 0, duration: 420, onComplete: () => b.destroy() });
        }
      }
    } else if (s && s.item === 'milk' && s.action === 'pour' && s.stepIndex > 0) {
      // Milk is steaming and waiting to be poured out before it cools down!
      if (this.emit > 220) {
        this.emit = 0;
        const x = this.vx + Phaser.Math.Between(-18, 18);
        this.puff(x, this.rimY() - 2, PAL.cream, 3.5);
      }
    }
    // Leaves and blades bob on the surface.
    for (const f of this.floaters) {
      f.img.y = this.surfaceY() + 2 + Math.sin(this.clock / 420 + f.phase) * 2;
      f.img.x += Math.cos(this.clock / 700 + f.phase) * 0.12;
    }
    this.redraw();
  }

  /**
   * The steps that follow the finger rather than answer a tap. Holding to pour: the jug stays tipped and a stream runs, filling the
   * vessel in step with how long the finger has been down. Stirring: a spoon goes round the vessel as far as the finger has, the liquid
   * swirling and (for a whisk or blender) turning to froth or to green as it goes.
   */
  private fingerWork(dt: number, s: ArtState | null): void {
    if (s && s.kind === 'hold' && s.action === 'pour' && !s.isLast) {
      const { level, colour } = this.pourTarget(s);
      this.liq.level = this.stepStart.level + (level - this.stepStart.level) * s.stepProgress;
      this.liq.colour = mix(this.stepStart.colour, colour, s.stepProgress);
      const wantAngle = s.holding ? -42 : -12;
      this.jug.angle += (wantAngle - this.jug.angle) * Math.min(1, dt / 90);
      const from = this.rimY() - 12;
      this.stream.setFillStyle(LIQUID.milk).setPosition(this.vx + 2, from).setSize(5, Math.max(6, this.surfaceY() - from)).setVisible(s.holding);
    }
    if (s && s.kind === 'stir' && this.spoon) {
      const theta = s.turnsDone * Math.PI * 2;
      const ring = this.vessel.iw * S * 0.28;
      const sx = this.vx + Math.cos(theta) * ring;
      const sy = this.surfaceY() + 10 + Math.sin(theta) * 3;
      this.spoon.setPosition(sx, sy).setAngle(Math.cos(theta) * 14);
      // The liquid swirls, and the more it is stirred the more it turns into what it is becoming.
      const moved = Math.abs(s.turnsDone - this.lastTurns);
      this.lastTurns = s.turnsDone;
      if (moved > 0.0005) this.shake = 140;
      this.swirlAcc += moved;
      if (this.swirlAcc > 0.045) {
        this.swirlAcc = 0;
        const d = this.scene.add.circle(this.vx + Math.cos(theta + 1.2) * ring * 1.1, this.surfaceY() + 3 + Math.sin(theta + 1.2) * 2, 2.5, this.spoon === this.whisk ? PAL.cream : PAL.creamShade, 0.8).setDepth(DEPTH + 1);
        this.scene.tweens.add({ targets: d, alpha: 0, scale: 1.8, duration: 420, onComplete: () => d.destroy() });
      }
      const goal = s.action === 'blend' ? LIQUID.smoothie : s.action === 'whisk' ? 0xe6d6b0 : mix(this.stepStart.colour, LIQUID.broth, 0.5);
      this.liq.colour = mix(this.stepStart.colour, goal, s.stepProgress);
    }
    // A blender shakes while it works.
    this.shake = Math.max(0, this.shake - dt);
    this.grp.x = this.vx + (this.shake > 0 && s?.action === 'blend' ? Math.sin(this.clock / 24) * 2 : 0);
  }

  override destroy(): void {
    void this.glassImg;
    super.destroy();
  }
}

/** Compact scale for the taiyaki iron so its open lid and flip stay clear of the station title and prompt text. */
const IRON_S = 1.45;
const IRON_OPEN_Y = -24;
const IRON_CLOSED_Y = -11;

/** The taiyaki iron: batter, a plate that presses down, steam while it bakes, a flip, and a golden fish cake taken out. */
class IronArt extends Art {
  private grp: Phaser.GameObjects.Container;
  private bottom: Phaser.GameObjects.Image;
  private top: Phaser.GameObjects.Image;
  private batter: Phaser.GameObjects.Rectangle;
  private cake: Phaser.GameObjects.Image;
  private glow: Phaser.GameObjects.Rectangle;
  private emit = 0;
  private clock = 0;
  private busy = false;

  constructor(scene: Phaser.Scene, cx: number, baseY: number) {
    super(scene, cx, baseY);
    this.grp = this.keep(scene.add.container(cx, baseY - 14).setDepth(DEPTH));
    this.glow = scene.add.rectangle(0, 3, 72, 7, PAL.terracotta, 0).setOrigin(0.5, 0);
    this.bottom = scene.add.image(0, 0, K.ironBottom).setScale(IRON_S).setOrigin(0.5, 0.5);
    this.batter = scene.add.rectangle(-1, -1, 46, 5, 0xf0d890).setVisible(false);
    this.cake = scene.add.image(-1, -6, K.taiyaki).setScale(IRON_S).setTint(0xe0a050).setVisible(false);
    this.top = scene.add.image(0, IRON_OPEN_Y, K.ironTop).setScale(IRON_S).setOrigin(0.5, 0.5).setAngle(-12);
    this.grp.add([this.glow, this.bottom, this.batter, this.cake, this.top]);
  }

  begin(): void {
    this.reset();
  }

  enter(s: ArtState): void {
    if (s.action === 'press') {
      this.reset();
      if (s.kind === 'hold') this.batter.setVisible(true); // holding to press: the batter is in, the lid comes down as the finger stays
    } else if (s.action === 'bake') this.closed();
  }

  private closed(): void {
    this.top.setPosition(0, IRON_CLOSED_Y).setAngle(0);
    this.batter.setVisible(false);
  }

  tap(s: ArtState): void {
    if (s.action === 'press') {
      this.batter.setVisible(true);
      this.scene.tweens.add({ targets: this.top, y: IRON_CLOSED_Y, angle: 0, duration: 190, ease: 'Back.easeIn', onComplete: () => this.puff(this.cx, this.baseY - 26, PAL.cream, 3) });
    } else if (s.action === 'flip') {
      this.busy = true;
      this.scene.tweens.add({ targets: this.grp, y: this.baseY - 26, duration: 190, yoyo: true });
      this.scene.tweens.add({ targets: this.grp, angle: this.grp.angle + 360, duration: 380, onComplete: () => (this.busy = false) });
    } else if (s.action === 'takeout') {
      this.batter.setVisible(false);
      this.cake.setVisible(true).setAlpha(1).setY(-6);
      this.scene.tweens.add({ targets: this.top, y: IRON_OPEN_Y, angle: -12, duration: 240 });
      this.scene.tweens.add({ targets: this.cake, y: -26, duration: 380, delay: 220 });
      this.scene.tweens.add({ targets: this.cake, alpha: 0, duration: 340, delay: 680, onComplete: () => this.cake.setVisible(false) });
      this.burst(this.cx, this.baseY - 34, PAL.lampGlow, 7);
    }
  }

  reset(): void {
    this.scene.tweens.killTweensOf(this.grp);
    this.grp.setAngle(0).setY(this.baseY - 14);
    this.top.setPosition(0, IRON_OPEN_Y).setAngle(-12);
    this.batter.setVisible(false);
    this.cake.setVisible(false);
    this.glow.setAlpha(0);
    this.busy = false;
  }

  override update(dt: number, s: ArtState | null): void {
    this.clock += dt;
    this.emit += dt;
    // Holding to press: the lid lowers onto the batter in step with how long the finger has been down.
    if (s && s.kind === 'hold' && s.action === 'press') {
      const t = s.stepProgress;
      this.top.setPosition(0, IRON_OPEN_Y + (IRON_CLOSED_Y - IRON_OPEN_Y) * t).setAngle(-12 * (1 - t));
      this.batter.setVisible(true).setScale(1 + 0.12 * t, 1 - 0.3 * t);
      if (s.holding && this.emit > 260) {
        this.emit = 0;
        this.puff(this.cx + Phaser.Math.Between(-30, 30), this.baseY - 24, PAL.cream, 2.5);
      }
    } else {
      this.batter.setScale(1);
    }
    const baking = !!s && s.action === 'bake';
    const urgent = !!s && s.timeoutLeft !== null;
    this.glow.setAlpha(urgent ? 0.5 + 0.35 * Math.sin(this.clock / 90) : baking ? 0.35 + 0.2 * Math.sin(this.clock / 160) : 0);
    if ((baking || urgent) && !this.busy && this.emit > (urgent ? 200 : 320)) {
      this.emit = 0;
      this.puff(this.cx + Phaser.Math.Between(-26, 26), this.baseY - 26, urgent && (s.timeoutLeft ?? 1) < 0.4 ? PAL.steel : PAL.cream, 3);
    }
  }
}

/**
 * One station's animation: pick the right scene for the station, and turn what the game says (a job, a step, a tap) into
 * what the props do. Safe to call every frame.
 */
export class StationArt {
  private art: Art;
  private key = '';
  private last: ArtState | null = null;
  private autoTapped = 0;
  private resetTimer: Phaser.Time.TimerEvent | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    station: StationId,
    cx: number,
    baseY: number,
  ) {
    this.art = station === 'board' ? new BoardArt(scene, cx, baseY) : station === 'grill' ? new GrillArt(scene, cx, baseY) : station === 'iron' ? new IronArt(scene, cx, baseY) : new VesselArt(scene, cx, baseY, station);
  }

  /** Bring the animation up to date with the station's state (null when it is idle). */
  sync(state: ArtState | null, dtMs: number): void {
    if (!state) {
      if (this.last) {
        // The stage has just finished: let the finishing touch play, then rest.
        this.art.finish();
        this.last = null;
        this.key = '';
        this.resetTimer = this.scene.time.delayedCall(1700, () => this.art.reset());
      }
      this.art.update(dtMs, null);
      return;
    }
    if (this.resetTimer) {
      this.resetTimer.remove(false);
      this.resetTimer = null;
    }
    const stageKey = `${state.item}:${state.stage}`;
    const key = `${stageKey}:${state.stepIndex}`;
    if (key !== this.key) {
      if (!this.key.startsWith(`${stageKey}:`)) {
        this.art.reset();
        this.art.begin(state);
      }
      this.key = key;
      this.autoTapped = 0;
      this.art.enter(state);
    }
    // A staff cat has no finger: play her taps as the step runs.
    if (state.auto && (state.kind === 'tap' || state.kind === 'swipe')) {
      while (this.autoTapped < state.tapsDone) {
        this.autoTapped++;
        this.art.tap({ ...state, tapsDone: this.autoTapped });
      }
    }
    this.last = state;
    this.art.update(dtMs, state);
  }

  /** The player tapped; `after` is the station's state just after the tap (before the step moved on). */
  tapped(after: ArtState): void {
    this.art.tap(after);
  }

  destroy(): void {
    this.resetTimer?.remove(false);
    this.art.destroy();
  }
}
