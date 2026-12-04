import Phaser from 'phaser';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../constants';
import { PAL } from '../art/palette';
import { audio } from '../audio/audio';
import { slot, type SlotSize } from '../data/cafeLayout';
import type { Furniture } from '../data/furniture';
import { economy } from '../state/economyState';
import { pickUpFurniture, placeFurniture, room } from '../state/roomState';
import { furnitureFor } from '../systems/Room';

const css = (n: number) => '#' + n.toString(16).padStart(6, '0');
const SIZE_NAME: Record<SlotSize, string> = { large: 'large spot', small: 'small spot', wall: 'window spot' };
const D = 2000;

/**
 * The furniture panel for one slot of the café: what stands there (and lifting it), what is in the store (and placing it), and
 * the shop (buying more). It only draws and passes taps on; the rules are in systems/Room.ts. Drawn from scratch each time
 * something changes, which is a few dozen objects while it is open.
 */
export class FurniturePanel {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private slotId: string | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    /** Seats cats are using right now, so furniture in use is not lifted from under them. */
    private readonly takenSeats: () => ReadonlySet<string>,
  ) {}

  get isOpen(): boolean {
    return this.slotId !== null;
  }

  open(slotId: string, note = ''): void {
    this.destroyObjects();
    this.slotId = slotId;
    const s = slot(slotId);
    if (!s) return;
    const scene = this.scene;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.objects.push(o);
      return o;
    };
    const label = (x: number, y: number, text: string, size = 11, colour: number = PAL.outline, originX = 0.5) =>
      add(scene.add.text(x, y, text, { fontFamily: 'monospace', fontSize: `${size}px`, color: css(colour) }).setOrigin(originX, 0.5).setDepth(D + 2));
    const button = (right: number, y: number, w: number, text: string, enabled: boolean, onTap: () => void) => {
      const box = add(scene.add.rectangle(right, y, w, 26, enabled ? PAL.sage : PAL.creamShade).setOrigin(1, 0.5).setStrokeStyle(2, enabled ? PAL.outline : PAL.steel).setDepth(D + 2));
      label(right - w / 2, y, text, 10, enabled ? PAL.outline : PAL.steelDark);
      if (enabled) box.setInteractive({ useHandCursor: true }).on('pointerdown', onTap);
    };
    const row = (y: number, f: Furniture) => {
      label(24, y - 8, f.name, 11, PAL.outline, 0);
      label(24, y + 8, f.blurb, 9, PAL.outlineSoft, 0);
    };

    add(scene.add.rectangle(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 0x000000, 0.6).setOrigin(0).setDepth(D).setInteractive());
    add(scene.add.rectangle(12, 36, 336, 570, PAL.cream).setOrigin(0).setStrokeStyle(2, PAL.outline).setDepth(D + 1));
    label(24, 56, s.name, 13, PAL.outline, 0);
    label(24, 74, `a ${SIZE_NAME[s.size]}`, 9, PAL.outlineSoft, 0);
    label(336, 56, `fish ${economy.fish} · lv ${economy.level}`, 11, PAL.terracotta, 1);

    // What stands here now.
    let y = 104;
    label(24, y, 'HERE', 10, PAL.outlineSoft, 0);
    y += 26;
    const here = room.furnitureAt(slotId);
    if (here) {
      row(y, here);
      const inUse = room.inUse(slotId, this.takenSeats());
      button(336, y, 92, inUse ? 'in use' : 'pick up', !inUse, () => {
        const r = pickUpFurniture(slotId, this.takenSeats());
        audio.pour();
        this.open(slotId, r.ok ? `${here.name} is in the store.` : 'A cat is using it.');
      });
    } else {
      label(24, y, 'Empty. Put something here.', 11, PAL.outlineSoft, 0);
    }
    y += 40;

    // What is in the store, ready to place.
    const store = furnitureFor(s.size).filter((f) => room.freeCount(f.id) > 0);
    label(24, y, 'IN THE STORE', 10, PAL.outlineSoft, 0);
    y += 26;
    if (store.length === 0) {
      label(24, y, 'Nothing spare. Buy something below.', 10, PAL.outlineSoft, 0);
      y += 30;
    }
    for (const f of store) {
      row(y, f);
      button(336, y, 92, `place (${room.freeCount(f.id)})`, !here, () => {
        placeFurniture(slotId, f.id);
        audio.chirp();
        this.open(slotId, `${f.name} placed.`);
      });
      y += 44;
    }

    // The shop.
    y += 6;
    label(24, y, 'SHOP', 10, PAL.outlineSoft, 0);
    y += 26;
    for (const f of furnitureFor(s.size)) {
      row(y, f);
      const locked = economy.level < f.minLevel;
      const text = locked ? `level ${f.minLevel}` : `${f.price} fish`;
      button(336, y, 92, text, !locked && economy.fish >= f.price, () => {
        const r = room.buy(f.id, economy);
        if (!r.ok) return;
        audio.chirp();
        // If the slot is empty, a new purchase goes straight in.
        if (!room.furnitureAt(slotId)) {
          placeFurniture(slotId, f.id);
          this.open(slotId, `Bought and placed: ${f.name}.`);
        } else {
          this.open(slotId, `Bought: ${f.name}. It is in the store.`);
        }
      });
      y += 44;
    }

    label(LOGICAL_WIDTH / 2, 556, note, 10, PAL.terracotta);
    const close = add(scene.add.rectangle(LOGICAL_WIDTH / 2, 584, 120, 30, PAL.terracotta).setStrokeStyle(2, PAL.outline).setDepth(D + 2).setInteractive({ useHandCursor: true }));
    close.on('pointerdown', () => this.close());
    label(LOGICAL_WIDTH / 2, 584, 'close', 12, PAL.cream);
  }

  close(): void {
    this.destroyObjects();
    this.slotId = null;
  }

  private destroyObjects(): void {
    for (const o of this.objects) o.destroy();
    this.objects = [];
  }
}

