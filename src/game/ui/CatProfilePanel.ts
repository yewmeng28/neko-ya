import Phaser from 'phaser';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../constants';
import { PAL } from '../art/palette';
import { atlasKey } from '../art/atlas';
import { audio } from '../audio/audio';
import { CATS, catDef } from '../data/cats';
import { coatCatId } from '../data/visitors';
import { catStateFor } from '../state/catState';
import { economy } from '../state/economyState';
import { regulars } from '../state/regularsState';
import { ensureHeartTexture, HEART_KEY } from '../systems/PettingController';
import { MAX_HEARTS } from '../systems/Friendship';
import { regularProfile, residentProfile } from '../systems/Profile';
import { trustHearts } from '../systems/Regulars';
import { cosmeticsFor } from '../systems/Wardrobe';
import { wardrobe } from '../state/wardrobeState';
import { CosmeticOverlay } from './CosmeticOverlay';

const css = (n: number) => '#' + n.toString(16).padStart(6, '0');
const D = 2500;

/**
 * The cat profile panel: a friendly card for a resident (hearts, mood, favourites, role), for a regular who visits (how fond
 * they are, and the invitation to stay once they are), and a roster of everyone. It only draws; what it shows is worked out
 * in systems/Profile.ts, and adopting is done by the scene through `onAdopt`. Drawn from scratch each time it changes.
 */
export class CatProfilePanel {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private overlays: CosmeticOverlay[] = [];
  private open_ = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly options: {
      /** The player invited a regular to stay. Returns a message to show (what happened). */
      onAdopt?: (regularId: string) => string;
    } = {},
  ) {}

  get isOpen(): boolean {
    return this.open_;
  }

  close(): void {
    this.clear();
    this.open_ = false;
  }

  private clear(): void {
    for (const o of this.objects) o.destroy();
    this.objects = [];
    for (const o of this.overlays) o.destroy();
    this.overlays = [];
  }

  /** A cat's portrait, wearing whatever he wears. */
  private portrait(catId: string, atlas: string, x: number, y: number, add: <T extends Phaser.GameObjects.GameObject>(o: T) => T): void {
    const img = add(this.scene.add.image(x, y, atlasKey(atlas), 'idle_0').setScale(3).setDepth(D + 2));
    const overlay = new CosmeticOverlay(this.scene, img);
    overlay.update(wardrobe.wornBy(catId), 'idle', 0, D + 2);
    this.overlays.push(overlay);
  }

  /** The shared frame: a dimmed backdrop that swallows taps, the card, and helpers to draw on it. */
  private frame(title: string, back: (() => void) | null) {
    this.clear();
    this.open_ = true;
    const scene = this.scene;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.objects.push(o);
      return o;
    };
    add(scene.add.rectangle(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 0x000000, 0.6).setOrigin(0).setDepth(D).setInteractive());
    add(scene.add.rectangle(12, 36, 336, 570, PAL.cream).setOrigin(0).setStrokeStyle(2, PAL.outline).setDepth(D + 1));
    const label = (x: number, y: number, text: string, size = 11, colour: number = PAL.outline, originX = 0.5, wrap = 0) =>
      add(
        scene.add
          .text(x, y, text, { fontFamily: 'monospace', fontSize: `${size}px`, color: css(colour), wordWrap: wrap ? { width: wrap } : undefined })
          .setOrigin(originX, 0.5)
          .setDepth(D + 2),
      );
    const button = (x: number, y: number, w: number, text: string, enabled: boolean, onTap: () => void, colour: number = PAL.sage) => {
      const box = add(scene.add.rectangle(x, y, w, 30, enabled ? colour : PAL.creamShade).setStrokeStyle(2, enabled ? PAL.outline : PAL.steel).setDepth(D + 2));
      label(x, y, text, 11, enabled ? PAL.outline : PAL.steelDark);
      if (enabled) box.setInteractive({ useHandCursor: true }).on('pointerdown', onTap);
    };
    const hearts = (cx: number, y: number, whole: number, progress = 0) => {
      ensureHeartTexture(scene);
      for (let i = 0; i < MAX_HEARTS; i++) {
        const img = add(scene.add.image(cx - 40 + i * 20, y, HEART_KEY).setScale(2).setDepth(D + 2));
        if (i < whole) img.setAlpha(1);
        else if (i === whole) img.setAlpha(0.3 + 0.7 * progress).setTint(0xcccccc);
        else img.setAlpha(0.25).setTint(0xcccccc);
      }
    };
    const bar = (y: number, name: string, value: number, colour: number) => {
      label(32, y, name, 10, PAL.outlineSoft, 0);
      add(scene.add.rectangle(110, y, 180, 10, PAL.creamShade).setOrigin(0, 0.5).setStrokeStyle(1, PAL.outline).setDepth(D + 2));
      add(scene.add.rectangle(110, y, Math.max(1, 178 * value), 8, colour).setOrigin(0, 0.5).setDepth(D + 3));
    };
    label(LOGICAL_WIDTH / 2, 54, title, 11, PAL.outlineSoft);
    button(LOGICAL_WIDTH / 2, 584, 120, back ? 'back' : 'close', true, () => (back ? back() : this.close()), PAL.terracotta);
    return { add, label, button, hearts, bar };
  }

  /** A resident cat's card. */
  openResident(catId: string, back: (() => void) | null = null): void {
    const def = catDef(catId);
    const p = residentProfile(def, catStateFor(catId));
    const { add, label, button, hearts, bar } = this.frame('PROFILE', back);
    this.portrait(catId, catId, LOGICAL_WIDTH / 2, 150, add);
    label(LOGICAL_WIDTH / 2, 214, p.name, 20);
    label(LOGICAL_WIDTH / 2, 238, p.role, 10, PAL.terracotta);
    hearts(LOGICAL_WIDTH / 2, 266, p.hearts, p.heartProgress);
    label(LOGICAL_WIDTH / 2, 304, p.personality, 11, PAL.outline, 0.5, 290).setAlign('center');
    bar(352, 'happy', p.happiness, PAL.dustyPink);
    bar(372, 'full', p.fullness, PAL.sage);
    bar(392, 'energy', p.energy, PAL.honey);
    label(32, 432, 'FAVOURITES', 10, PAL.outlineSoft, 0);
    label(32, 454, `treat: ${p.treat}`, 12, PAL.outline, 0);
    label(32, 474, `toy: ${p.toy}`, 12, PAL.outline, 0);
    label(32, 494, `likes: ${p.activity}`, 12, PAL.outline, 0, 300);
    if (wardrobe.canWear(catId)) button(LOGICAL_WIDTH / 2, 516, 150, 'wardrobe', true, () => this.openWardrobe(catId, () => this.openResident(catId, back)), PAL.dustyPink);
    label(LOGICAL_WIDTH / 2, 546, 'Tap him in the café to play, pet or feed him.', 9, PAL.outlineSoft);
  }

  /**
   * The wardrobe for a staff cat: hats and neckwear to buy, put on or take off, with her portrait showing how she looks.
   * Buying a piece puts it straight on.
   */
  openWardrobe(catId: string, back: () => void, note = ''): void {
    const name = catDef(catId).name;
    const { add, label, button } = this.frame(`${name.toUpperCase()}'S WARDROBE`, back);
    this.portrait(catId, catId, LOGICAL_WIDTH / 2, 132, add);
    label(LOGICAL_WIDTH - 24, 56, `fish ${economy.fish} · lv ${economy.level}`, 11, PAL.terracotta, 1);
    const worn = wardrobe.wornBy(catId);
    let y = 226;
    for (const [slot, title] of [['hat', 'HATS'], ['neck', 'NECK']] as const) {
      label(24, y, title, 10, PAL.outlineSoft, 0);
      y += 28;
      for (const c of cosmeticsFor(slot)) {
        label(24, y, c.name, 12, PAL.outline, 0);
        const wearing = worn[slot]?.id === c.id;
        if (wearing) {
          button(274, y, 108, 'take off', true, () => {
            wardrobe.takeOff(catId, slot);
            this.openWardrobe(catId, back, `${c.name} is off.`);
          });
        } else if (wardrobe.owns(c.id)) {
          button(274, y, 108, 'wear', true, () => {
            wardrobe.wear(catId, c.id);
            audio.chirp();
            this.openWardrobe(catId, back, `${name} is wearing the ${c.name.toLowerCase()}.`);
          });
        } else {
          const locked = economy.level < c.minLevel;
          button(274, y, 108, locked ? `level ${c.minLevel}` : `${c.price} fish`, !locked && economy.fish >= c.price, () => {
            if (!wardrobe.buy(c.id, economy).ok) return;
            wardrobe.wear(catId, c.id);
            audio.chirp();
            this.openWardrobe(catId, back, `Bought: ${name} is wearing the ${c.name.toLowerCase()}!`);
          });
        }
        y += 40;
      }
      y += 4;
    }
    label(LOGICAL_WIDTH / 2, 548, note, 10, PAL.terracotta);
  }

  /** A visiting regular's card, with the invitation to stay if they are fond enough. */
  openRegular(regularId: string, back: (() => void) | null = null, note = ''): void {
    const r = regulars.get(regularId);
    if (!r) {
      this.close();
      return;
    }
    const p = regularProfile(r, regulars, economy.level, CATS.length, economy.extraResidents);
    const { add, label, button, hearts } = this.frame('A REGULAR', back);
    add(this.scene.add.image(LOGICAL_WIDTH / 2, 150, atlasKey(coatCatId(p.coatId)), 'idle_0').setScale(3).setDepth(D + 2));
    label(LOGICAL_WIDTH / 2, 214, p.name, 20);
    label(LOGICAL_WIDTH / 2, 238, `${p.kindName} · ${p.visits} ${p.visits === 1 ? 'visit' : 'visits'}`, 10, PAL.terracotta);
    hearts(LOGICAL_WIDTH / 2, 266, p.hearts);
    label(LOGICAL_WIDTH / 2, 304, p.blurb, 11, PAL.outline, 0.5, 290).setAlign('center');
    label(32, 352, 'FAVOURITE DISH', 10, PAL.outlineSoft, 0);
    label(32, 374, p.favourite, 13, PAL.outline, 0);
    label(LOGICAL_WIDTH / 2, 430, p.offer.hint, 11, p.offer.state === 'ready' ? PAL.sageDark : PAL.outlineSoft, 0.5, 290).setAlign('center');
    button(LOGICAL_WIDTH / 2, 500, 200, 'invite to stay', p.offer.state === 'ready', () => {
      const message = this.options.onAdopt?.(r.id) ?? '';
      audio.chirp();
      this.close();
      void message;
    });
    label(LOGICAL_WIDTH / 2, 540, note, 10, PAL.terracotta);
  }

  /** Everyone: the residents, then the regulars. Tap a row for their card. */
  openRoster(): void {
    const { add, label } = this.frame('THE CATS', null);
    let y = 82;
    label(24, y, 'RESIDENTS', 10, PAL.outlineSoft, 0);
    y += 24;
    const row = (portraitKey: string, name: string, detail: string, tag: string, onTap: () => void) => {
      const box = add(this.scene.add.rectangle(20, y - 15, 320, 30, PAL.creamShade, 0.6).setOrigin(0).setStrokeStyle(1, PAL.steel).setDepth(D + 2).setInteractive({ useHandCursor: true }));
      box.on('pointerdown', onTap);
      add(this.scene.add.image(40, y + 6, portraitKey, 'idle_0').setScale(0.75).setDepth(D + 3));
      label(62, y - 5, name, 12, PAL.outline, 0);
      label(62, y + 8, detail, 9, PAL.outlineSoft, 0);
      label(332, y, tag, 10, PAL.terracotta, 1);
      y += 34;
    };
    for (const def of CATS) {
      const p = residentProfile(def, catStateFor(def.id));
      row(atlasKey(def.id), def.name, p.role, `${p.hearts}/5`, () => this.openResident(def.id, () => this.openRoster()));
    }
    y += 6;
    label(24, y, 'REGULARS', 10, PAL.outlineSoft, 0);
    y += 24;
    if (regulars.state.regulars.length === 0) {
      label(24, y - 4, 'Cats who have a lovely visit may come back.', 10, PAL.outlineSoft, 0);
    }
    for (const r of regulars.state.regulars) {
      const p = regularProfile(r, regulars, economy.level, CATS.length, economy.extraResidents);
      const ready = p.offer.state === 'ready';
      row(atlasKey(coatCatId(r.coatId)), r.name, `${p.kindName} · ${r.visits} ${r.visits === 1 ? 'visit' : 'visits'}`, ready ? 'invite!' : `${trustHearts(r.trust)}/5`, () => this.openRegular(r.id, () => this.openRoster()));
    }
  }
}
