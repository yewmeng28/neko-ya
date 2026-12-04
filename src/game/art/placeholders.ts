import Phaser from 'phaser';
import { PAL } from './palette';
import { TEX } from './keys';

/**
 * Code-drawn placeholder art. Deliberately pixel-grid aligned and palette-limited
 * so it can be replaced by real sprites without touching game logic.
 * Each draw function paints into a w×h Graphics at integer coordinates.
 */
type Draw = (g: Phaser.GameObjects.Graphics) => void;

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: Draw): void {
  if (scene.textures.exists(key)) return;
  const g = scene.add.graphics({ x: 0, y: 0 });
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

const rect = (g: Phaser.GameObjects.Graphics, c: number, x: number, y: number, w: number, h: number) => {
  g.fillStyle(c, 1);
  g.fillRect(x, y, w, h);
};

/** Outlined box: 1px outline, fill inside. */
const box = (g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, fill: number) => {
  rect(g, PAL.outline, x, y, w, h);
  rect(g, fill, x + 1, y + 1, w - 2, h - 2);
};

export function generatePlaceholderTextures(scene: Phaser.Scene): void {
  // --- Tiles (16×16) ---
  // Long horizontal planks (64×32 = two 16px rows, end joints staggered by 32px).
  make(scene, TEX.floor, 64, 32, (g) => {
    rect(g, PAL.honey, 0, 0, 64, 32);
    rect(g, PAL.honeyLight, 0, 0, 64, 1);
    rect(g, PAL.honeyLight, 0, 16, 64, 1);
    rect(g, PAL.walnut, 0, 15, 64, 1); // seam under row 1
    rect(g, PAL.walnut, 0, 31, 64, 1); // seam under row 2
    rect(g, PAL.walnut, 0, 0, 1, 15); // end joint row 1
    rect(g, PAL.walnut, 32, 16, 1, 15); // end joint row 2
    rect(g, PAL.honeyLight, 10, 6, 6, 1); // grain
    rect(g, PAL.honeyLight, 44, 9, 4, 1);
    rect(g, PAL.honeyLight, 20, 23, 6, 1);
    rect(g, PAL.honeyLight, 54, 26, 4, 1);
  });

  make(scene, TEX.wall, 16, 16, (g) => {
    rect(g, PAL.cream, 0, 0, 16, 16);
    rect(g, PAL.creamShade, 7, 4, 2, 1);
    rect(g, PAL.creamShade, 2, 10, 2, 1);
  });

  make(scene, TEX.wainscot, 16, 16, (g) => {
    rect(g, PAL.dustyPink, 0, 0, 16, 16);
    rect(g, PAL.terracotta, 0, 0, 16, 1);
    rect(g, PAL.terracotta, 7, 1, 2, 15);
  });

  make(scene, TEX.baseboard, 16, 8, (g) => {
    rect(g, PAL.walnut, 0, 0, 16, 8);
    rect(g, PAL.walnutDark, 0, 6, 16, 2);
    rect(g, PAL.honeyLight, 0, 0, 16, 1);
  });

  // --- Props ---
  make(scene, TEX.window, 64, 80, (g) => {
    box(g, 0, 0, 64, 80, PAL.walnut);
    rect(g, PAL.glass, 4, 4, 56, 66);
    rect(g, PAL.glassLight, 6, 6, 10, 28); // glare
    rect(g, PAL.walnut, 31, 4, 2, 66); // mullions
    rect(g, PAL.walnut, 4, 36, 56, 2);
    box(g, -2 + 2, 70, 60, 8, PAL.honeyLight); // sill
    rect(g, PAL.honeyLight, 2, 71, 60, 1);
  });

  make(scene, TEX.plant, 32, 48, (g) => {
    // leaves
    rect(g, PAL.sageDark, 14, 4, 4, 22);
    rect(g, PAL.sage, 6, 8, 8, 6);
    rect(g, PAL.sage, 18, 6, 8, 6);
    rect(g, PAL.sage, 4, 16, 10, 6);
    rect(g, PAL.sage, 18, 15, 10, 6);
    rect(g, PAL.sageDark, 9, 12, 4, 2);
    rect(g, PAL.sageDark, 20, 10, 4, 2);
    // pot
    box(g, 7, 26, 18, 20, PAL.terracotta);
    rect(g, PAL.dustyPink, 8, 27, 16, 3);
  });

  make(scene, TEX.counter, 144, 56, (g) => {
    box(g, 0, 0, 144, 56, PAL.walnut);
    rect(g, PAL.honeyLight, 1, 1, 142, 6); // top surface
    rect(g, PAL.honey, 1, 7, 142, 1);
    for (let x = 8; x < 144; x += 36) rect(g, PAL.walnutDark, x, 14, 28, 36); // cabinet doors
    for (let x = 8; x < 144; x += 36) rect(g, PAL.walnut, x + 2, 16, 24, 32);
    for (let x = 8; x < 144; x += 36) rect(g, PAL.honeyLight, x + 24, 30, 2, 5); // handles
  });

  make(scene, TEX.coffeeMachine, 32, 36, (g) => {
    box(g, 0, 0, 32, 36, PAL.steel);
    rect(g, PAL.steelDark, 2, 2, 28, 6);
    rect(g, PAL.terracotta, 24, 3, 3, 3); // power light
    rect(g, PAL.outline, 8, 14, 16, 12); // brew bay
    rect(g, PAL.steelDark, 10, 26, 12, 2); // drip tray
    rect(g, PAL.cream, 13, 22, 6, 4); // cup
  });

  // Furniture is at cat height: the "tuna bar" is a low table and its stools are low cushioned stools.
  make(scene, TEX.table, 56, 28, (g) => {
    box(g, 0, 0, 56, 12, PAL.honeyLight); // top
    rect(g, PAL.honey, 1, 8, 54, 3);
    rect(g, PAL.terracotta, 24, 3, 8, 2); // a little fish
    rect(g, PAL.outline, 5, 12, 4, 16);
    rect(g, PAL.walnut, 6, 12, 2, 16);
    rect(g, PAL.outline, 47, 12, 4, 16);
    rect(g, PAL.walnut, 48, 12, 2, 16);
  });

  make(scene, TEX.chair, 22, 16, (g) => {
    box(g, 0, 0, 22, 8, PAL.dustyPink); // cushioned seat
    rect(g, PAL.cream, 3, 2, 16, 2);
    rect(g, PAL.outline, 3, 8, 3, 8);
    rect(g, PAL.outline, 16, 8, 3, 8);
  });

  // A raised dining shelf: a long board on posts, with two cushions on top.
  make(scene, TEX.shelf, 80, 40, (g) => {
    box(g, 0, 10, 80, 8, PAL.walnut);
    rect(g, PAL.honey, 1, 11, 78, 2);
    box(g, 8, 4, 24, 8, PAL.dustyPink);
    box(g, 48, 4, 24, 8, PAL.dustyPink);
    rect(g, PAL.outline, 8, 18, 4, 22);
    rect(g, PAL.outline, 68, 18, 4, 22);
    rect(g, PAL.walnutDark, 9, 18, 2, 22);
    rect(g, PAL.walnutDark, 69, 18, 2, 22);
  });

  // An igloo bed: a dome with an arched opening (the back), and a rim (the front) that covers the sitting cat's feet.
  make(scene, TEX.iglooBack, 64, 40, (g) => {
    for (let y = 0; y < 40; y++) {
      const t = (39 - y) / 39;
      const half = Math.round(Math.sqrt(Math.max(0, 1 - t * t)) * 31);
      if (half <= 0) continue;
      rect(g, PAL.outline, 32 - half, y, half * 2, 1);
      if (half > 2) rect(g, y % 8 < 1 ? PAL.creamShade : PAL.cream, 33 - half, y, half * 2 - 2, 1);
    }
    for (let y = 14; y < 40; y++) {
      const half = Math.round(Math.sqrt(Math.max(0, 1 - ((39 - y) / 25) ** 2)) * 17);
      if (half > 0) rect(g, PAL.walnutDark, 32 - half, y, half * 2, 1);
    }
  });
  make(scene, TEX.iglooFront, 64, 8, (g) => {
    box(g, 2, 0, 60, 8, PAL.creamShade);
    rect(g, PAL.cream, 3, 1, 58, 2);
  });

  // A window perch: a sunny shelf with a cream pad.
  make(scene, TEX.perch, 48, 14, (g) => {
    box(g, 0, 0, 48, 8, PAL.honeyLight);
    rect(g, PAL.cream, 3, 1, 42, 2);
    rect(g, PAL.outline, 6, 8, 4, 6);
    rect(g, PAL.outline, 38, 8, 4, 6);
  });

  // A scratching post: a rope-wrapped pole on a base, with a plush top.
  make(scene, TEX.post, 24, 40, (g) => {
    box(g, 0, 34, 24, 6, PAL.walnutDark);
    rect(g, PAL.outline, 9, 8, 6, 26);
    rect(g, PAL.honey, 10, 8, 4, 26);
    for (let y = 10; y < 34; y += 4) rect(g, PAL.walnut, 10, y, 4, 1);
    box(g, 3, 0, 18, 8, PAL.dustyPink);
  });

  // An aquarium on a stand: fish TV.
  make(scene, TEX.aquarium, 40, 34, (g) => {
    box(g, 2, 0, 36, 24, PAL.glassLight);
    rect(g, PAL.glass, 3, 10, 34, 13);
    rect(g, PAL.terracotta, 10, 12, 6, 3);
    rect(g, PAL.terracotta, 16, 13, 2, 1);
    rect(g, PAL.honey, 24, 17, 5, 2);
    rect(g, PAL.sage, 33, 14, 2, 9);
    rect(g, PAL.outline, 4, 24, 32, 3);
    rect(g, PAL.walnut, 6, 27, 28, 7);
  });

  make(scene, TEX.cushion, 32, 14, (g) => {
    box(g, 0, 2, 32, 12, PAL.dustyPink);
    rect(g, PAL.cream, 3, 4, 26, 2);
    rect(g, PAL.terracotta, 15, 0, 2, 2); // tuft
  });

  make(scene, TEX.rug, 112, 40, (g) => {
    box(g, 0, 0, 112, 40, PAL.terracotta);
    rect(g, PAL.cream, 5, 5, 102, 30);
    rect(g, PAL.dustyPink, 9, 9, 94, 22);
    for (let x = 14; x < 100; x += 12) rect(g, PAL.terracotta, x, 18, 4, 4);
  });

  // Bowls (22x12): a terracotta bowl whose contents show how full it is.
  const bowl = (key: string, fill: number | null, fillDark: number, level: 'half' | 'full' | 'empty') =>
    make(scene, key, 22, 12, (g) => {
      box(g, 1, 6, 20, 6, PAL.terracotta); // body
      rect(g, PAL.dustyPink, 3, 7, 16, 1); // highlight
      box(g, 0, 2, 22, 4, PAL.cream); // rim
      rect(g, PAL.outlineSoft, 1, 3, 20, 2); // the dark inside
      if (fill !== null && level !== 'empty') {
        rect(g, fill, 1, 4, 20, 1); // surface
        if (level === 'full') {
          rect(g, fill, 1, 3, 20, 1);
          rect(g, fill, 4, 2, 14, 1); // heaped above the rim
          rect(g, fillDark, 6, 3, 2, 1);
          rect(g, fillDark, 12, 3, 2, 1);
        } else rect(g, fillDark, 8, 4, 2, 1);
      }
    });
  bowl(TEX.bowlEmpty, null, 0, 'empty');
  bowl(TEX.bowlFoodHalf, PAL.walnut, PAL.walnutDark, 'half');
  bowl(TEX.bowlFoodFull, PAL.walnut, PAL.walnutDark, 'full');
  bowl(TEX.bowlWaterHalf, PAL.glass, PAL.glassLight, 'half');
  bowl(TEX.bowlWaterFull, PAL.glass, PAL.glassLight, 'full');

  make(scene, TEX.lamp, 16, 24, (g) => {
    rect(g, PAL.outline, 7, 0, 2, 8);
    box(g, 2, 8, 12, 12, PAL.lampGlow);
    rect(g, PAL.cream, 4, 10, 4, 4);
  });
}
