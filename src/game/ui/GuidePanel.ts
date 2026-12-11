import Phaser from 'phaser';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../constants';
import { PAL } from '../art/palette';
import { drawPixelBox } from '../art/uiArt';
import { GUIDE } from '../data/guide';

const css = (n: number) => '#' + n.toString(16).padStart(6, '0');
const D = 3000;

/**
 * The game guide: a card with a page of how-to-play text, previous and next buttons, and a row of dots. The text is in
 * data/guide.ts. It remembers which page was last open for the rest of the session, so reopening carries on.
 * Buttons act on release ('pointerup'), so closing it from the title screen never also starts the game.
 */
export class GuidePanel {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private page = 0;
  private open_ = false;

  constructor(private readonly scene: Phaser.Scene) {}

  get isOpen(): boolean {
    return this.open_;
  }

  open(page = this.page): void {
    this.page = Math.min(Math.max(page, 0), GUIDE.length - 1);
    this.render();
  }

  close(): void {
    this.clear();
    this.open_ = false;
  }

  private clear(): void {
    for (const o of this.objects) o.destroy();
    this.objects = [];
  }

  private render(): void {
    this.clear();
    this.open_ = true;
    const scene = this.scene;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.objects.push(o);
      return o;
    };
    const text = (x: number, y: number, s: string, size: number, colour: number, wrap = 0, originX = 0.5, originY = 0.5) =>
      add(scene.add.text(x, y, s, { fontFamily: 'monospace', fontSize: `${size}px`, color: css(colour), wordWrap: wrap ? { width: wrap } : undefined, lineSpacing: 3 }).setOrigin(originX, originY).setDepth(D + 2));
    const button = (x: number, y: number, w: number, label: string, enabled: boolean, onTap: () => void, colour: number = PAL.sage) => {
      const box = add(scene.add.rectangle(x, y, w, 32, enabled ? colour : PAL.creamShade).setStrokeStyle(2, enabled ? PAL.outline : PAL.steel).setDepth(D + 2));
      text(x, y, label, 12, enabled ? PAL.outline : PAL.steelDark);
      if (enabled) box.setInteractive({ useHandCursor: true }).on('pointerup', onTap);
    };

    // A dimmed backdrop that swallows taps, and the rounded wooden-framed parchment card.
    add(scene.add.rectangle(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 0x000000, 0.65).setOrigin(0).setDepth(D).setInteractive());
    add(drawPixelBox(scene, 12, 36, 336, 570, PAL.cream, D + 1, { border: PAL.walnutDeep, highlight: PAL.creamWarm, shade: PAL.creamShade }));

    const page = GUIDE[this.page];
    text(LOGICAL_WIDTH / 2, 62, `HOW TO PLAY · ${this.page + 1}/${GUIDE.length}`, 10, PAL.outlineSoft);
    text(LOGICAL_WIDTH / 2, 96, page.title, 17, PAL.terracotta, 300);
    let y = 134;
    for (const para of page.body) {
      const t = text(28, y, para, 13, PAL.outline, 304, 0, 0);
      y += t.height + 14;
    }

    // Page dots.
    GUIDE.forEach((_, i) => {
      add(scene.add.circle(LOGICAL_WIDTH / 2 - ((GUIDE.length - 1) * 12) / 2 + i * 12, 520, i === this.page ? 4 : 3, i === this.page ? PAL.terracotta : PAL.steel).setDepth(D + 2));
    });

    button(76, 560, 96, '← back', this.page > 0, () => this.open(this.page - 1));
    button(LOGICAL_WIDTH - 76, 560, 96, 'next →', this.page < GUIDE.length - 1, () => this.open(this.page + 1));
    button(LOGICAL_WIDTH / 2, 560, 84, 'close', true, () => this.close(), PAL.terracotta);
  }
}
