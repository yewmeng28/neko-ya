import Phaser from 'phaser';
import { PAL } from './palette';

/**
 * Pixel sprites for the staff's hats and neckwear, drawn on the pixel grid in the master palette. Each is shown over a cat and
 * follows his head (see ui/CosmeticOverlay.ts). Hats are drawn to sit between a cat's ears, so they are no wider than that.
 * Sizes are in pixels at 1x: the cat is drawn at 2x in the café and 6x in the play screen, and so are they.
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
  // A barista cap: a flat cream cap with a terracotta band.
  make(scene, 'c-barista-cap', 9, 5, (g) => {
    rect(g, PAL.outline, 1, 0, 7, 3);
    rect(g, PAL.cream, 2, 1, 5, 1);
    rect(g, PAL.outline, 0, 2, 9, 3);
    rect(g, PAL.terracotta, 1, 3, 7, 1);
    rect(g, PAL.cream, 1, 2, 7, 1);
  });

  // A chef hat: a puffy cloud of three round puffs over a straight band.
  make(scene, 'c-chef-hat', 9, 9, (g) => {
    const dist = (x: number, y: number, cx: number, cy: number) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    const inside = (x: number, y: number): boolean => {
      if (y >= 5) return x >= 1 && x <= 7 && y <= 8; // the band
      return dist(x, y, 2.2, 3.4) <= 2.3 || dist(x, y, 4.5, 2.4) <= 2.6 || dist(x, y, 6.8, 3.4) <= 2.3;
    };
    for (let y = 0; y < 9; y++) {
      for (let x = 0; x < 9; x++) {
        if (!inside(x, y)) continue;
        const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
        rect(g, edge ? PAL.outline : y >= 7 ? PAL.creamShade : PAL.cream, x, y, 1, 1);
      }
    }
    rect(g, PAL.creamShade, 3, 3, 1, 1); // a hint of folds in the cloth
    rect(g, PAL.creamShade, 5, 2, 1, 1);
  });

  // A party hat: a striped cone with a pom-pom.
  make(scene, 'c-party-hat', 7, 10, (g) => {
    for (let y = 2; y < 10; y++) {
      const half = Math.min(3, Math.floor((y - 1) / 2));
      rect(g, PAL.outline, 3 - half - 1, y, half * 2 + 3, 1);
      rect(g, y % 3 === 0 ? PAL.lampGlow : PAL.dustyPink, 3 - half, y, half * 2 + 1, 1);
    }
    rect(g, PAL.outline, 2, 0, 3, 2);
    rect(g, PAL.lampGlow, 3, 0, 1, 1);
  });

  // An apron bib: terracotta, with ties at the top and a cream pocket.
  make(scene, 'c-apron', 11, 9, (g) => {
    rect(g, PAL.outline, 1, 0, 9, 1); // neck ties
    rect(g, PAL.cream, 2, 0, 7, 1);
    rect(g, PAL.outline, 1, 1, 9, 8);
    rect(g, PAL.terracotta, 2, 1, 7, 7);
    rect(g, PAL.outline, 3, 4, 5, 4);
    rect(g, PAL.cream, 4, 5, 3, 2);
  });

  // A bandana: a sage triangle with cream dots.
  make(scene, 'c-bandana', 11, 7, (g) => {
    for (let y = 0; y < 6; y++) {
      const half = 5 - y;
      rect(g, PAL.outline, 5 - half - 1 < 0 ? 0 : 5 - half - 1, y, Math.min(11, half * 2 + 3), 1);
      rect(g, PAL.sage, 5 - half, y, half * 2 + 1, 1);
    }
    rect(g, PAL.outline, 4, 6, 3, 1);
    rect(g, PAL.cream, 3, 1, 1, 1);
    rect(g, PAL.cream, 7, 1, 1, 1);
    rect(g, PAL.cream, 5, 3, 1, 1);
  });

  // A bow tie: two wings and a knot.
  make(scene, 'c-bow-tie', 9, 5, (g) => {
    rect(g, PAL.outline, 0, 0, 4, 5);
    rect(g, PAL.outline, 5, 0, 4, 5);
    rect(g, PAL.dustyPink, 1, 1, 3, 3);
    rect(g, PAL.dustyPink, 5, 1, 3, 3);
    rect(g, PAL.outline, 3, 1, 3, 3);
    rect(g, PAL.terracotta, 4, 2, 1, 1);
  });
}
