import Phaser from 'phaser';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../constants';
import { PAL } from '../art/palette';
import { drawPixelBox } from '../art/uiArt';
import { audio } from '../audio/audio';
import type { Bus } from '../audio/audioParams';

const css = (n: number) => '#' + n.toString(16).padStart(6, '0');
const D = 3000;

export interface SettingsCallbacks {
  /** Called when the player confirms resetting the café. */
  onReset: () => void;
}

/**
 * In-game settings card: separate volume controls for music, ambient and cat sounds, a mute toggle, and a two-step
 * reset confirmation. Same visual language as GuidePanel.
 */
export class SettingsPanel {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private open_ = false;
  private confirmingReset = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly callbacks: SettingsCallbacks,
  ) {}

  get isOpen(): boolean {
    return this.open_;
  }

  open(): void {
    this.confirmingReset = false;
    this.render();
  }

  close(): void {
    this.clear();
    this.open_ = false;
    this.confirmingReset = false;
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
    const text = (x: number, y: number, s: string, size: number, colour: number, originX = 0.5) =>
      add(scene.add.text(x, y, s, { fontFamily: 'monospace', fontSize: `${size}px`, color: css(colour) }).setOrigin(originX, 0.5).setDepth(D + 2));
    const button = (x: number, y: number, w: number, h: number, label: string, colour: number, onTap: () => void, textColour: number = PAL.outline) => {
      const box = add(scene.add.rectangle(x, y, w, h, colour).setStrokeStyle(2, PAL.outline).setDepth(D + 2));
      text(x, y, label, 12, textColour);
      box.setInteractive({ useHandCursor: true }).on('pointerup', onTap);
    };

    // Dimmed backdrop that swallows taps, and the rounded wooden-framed parchment card.
    add(scene.add.rectangle(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 0x000000, 0.65).setOrigin(0).setDepth(D).setInteractive());
    add(drawPixelBox(scene, 18, 86, 324, 468, PAL.cream, D + 1, { border: PAL.walnutDeep, highlight: PAL.creamWarm, shade: PAL.creamShade }));

    text(LOGICAL_WIDTH / 2, 114, 'SETTINGS', 16, PAL.terracotta);

    const rows: { bus: Bus; label: string }[] = [
      { bus: 'music', label: 'Café music' },
      { bus: 'ambient', label: 'Ambience' },
      { bus: 'cat', label: 'Cat sounds' },
    ];

    let y = 166;
    for (const row of rows) {
      const vol = audio.getVolume(row.bus);
      const pct = Math.round(vol * 100);
      text(38, y, row.label, 12, PAL.outline, 0);
      text(LOGICAL_WIDTH - 38, y, `${pct}%`, 12, PAL.outlineSoft, 1);

      const barY = y + 26;
      button(54, barY, 32, 26, '-', PAL.creamShade, () => {
        audio.setVolume(row.bus, Math.round((vol - 0.1) * 10) / 10);
        this.render();
      });
      const barW = 172;
      add(scene.add.rectangle(LOGICAL_WIDTH / 2, barY, barW, 12, PAL.creamShade).setStrokeStyle(2, PAL.outline).setDepth(D + 2));
      const fillW = Math.round((barW - 4) * vol);
      if (fillW > 0) {
        add(scene.add.rectangle(LOGICAL_WIDTH / 2 - (barW - 4) / 2, barY, fillW, 8, audio.isMuted() ? PAL.steel : PAL.sage).setOrigin(0, 0.5).setDepth(D + 3));
      }
      button(LOGICAL_WIDTH - 54, barY, 32, 26, '+', PAL.creamShade, () => {
        audio.setVolume(row.bus, Math.round((vol + 0.1) * 10) / 10);
        this.render();
      });
      y += 66;
    }

    const muted = audio.isMuted();
    button(LOGICAL_WIDTH / 2, 372, 220, 34, muted ? 'Sound: muted (tap to unmute)' : 'Sound: on (tap to mute)', muted ? PAL.creamShade : PAL.sage, () => {
      audio.setMuted(!muted);
      this.render();
    });

    if (!this.confirmingReset) {
      button(LOGICAL_WIDTH / 2, 434, 180, 32, 'Reset café...', PAL.creamShade, () => {
        this.confirmingReset = true;
        this.render();
      });
    } else {
      text(LOGICAL_WIDTH / 2, 422, 'Erase local save and start fresh?', 11, PAL.terracotta);
      button(LOGICAL_WIDTH / 2 - 58, 452, 104, 30, 'Yes, reset', PAL.terracotta, () => {
        this.close();
        this.callbacks.onReset();
      }, PAL.cream);
      button(LOGICAL_WIDTH / 2 + 58, 452, 104, 30, 'Cancel', PAL.creamShade, () => {
        this.confirmingReset = false;
        this.render();
      });
    }

    button(LOGICAL_WIDTH / 2, 514, 104, 34, 'close', PAL.terracotta, () => this.close(), PAL.cream);
  }
}
