import Phaser from 'phaser';
import { PAL } from './palette';

/**
 * Pixel sprites for the staff's hats and neckwear, drawn on the pixel grid in the revamped kissaten palette.
 * Each is shown over a cat and follows their head (see ui/CosmeticOverlay.ts).
 */
type G = Phaser.GameObjects.Graphics;

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: G) => void): void {
  if (scene.textures.exists(key)) return;
  const g = scene.add.graphics({ x: 0, y: 0 });
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

const rect = (g: G, c: number, x: number, y: number, w: number, h: number) => {
  g.fillStyle(c, 1);
  g.fillRect(x, y, w, h);
};

export function generateCosmeticTextures(scene: Phaser.Scene): void {
  // Barista cap: rounded cream crown with warm highlight, terracotta band, and little brass pin.
  make(scene, 'c-barista-cap', 9, 5, (g) => {
    rect(g, PAL.outline, 1, 0, 7, 3);
    rect(g, PAL.creamWarm, 2, 1, 4, 1);
    rect(g, PAL.cream, 6, 1, 1, 1);
    rect(g, PAL.outline, 0, 2, 9, 3);
    rect(g, PAL.cream, 1, 2, 7, 1);
    rect(g, PAL.terracotta, 1, 3, 7, 1);
    rect(g, PAL.gold, 2, 3, 1, 1); // tiny brass pin
  });

  // Chef hat: puffy cloud of three rounded pleats with bright creamWarm highlights.
  make(scene, 'c-chef-hat', 9, 9, (g) => {
    const dist = (x: number, y: number, cx: number, cy: number) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    const inside = (x: number, y: number): boolean => {
      if (y >= 5) return x >= 1 && x <= 7 && y <= 8;
      return dist(x, y, 2.2, 3.4) <= 2.3 || dist(x, y, 4.5, 2.4) <= 2.6 || dist(x, y, 6.8, 3.4) <= 2.3;
    };
    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        if (!inside(x, y)) continue;
        const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
        rect(g, edge ? PAL.outline : y <= 2 ? PAL.creamWarm : y >= 7 ? PAL.creamShade : PAL.cream, x, y, 1, 1);
      }
    }
    rect(g, PAL.creamShade, 3, 3, 1, 2);
    rect(g, PAL.creamShade, 5, 2, 1, 3);
  });

  // Party hat: festive striped cone with a golden pom-pom.
  make(scene, 'c-party-hat', 7, 10, (g) => {
    for (let y = 2; y < 10; y++) {
      const half = Math.min(3, Math.floor((y - 1) / 2));
      rect(g, PAL.outline, 3 - half - 1, y, half * 2 + 3, 1);
      rect(g, y % 3 === 0 ? PAL.gold : y % 3 === 1 ? PAL.dustyPinkLight : PAL.dustyPink, 3 - half, y, half * 2 + 1, 1);
    }
    rect(g, PAL.outline, 2, 0, 3, 2);
    rect(g, PAL.creamWarm, 3, 0, 1, 1);
  });

  // Apron bib: warm terracotta with sunlit left edge, ties, and a stitched cream pocket.
  make(scene, 'c-apron', 11, 9, (g) => {
    rect(g, PAL.outline, 1, 0, 9, 1);
    rect(g, PAL.creamWarm, 2, 0, 7, 1);
    rect(g, PAL.outline, 1, 1, 9, 8);
    rect(g, PAL.terracotta, 2, 1, 7, 7);
    rect(g, PAL.terracottaLight, 2, 1, 2, 6);
    rect(g, PAL.terracottaDark, 8, 2, 1, 6);
    rect(g, PAL.outline, 3, 4, 5, 4);
    rect(g, PAL.creamWarm, 4, 5, 3, 2);
  });

  // Bandana: sage triangle with light top edge and warm cream dots.
  make(scene, 'c-bandana', 11, 7, (g) => {
    for (let y = 0; y < 6; y++) {
      const half = 5 - y;
      rect(g, PAL.outline, 5 - half - 1 < 0 ? 0 : 5 - half - 1, y, Math.min(11, half * 2 + 3), 1);
      rect(g, y === 0 ? PAL.sageLight : y >= 4 ? PAL.sageDark : PAL.sage, 5 - half, y, half * 2 + 1, 1);
    }
    rect(g, PAL.outline, 4, 6, 3, 1);
    rect(g, PAL.creamWarm, 3, 1, 1, 1);
    rect(g, PAL.creamWarm, 7, 1, 1, 1);
    rect(g, PAL.creamWarm, 5, 3, 1, 1);
  });

  // Bow tie: shaded dusty-pink wings with a terracotta knot and highlight.
  make(scene, 'c-bow-tie', 9, 5, (g) => {
    rect(g, PAL.outline, 0, 0, 4, 5);
    rect(g, PAL.outline, 5, 0, 4, 5);
    rect(g, PAL.dustyPink, 1, 1, 3, 3);
    rect(g, PAL.dustyPink, 5, 1, 3, 3);
    rect(g, PAL.dustyPinkLight, 1, 1, 2, 1);
    rect(g, PAL.dustyPinkLight, 6, 1, 2, 1);
    rect(g, PAL.outline, 3, 1, 3, 3);
    rect(g, PAL.terracottaLight, 4, 2, 1, 1);
  });
}
