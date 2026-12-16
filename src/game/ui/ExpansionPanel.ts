import Phaser from 'phaser';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../constants';
import { PAL } from '../art/palette';
import { audio } from '../audio/audio';
import { SLOTS } from '../data/cafeLayout';
import { CATS } from '../data/cats';
import { UPGRADES, type Upgrade } from '../data/upgrades';
import { economy } from '../state/economyState';
import { room } from '../state/roomState';
import { visitorLimit } from '../systems/Economy';
import { residentCap } from '../systems/Regulars';

const css = (n: number) => '#' + n.toString(16).padStart(6, '0');
const D = 2600;

/**
 * Expanding the café with fish: each expansion adds furniture spots and makes room for more guests and more resident cats at once.
 * What it costs and what it does come from data/upgrades.ts and the rules from systems/Economy.ts; this only draws, and tells the
 * room to redraw when one is bought. Drawn from scratch each time something changes.
 */
export class ExpansionPanel {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private open_ = false;

  constructor(
    private readonly scene: Phaser.Scene,
    /** Called after an expansion is bought, with its id (the café shows a message). */
    private readonly onBought: (id: string) => void = () => undefined,
  ) {}

  get isOpen(): boolean {
    return this.open_;
  }

  close(): void {
    for (const o of this.objects) o.destroy();
    this.objects = [];
    this.open_ = false;
  }

  open(note = ''): void {
    for (const o of this.objects) o.destroy();
    this.objects = [];
    this.open_ = true;
    const scene = this.scene;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.objects.push(o);
      return o;
    };
    const label = (x: number, y: number, text: string, size = 11, colour: number = PAL.outline, originX = 0.5, wrap = 0) =>
      add(scene.add.text(x, y, text, { fontFamily: 'monospace', fontSize: `${size}px`, color: css(colour), wordWrap: wrap ? { width: wrap } : undefined }).setOrigin(originX, 0.5).setDepth(D + 2));
    const button = (right: number, y: number, w: number, text: string, enabled: boolean, onTap: () => void) => {
      const box = add(scene.add.rectangle(right, y, w, 28, enabled ? PAL.sage : PAL.creamShade).setOrigin(1, 0.5).setStrokeStyle(2, enabled ? PAL.outline : PAL.steel).setDepth(D + 2));
      label(right - w / 2, y, text, 10, enabled ? PAL.outline : PAL.steelDark);
      if (enabled) box.setInteractive({ useHandCursor: true }).on('pointerdown', onTap);
    };

    add(scene.add.rectangle(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 0x000000, 0.6).setOrigin(0).setDepth(D).setInteractive());
    add(scene.add.rectangle(12, 36, 336, 570, PAL.cream).setOrigin(0).setStrokeStyle(2, PAL.outline).setDepth(D + 1));
    label(24, 58, 'Expand the café', 14, PAL.outline, 0);
    label(336, 58, `fish ${economy.fish} · lv ${economy.level}`, 11, PAL.terracotta, 1);

    // How much room there is now.
    const guests = visitorLimit(economy.level, undefined, economy.extraVisitors);
    const cats = residentCap(economy.level) + economy.extraResidents;
    label(24, 96, `Guests at once: up to ${guests}`, 12, PAL.outline, 0);
    label(24, 116, `Resident cats: ${CATS.length} of ${cats}`, 12, PAL.outline, 0);
    label(24, 142, 'Expanding builds a second room beside the café (go through the arrow at the edge of the screen) and makes room for more guests and residents.', 9, PAL.outlineSoft, 0, 300);

    let y = 204;
    for (const u of UPGRADES.filter((x) => x.effect.type === 'expansion')) {
      const owned = economy.has(u.id);
      add(scene.add.rectangle(20, y - 34, 320, 112, owned ? PAL.creamShade : PAL.cream).setOrigin(0).setStrokeStyle(2, owned ? PAL.sage : PAL.steel).setDepth(D + 1));
      label(30, y - 18, u.name, 13, PAL.outline, 0);
      label(30, y + 2, u.blurb, 9, PAL.outlineSoft, 0, 300);
      const spots = SLOTS.filter((s) => s.expansion === u.id);
      const count = (size: string) => spots.filter((s) => s.size === size).length;
      const parts = [['table', 'large'], ['floor', 'small'], ['window', 'wall']].flatMap(([name, size]) => (count(size) ? [`${count(size)} ${name}`] : []));
      label(30, y + 30, `New spots in the annex: ${parts.join(', ')}`, 9, PAL.outlineSoft, 0, 300);
      const r = economy.canBuyUpgrade(u.id);
      button(332, y + 52, 120, this.status(u, r), r.ok, () => {
        economy.buyUpgrade(u.id);
        room.touch(); // the new spots exist now: redraw the room
        audio.chirp();
        this.onBought(u.id);
        this.open(`${u.name} is open!`);
      });
      y += 128;
    }

    label(LOGICAL_WIDTH / 2, 556, note, 11, PAL.terracotta);
    const close = add(scene.add.rectangle(LOGICAL_WIDTH / 2, 584, 120, 30, PAL.terracotta).setStrokeStyle(2, PAL.outline).setDepth(D + 2).setInteractive({ useHandCursor: true }));
    close.on('pointerdown', () => this.close());
    label(LOGICAL_WIDTH / 2, 584, 'close', 12, PAL.cream);
  }

  private status(u: Upgrade, r: ReturnType<typeof economy.canBuyUpgrade>): string {
    if (r.ok) return `${u.cost} fish`;
    if (r.reason === 'owned') return 'open';
    if (r.reason === 'level') return `level ${u.minLevel}`;
    if (r.reason === 'requires') return 'needs the annex';
    return `${u.cost} fish`;
  }
}
