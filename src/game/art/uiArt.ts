import Phaser from 'phaser';
import { PAL } from './palette';

/** Texture keys for crisp 16x16 pixel-art UI icons. */
export const UI_ICON = {
  fish: 'ui-fish',
  gear: 'ui-gear',
  book: 'ui-book',
  paw: 'ui-paw',
  chair: 'ui-chair',
  heart: 'ui-heart',
} as const;

type Draw = (g: Phaser.GameObjects.Graphics) => void;

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: Draw): void {
  if (scene.textures.exists(key)) return;
  const g = scene.add.graphics({ x: 0, y: 0 });
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

const px = (g: Phaser.GameObjects.Graphics, c: number, x: number, y: number, w = 1, h = 1) => {
  g.fillStyle(c, 1);
  g.fillRect(x, y, w, h);
};

/** Generate crisp 16x16 pixel-art UI icons for HUD badges and buttons. */
export function generateUiTextures(scene: Phaser.Scene): void {
  // Golden fish coin icon (16x16)
  make(scene, UI_ICON.fish, 16, 16, (g) => {
    px(g, PAL.outline, 4, 3, 8, 10);
    px(g, PAL.outline, 2, 5, 12, 6);
    px(g, PAL.outline, 12, 4, 3, 8);
    px(g, PAL.gold, 4, 4, 8, 8);
    px(g, PAL.gold, 3, 5, 10, 6);
    px(g, PAL.lampGlow, 5, 5, 5, 2);
    px(g, PAL.honeyDark, 5, 10, 6, 2);
    px(g, PAL.terracottaLight, 12, 5, 2, 6); // tail fin
    px(g, PAL.outline, 5, 6, 2, 2); // eye
    px(g, PAL.creamWarm, 5, 6, 1, 1);
  });

  // Settings gear icon (16x16)
  make(scene, UI_ICON.gear, 16, 16, (g) => {
    px(g, PAL.creamWarm, 6, 2, 4, 12);
    px(g, PAL.creamWarm, 2, 6, 12, 4);
    px(g, PAL.creamWarm, 4, 4, 8, 8);
    px(g, PAL.creamShade, 5, 10, 6, 2);
    px(g, PAL.sageDark, 6, 6, 4, 4);
    px(g, PAL.outline, 7, 7, 2, 2);
  });

  // Open guide book icon (16x16)
  make(scene, UI_ICON.book, 16, 16, (g) => {
    px(g, PAL.outline, 2, 3, 12, 10);
    px(g, PAL.creamWarm, 3, 4, 4, 8);
    px(g, PAL.cream, 9, 4, 4, 8);
    px(g, PAL.walnut, 7, 4, 2, 8); // spine
    px(g, PAL.outlineSoft, 4, 6, 2, 1);
    px(g, PAL.outlineSoft, 4, 8, 2, 1);
    px(g, PAL.outlineSoft, 10, 6, 2, 1);
    px(g, PAL.outlineSoft, 10, 8, 2, 1);
  });

  // Cat paw icon (16x16)
  make(scene, UI_ICON.paw, 16, 16, (g) => {
    px(g, PAL.creamWarm, 5, 8, 6, 5);
    px(g, PAL.creamWarm, 4, 9, 8, 3);
    px(g, PAL.creamWarm, 3, 5, 2, 3);
    px(g, PAL.creamWarm, 6, 3, 2, 3);
    px(g, PAL.creamWarm, 9, 3, 2, 3);
    px(g, PAL.creamWarm, 11, 5, 2, 3);
    px(g, PAL.dustyPinkLight, 6, 9, 4, 3);
  });

  // Little chair/decorate icon (16x16)
  make(scene, UI_ICON.chair, 16, 16, (g) => {
    px(g, PAL.creamWarm, 4, 3, 2, 10);
    px(g, PAL.creamWarm, 4, 3, 8, 2);
    px(g, PAL.creamWarm, 4, 8, 9, 2);
    px(g, PAL.creamWarm, 11, 8, 2, 5);
    px(g, PAL.dustyPinkLight, 6, 7, 6, 2);
  });

  // Pixel heart icon (16x16)
  make(scene, UI_ICON.heart, 16, 16, (g) => {
    px(g, PAL.outline, 3, 4, 4, 4);
    px(g, PAL.outline, 9, 4, 4, 4);
    px(g, PAL.outline, 2, 5, 12, 4);
    px(g, PAL.outline, 4, 9, 8, 2);
    px(g, PAL.outline, 6, 11, 4, 2);
    px(g, PAL.dustyPink, 4, 5, 3, 3);
    px(g, PAL.dustyPink, 9, 5, 3, 3);
    px(g, PAL.dustyPink, 3, 6, 10, 3);
    px(g, PAL.dustyPink, 5, 9, 6, 2);
    px(g, PAL.dustyPink, 7, 11, 2, 1);
    px(g, PAL.creamWarm, 4, 5, 2, 1);
  });
}

/**
 * Draw a rounded pixel-art card/button frame (chamfered corners, subtle inner top highlight, bottom shade, soft shadow).
 * Returns the Graphics object so callers can group or destroy it cleanly.
 */
export function drawPixelBox(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: number,
  depth: number,
  opts: { border?: number; highlight?: number; shade?: number; shadow?: boolean } = {},
): Phaser.GameObjects.Graphics {
  const border = opts.border ?? PAL.outline;
  const g = scene.add.graphics().setDepth(depth);
  if (opts.shadow !== false) {
    g.fillStyle(PAL.outline, 0.22);
    g.fillRect(x + 2, y + 3, w - 2, h);
  }
  // Chamfered outer border (2px corners clipped)
  g.fillStyle(border, 1);
  g.fillRect(x + 2, y, w - 4, h);
  g.fillRect(x, y + 2, w, h - 4);
  g.fillRect(x + 1, y + 1, w - 2, h - 2);
  // Inner fill
  g.fillStyle(fill, 1);
  g.fillRect(x + 2, y + 2, w - 4, h - 4);
  // Top bevel highlight & bottom inner shade
  if (opts.highlight !== undefined) {
    g.fillStyle(opts.highlight, 0.55);
    g.fillRect(x + 3, y + 2, w - 6, 2);
  }
  if (opts.shade !== undefined) {
    g.fillStyle(opts.shade, 0.45);
    g.fillRect(x + 3, y + h - 4, w - 6, 2);
  }
  return g;
}
