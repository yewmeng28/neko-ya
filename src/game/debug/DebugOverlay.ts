import Phaser from 'phaser';
import { PAL } from '../art/palette';
import { FRAME_SIZE } from '../art/frames';
import { audio } from '../audio/audio';
import { persistence } from '../save';
import type { CatSprite } from '../entities/CatSprite';
import type { PettingController } from '../systems/PettingController';
import { frameRectToWorld } from '../systems/hit';
import { OBSTACLES, WALK_BOUNDS } from '../data/cafeLayout';

const css = (n: number) => '#' + n.toString(16).padStart(6, '0');

const ZONE_COLOURS: Record<string, number> = {
  head: PAL.terracotta,
  chin: PAL.dustyPink,
  back: PAL.sage,
  paws: PAL.glass,
  belly: PAL.lampGlow,
};

/** True when the page was opened with `?debug`. Works in production builds so it can be used on a phone. */
export const debugEnabled = (): boolean => new URLSearchParams(location.search).has('debug');

/** True for `?debug` or `?e2e`: exposes the read-only `window.__neko` hook used by the screenshot script. */
export const hooksEnabled = (): boolean => debugEnabled() || new URLSearchParams(location.search).has('e2e');

/** What the screenshot script can read from the running game. Read-only; it cannot change anything. */
export interface NekoHooks {
  /** Which scene is showing: 'Cafe' or 'Play'. */
  scene(): string;
  /** Where Mochi's feet are, his scale and which way he faces (to aim touches at him). */
  cat(): { x: number; y: number; scale: number; facing: 1 | -1 };
  /** The petting phase: idle, relaxed, rolling, belly or unrolling. */
  phase(): string;
}

/**
 * On-screen diagnostics: FPS, the selected cat's state, the finger, the touch area of every cat,
 * and, for the selected cat, its petting zones plus the live petting state. Tuning interaction
 * feel on a real phone needs to see this.
 */
export class DebugOverlay {
  private readonly text: Phaser.GameObjects.Text;
  private readonly boxes: Phaser.GameObjects.Graphics;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly cats: CatSprite[],
    /** Anything that knows which cat is selected (the café's CatSelection, or a fixed one). */
    private readonly selection: { readonly selected: CatSprite | null },
    /** Null in the café, where cats are not petted. */
    private readonly petting: PettingController | null,
    private readonly extraLine: () => string = () => '',
  ) {
    this.boxes = scene.add.graphics().setDepth(2000);
    this.text = scene.add
      .text(4, 4, '', { fontFamily: 'monospace', fontSize: '9px', color: css(PAL.cream), backgroundColor: 'rgba(59,42,32,0.75)' })
      .setDepth(2001)
      .setScrollFactor(0);
  }

  update(): void {
    const p = this.scene.input.activePointer;
    const sel = this.selection.selected;
    const pet = this.petting?.state ?? { touching: false, zone: null, intensity: 0, gesture: 'none', speed: 0 };

    this.boxes.clear();
    // Where cats may walk (white) and the furniture they walk around (red).
    this.boxes.lineStyle(1, PAL.cream, 0.35);
    this.boxes.strokeRect(WALK_BOUNDS.x, WALK_BOUNDS.y, WALK_BOUNDS.w, WALK_BOUNDS.h);
    this.boxes.lineStyle(1, PAL.terracotta, 0.5);
    for (const o of OBSTACLES) this.boxes.strokeRect(o.x, o.y, o.w, o.h);
    for (const cat of this.cats) {
      const r = cat.worldHitRect();
      this.boxes.lineStyle(1, cat === sel ? PAL.lampGlow : PAL.sage, 0.6);
      this.boxes.strokeRect(r.x, r.y, r.w, r.h);
    }
    if (sel && this.petting) {
      for (const z of this.petting.activeZones()) {
        const r = frameRectToWorld(z.rect, sel.x, sel.y, sel.scaleX, sel.getFacing(), FRAME_SIZE);
        this.boxes.lineStyle(1, ZONE_COLOURS[z.name], z.name === pet.zone ? 1 : 0.45);
        this.boxes.strokeRect(r.x, r.y, r.w, r.h);
      }
    }

    const bar = '█'.repeat(Math.round(pet.intensity * 10)).padEnd(10, '░');
    this.text.setText(
      [
        `fps ${Math.round(this.scene.game.loop.actualFps)}`,
        `ptr ${Math.round(p.worldX)},${Math.round(p.worldY)} ${p.isDown ? 'DOWN' : 'up'}`,
        sel ? `sel ${sel.catId} · ${sel.getAnimName()} · ${sel.getFacing() > 0 ? '→' : '←'}` : 'sel none',
        ...(this.petting
          ? [
              `phase ${this.petting.phase} · comfort ${this.petting.comfort.toFixed(2)}`,
              this.petting.debugInfo(),
              `zone ${pet.zone ?? '-'} · ${pet.gesture}`,
              `int ${bar} ${pet.intensity.toFixed(2)}`,
              `spd ${Math.round(pet.speed)} px/s`,
            ]
          : []),
        this.extraLine(),
        audio.debugInfo(),
        persistence.debugInfo(),
      ].join('\n'),
    );
  }
}
