import Phaser from 'phaser';
import { PAL } from '../art/palette';
import { coatCatId } from '../data/visitors';
import { menuItem } from '../data/menu';
import { TUNING } from '../tuning';
import type { Visitor, VisitorOutput, VisitorState } from '../systems/Visitor';
import { startBlinking } from '../systems/blink';
import { CatSprite } from './CatSprite';

const css = (n: number) => '#' + n.toString(16).padStart(6, '0');

/**
 * Draws one visiting cat: a CatSprite that follows a Visitor, plus its thought bubble (what it wants) and the
 * little lines it says. Holds no game state of its own; the Visitor does (see state/visitorState.ts), so this can be
 * thrown away and rebuilt when the scene restarts.
 */
export class VisitorCat {
  readonly sprite: CatSprite;
  private bubble: Phaser.GameObjects.Container | null = null;
  private bubbleItem: string | null = null;
  private playing = '';
  private lastState: VisitorState;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly visitor: Visitor,
    readonly coatId: string,
    /** Where the room this scene shows starts in the shared world (0 for the main room): the sprite is drawn at world x minus this. */
    private readonly offsetX = 0,
  ) {
    this.sprite = new CatSprite(scene, visitor.x - offsetX, visitor.y, coatCatId(coatId)).setScale(2);
    this.sprite.setData('visitor', visitor);
    this.lastState = visitor.state;
    startBlinking(scene, this.sprite);
  }

  /** Advance the visit by `dtMs` and move the sprite to match. Returns what happened, so the scene can react. */
  update(dtMs: number): VisitorOutput {
    const out = this.visitor.update(dtMs);
    this.sprite.setPosition(Math.round(out.x - this.offsetX), Math.round(out.y));
    this.sprite.setDepth(out.depth);
    this.sprite.setFacing(out.facing);
    if (out.anim !== this.playing) {
      this.playing = out.anim;
      this.sprite.playAnim(out.anim);
    }
    this.sprite.anims.timeScale = out.anim === 'walk' ? Math.min(2, Math.max(0.6, out.speed / TUNING.autonomy.walkSpeed)) : 1;
    this.showBubble(out.bubble);
    if (this.bubble) this.bubble.setPosition(this.sprite.x, this.sprite.y - 76);

    const lines = this.visitor.kind.lines;
    if (out.state !== this.lastState) {
      if (out.state === 'settling') this.say(lines.arrive);
      else if (out.state === 'content') this.say(lines.served);
      else if (out.state === 'leaving') this.say(lines.leave);
      this.lastState = out.state;
    }
    return out;
  }

  /** A short line floats up from the cat and fades. */
  say(text: string): void {
    const label = this.scene.add
      .text(this.sprite.x, this.sprite.y - 70, text, { fontFamily: 'monospace', fontSize: '11px', color: '#f6ead3', stroke: '#3b2a20', strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(900);
    this.scene.tweens.add({ targets: label, y: label.y - 16, alpha: 0, duration: 1600, onComplete: () => label.destroy() });
  }

  /** The thought bubble: what they would like, until they have it. */
  private showBubble(item: string | null): void {
    if (item === this.bubbleItem) return;
    this.bubbleItem = item;
    this.bubble?.destroy();
    this.bubble = null;
    if (!item) return;
    // A regular is called by name above what they would like.
    const caption = this.visitor.name ? `${this.visitor.name}\n${menuItem(item).name}` : menuItem(item).name;
    const text = this.scene.add
      .text(0, 0, caption, { fontFamily: 'monospace', fontSize: '10px', color: css(PAL.outline), align: 'center' })
      .setOrigin(0.5);
    const w = text.width + 14;
    const h = text.height + 8;
    const g = this.scene.add.graphics();
    g.fillStyle(PAL.cream, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 4);
    g.lineStyle(1, PAL.outline, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 4);
    // Little thought dots down towards the cat.
    g.fillStyle(PAL.cream, 1).fillCircle(0, h / 2 + 3, 2.5).fillCircle(-2, h / 2 + 8, 1.5);
    g.lineStyle(1, PAL.outline, 1).strokeCircle(0, h / 2 + 3, 2.5);
    this.bubble = this.scene.add.container(this.sprite.x, this.sprite.y - 76, [g, text]).setDepth(950);
  }

  destroy(): void {
    this.bubble?.destroy();
    this.bubble = null;
    this.sprite.destroy();
  }
}
