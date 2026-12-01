import Phaser from 'phaser';
import { LOGICAL_WIDTH } from '../constants';
import { PAL } from '../art/palette';
import { CAT_ANIMS } from '../art/cats/template';
import { CATS } from '../data/cats';
import { CatSprite } from '../entities/CatSprite';

const css = (n: number) => '#' + n.toString(16).padStart(6, '0');

/**
 * Dev-only animation gallery (open with /?scene=Poses). Plays every animation of one cat at 3×
 * so the pixel art can be judged on a phone. Tap a cat to flip which way it faces.
 */
export class PosesScene extends Phaser.Scene {
  constructor() {
    super('Poses');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(css(PAL.cream));

    const cols = 2;
    const cellW = LOGICAL_WIDTH / cols;
    const cellH = 144;
    // /?scene=Poses&cat=yuki shows another cat; unknown names fall back to the first.
    const wanted = new URLSearchParams(location.search).get('cat');
    const catId = CATS.find((c) => c.id === wanted)?.id ?? CATS[0].id;
    CAT_ANIMS.forEach((anim, i) => {
      const cx = cellW * (i % cols) + cellW / 2;
      const top = 8 + Math.floor(i / cols) * (cellH + 4);

      this.add.rectangle(cx, top + cellH / 2, cellW - 8, cellH, PAL.creamShade).setStrokeStyle(1, PAL.outlineSoft);
      const cat = new CatSprite(this, cx, top + 118, catId, anim.name).setScale(3);
      cat.setInteractive();
      cat.on('pointerdown', () => cat.setFacing(cat.flipX ? 1 : -1));

      this.add
        .text(cx, top + cellH - 8,`${anim.name} · ${anim.frames.length}f @ ${anim.fps}fps${anim.loop ? '' : ' · once'}`, {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: css(PAL.outline),
        })
        .setOrigin(0.5);

      // One-shot animations replay after a short pause so they can be watched.
      if (!anim.loop) {
        cat.on(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
          this.time.delayedCall(900, () => cat.play({ key: `${catId}:${anim.name}` }, false));
        });
      }
    });
  }
}
