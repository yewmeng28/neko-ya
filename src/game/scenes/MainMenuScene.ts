import Phaser from 'phaser';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH, view } from '../constants';
import { PAL } from '../art/palette';
import { openAccount } from '../../ui/account';
import { GuidePanel } from '../ui/GuidePanel';
import { applyDevFlags } from '../debug/devFlags';

const css = (n: number) => '#' + n.toString(16).padStart(6, '0');

/**
 * Title screen. Also the natural home of the iOS audio-unlock tap (Phase 1):
 * the first tap here is a real user gesture.
 */
export class MainMenuScene extends Phaser.Scene {
  constructor() {
    super('MainMenu');
  }

  private guide!: GuidePanel;

  create(): void {
    this.guide = new GuidePanel(this);
    const cx = LOGICAL_WIDTH / 2;
    this.cameras.main.setBackgroundColor(css(PAL.outline));
    this.cameras.main.setScroll(0, -view.top);

    this.add
      .text(cx, 220, 'Neko-ya', { fontFamily: 'monospace', fontSize: '40px', color: css(PAL.cream) })
      .setOrigin(0.5);
    this.add
      .text(cx, 262, 'ねこや', { fontFamily: 'monospace', fontSize: '18px', color: css(PAL.dustyPink) })
      .setOrigin(0.5);
    this.add
      .text(cx, 300, 'A little café, a lot of whiskers.', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: css(PAL.creamShade),
      })
      .setOrigin(0.5);

    const prompt = this.add
      .text(cx, LOGICAL_HEIGHT - 150, 'tap to open the café', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: css(PAL.lampGlow),
      })
      .setOrigin(0.5);
    this.tweens.add({ targets: prompt, alpha: 0.3, duration: 900, yoyo: true, repeat: -1 });

    // How to play: a paged guide (a Phaser panel). Tapping it must not also start the game.
    const how = this.add
      .text(cx, LOGICAL_HEIGHT - 108, '? how to play', { fontFamily: 'monospace', fontSize: '12px', color: css(PAL.creamShade) })
      .setOrigin(0.5)
      .setPadding(14, 10)
      .setInteractive();
    how.on('pointerup', () => this.guide.open(0));

    // A small button for the account and cloud-save screen (a DOM overlay). Tapping it must not also start the game.
    const account = this.add
      .text(cx, LOGICAL_HEIGHT - 70, '☁ account & saves', { fontFamily: 'monospace', fontSize: '12px', color: css(PAL.creamShade) })
      .setOrigin(0.5)
      .setPadding(14, 10)
      .setInteractive();
    account.on('pointerup', () => openAccount());

    // Tap anywhere else to open the café (and unlock sound).
    this.input.on('pointerup', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length === 0 && !this.guide.isOpen) this.scene.start('Cafe');
    });

    applyDevFlags(); // dev only: ?hearts, ?fish, ?level, ?regular (see debug/devFlags.ts)

    // Dev shortcut: /?scene=Cafe, Play, Kitchen or Poses skips the title screen. Stripped from production builds.
    const target = import.meta.env.DEV ? new URLSearchParams(location.search).get('scene') : null;
    if (target === 'Cafe' || target === 'Poses' || target === 'Kitchen') this.scene.start(target);
    else if (target === 'Annex') this.scene.start('Cafe', { room: 'annex' }); // dev: straight into the second room (build it first with ?fish=200&level=2)
    else if (target === 'Play') this.scene.start('Play', { catId: new URLSearchParams(location.search).get('cat') ?? 'mochi' });
  }
}
