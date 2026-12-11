import Phaser from 'phaser';
import { PAL } from './palette';
import { TEX } from './keys';

/**
 * Handcrafted pixel-grid art for the café room and furniture.
 * Follows Art Bible v1.0: rounded pixel silhouettes (chamfered corners, soft curves),
 * hue-shifted warm kissaten palette, tinted midground outlines, and top-left lighting.
 * Real PNG sprite sheets can still replace any key in `TEX` without touching game logic.
 */
type Draw = (g: Phaser.GameObjects.Graphics) => void;

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: Draw): void {
  if (scene.textures.exists(key)) return;
  const g = scene.add.graphics({ x: 0, y: 0 });
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

const rect = (g: Phaser.GameObjects.Graphics, c: number, x: number, y: number, w: number, h: number, alpha = 1) => {
  g.fillStyle(c, alpha);
  g.fillRect(x, y, w, h);
};

/** Rounded pixel box: 1px chamfered corners so furniture feels soft and handcrafted rather than boxy. */
const rbox = (g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, fill: number, border: number = PAL.outlineSoft) => {
  rect(g, border, x + 1, y, w - 2, h);
  rect(g, border, x, y + 1, w, h - 2);
  rect(g, fill, x + 1, y + 1, w - 2, h - 2);
};

/** Soft oval pixel shadow built from horizontal strips (100% crisp pixel grid). */
const oval = (g: Phaser.GameObjects.Graphics, cx: number, cy: number, rx: number, ry: number, c: number, alpha = 1) => {
  g.fillStyle(c, alpha);
  for (let dy = -ry; dy <= ry; dy++) {
    const t = dy / (ry + 0.5);
    const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - t * t)));
    if (hw > 0) g.fillRect(cx - hw, cy + dy, hw * 2, 1);
  }
};

export function generatePlaceholderTextures(scene: Phaser.Scene): void {
  // --- Tiles (background layer: low contrast, no dark outlines) ---
  // Warm honey-wood floorboards (64×32 = two staggered 16px rows with plank grain & subtle nail dots).
  make(scene, TEX.floor, 64, 32, (g) => {
    rect(g, PAL.honey, 0, 0, 64, 16);
    rect(g, PAL.honeyDark, 0, 16, 64, 16); // subtle alternating plank tone
    rect(g, PAL.honey, 1, 17, 62, 14);
    rect(g, PAL.honeyLight, 0, 1, 64, 1); // top plank sheen
    rect(g, PAL.honeyLight, 0, 17, 64, 1);
    rect(g, PAL.honeyDark, 0, 15, 64, 1); // soft seam row 1
    rect(g, PAL.honeyDark, 0, 31, 64, 1); // soft seam row 2
    rect(g, PAL.walnut, 0, 15, 64, 1, 0.45);
    rect(g, PAL.walnut, 0, 31, 64, 1, 0.45);
    rect(g, PAL.walnut, 0, 0, 1, 15, 0.5); // end joint row 1
    rect(g, PAL.walnut, 32, 16, 1, 15, 0.5); // end joint row 2
    // Subtle wood grain & nail pixels
    rect(g, PAL.honeyLight, 8, 5, 10, 1);
    rect(g, PAL.honeyDark, 24, 9, 8, 1);
    rect(g, PAL.honeyLight, 44, 6, 7, 1);
    rect(g, PAL.honeyLight, 16, 22, 9, 1);
    rect(g, PAL.honeyDark, 48, 25, 8, 1);
    rect(g, PAL.walnut, 3, 4, 1, 1, 0.55);
    rect(g, PAL.walnut, 3, 11, 1, 1, 0.55);
    rect(g, PAL.walnut, 35, 20, 1, 1, 0.55);
    rect(g, PAL.walnut, 35, 27, 1, 1, 0.55);
  });

  // Cosy cream wallpaper with subtle vertical kissaten stripe.
  make(scene, TEX.wall, 16, 16, (g) => {
    rect(g, PAL.cream, 0, 0, 16, 16);
    rect(g, PAL.creamWarm, 0, 0, 4, 16);
    rect(g, PAL.creamShade, 8, 0, 2, 16, 0.55);
    rect(g, PAL.creamShade, 3, 6, 1, 1, 0.5);
    rect(g, PAL.creamShade, 12, 12, 1, 1, 0.5);
  });

  // Warm wooden wainscot panelling with recessed frame detail.
  make(scene, TEX.wainscot, 16, 16, (g) => {
    rect(g, PAL.honeyDark, 0, 0, 16, 16);
    rect(g, PAL.honeyLight, 0, 0, 16, 2); // chair rail highlight
    rect(g, PAL.walnut, 0, 2, 16, 1);
    rect(g, PAL.honey, 2, 4, 12, 10); // inset panel
    rect(g, PAL.walnut, 2, 4, 12, 1, 0.5);
    rect(g, PAL.walnut, 2, 4, 1, 10, 0.5);
    rect(g, PAL.honeyLight, 3, 13, 11, 1, 0.7);
  });

  make(scene, TEX.baseboard, 16, 8, (g) => {
    rect(g, PAL.walnut, 0, 0, 16, 8);
    rect(g, PAL.honeyLight, 0, 0, 16, 1);
    rect(g, PAL.walnutDark, 0, 6, 16, 2);
  });

  // --- Wall Decor & Windows ---
  // Sunlit kissaten window: outdoor sky, clouds, soft greenery, tied-back curtains, warm wooden sill.
  make(scene, TEX.window, 64, 80, (g) => {
    rbox(g, 0, 0, 64, 74, PAL.walnut, PAL.walnutDeep);
    rect(g, PAL.walnutDark, 2, 2, 60, 68);
    // Sky & sunlit horizon
    rect(g, PAL.sky, 4, 4, 56, 64);
    rect(g, PAL.skyLight, 4, 32, 56, 36);
    // Soft pixel clouds
    rect(g, PAL.creamWarm, 10, 12, 14, 4);
    rect(g, PAL.creamWarm, 13, 10, 8, 2);
    rect(g, PAL.creamWarm, 38, 18, 12, 4);
    rect(g, PAL.creamWarm, 40, 16, 7, 2);
    // Distant leafy greenery along the bottom pane
    oval(g, 14, 62, 10, 8, PAL.sage);
    oval(g, 28, 65, 12, 7, PAL.sageDark);
    oval(g, 48, 62, 11, 9, PAL.sage);
    oval(g, 16, 58, 6, 4, PAL.sageLight);
    oval(g, 46, 58, 6, 4, PAL.sageLight);
    // Window glare diagonal
    rect(g, PAL.creamWarm, 8, 8, 3, 18, 0.45);
    rect(g, PAL.creamWarm, 13, 8, 2, 12, 0.35);
    // Mullions
    rect(g, PAL.walnut, 31, 4, 2, 64);
    rect(g, PAL.walnut, 4, 36, 56, 2);
    rect(g, PAL.honeyLight, 4, 36, 56, 1, 0.45);
    // Tied-back cream curtains on left & right
    rect(g, PAL.cream, 4, 4, 9, 34);
    rect(g, PAL.creamShade, 11, 4, 2, 34);
    rect(g, PAL.cream, 4, 38, 6, 28);
    rect(g, PAL.terracotta, 4, 36, 9, 2); // tie-back
    rect(g, PAL.cream, 51, 4, 9, 34);
    rect(g, PAL.creamShade, 51, 4, 2, 34);
    rect(g, PAL.cream, 54, 38, 6, 28);
    rect(g, PAL.terracotta, 51, 36, 9, 2);
    // Chunky rounded wooden sill
    rbox(g, 0, 68, 64, 10, PAL.honey, PAL.walnutDeep);
    rect(g, PAL.honeyLight, 2, 69, 60, 2);
    rect(g, PAL.walnutDark, 2, 75, 60, 2);
  });

  // Tiny framed cat painting on the back wall.
  make(scene, TEX.wallPainting, 30, 26, (g) => {
    rbox(g, 0, 0, 30, 26, PAL.walnut, PAL.walnutDeep);
    rect(g, PAL.honeyLight, 2, 2, 26, 22);
    rect(g, PAL.creamWarm, 4, 4, 22, 18);
    // Tiny sleeping orange cat silhouette
    rect(g, PAL.sageLight, 5, 16, 20, 5);
    rect(g, PAL.terracottaLight, 9, 12, 12, 6);
    rect(g, PAL.terracottaLight, 10, 10, 3, 2);
    rect(g, PAL.terracottaLight, 17, 10, 3, 2);
    rect(g, PAL.creamWarm, 12, 15, 6, 2);
    rect(g, PAL.outline, 12, 13, 2, 1);
    rect(g, PAL.outline, 16, 13, 2, 1);
  });

  // Wooden-framed menu chalkboard on the back wall.
  make(scene, TEX.wallMenu, 42, 30, (g) => {
    rbox(g, 0, 0, 42, 30, PAL.walnut, PAL.walnutDeep);
    rect(g, PAL.chalkboard, 3, 3, 36, 24);
    // Chalk header & doodles (tiny fish + cup + menu lines)
    rect(g, PAL.creamWarm, 10, 6, 22, 2);
    rect(g, PAL.lampGlow, 7, 12, 6, 3);
    rect(g, PAL.lampGlow, 13, 13, 2, 1);
    rect(g, PAL.cream, 18, 13, 16, 1);
    rect(g, PAL.dustyPinkLight, 8, 19, 5, 4);
    rect(g, PAL.cream, 18, 20, 14, 1);
    rect(g, PAL.cream, 18, 23, 10, 1);
  });

  // --- Plants & Counter ---
  // Lush layered potted plant with rounded terracotta pot.
  make(scene, TEX.plant, 36, 52, (g) => {
    oval(g, 18, 49, 12, 3, PAL.outline, 0.2);
    // Rounded pot
    rbox(g, 9, 30, 18, 19, PAL.terracotta, PAL.outlineSoft);
    rect(g, PAL.terracottaDark, 21, 31, 5, 17);
    rect(g, PAL.terracottaLight, 10, 32, 3, 15);
    rbox(g, 7, 27, 22, 5, PAL.terracottaLight, PAL.outlineSoft);
    rect(g, PAL.walnutDeep, 10, 29, 16, 2); // soil
    // Stems
    rect(g, PAL.sageDark, 17, 10, 2, 19);
    rect(g, PAL.sageDark, 12, 15, 2, 14);
    rect(g, PAL.sageDark, 22, 14, 2, 15);
    // Rounded layered foliage
    oval(g, 18, 10, 7, 5, PAL.sageDark);
    oval(g, 17, 9, 6, 4, PAL.sage);
    oval(g, 15, 8, 3, 2, PAL.sageLight);
    oval(g, 9, 17, 7, 5, PAL.sageDark);
    oval(g, 9, 16, 6, 4, PAL.sage);
    oval(g, 7, 15, 3, 2, PAL.sageLight);
    oval(g, 27, 16, 7, 5, PAL.sageDark);
    oval(g, 26, 15, 6, 4, PAL.sage);
    oval(g, 25, 14, 3, 2, PAL.sageLight);
    oval(g, 18, 21, 8, 5, PAL.sage);
    oval(g, 16, 20, 4, 2, PAL.sageLight);
  });

  // Kissaten counter: warm rounded wooden top, panelled walnut front, glass pastry cloche & stacked mugs.
  make(scene, TEX.counter, 144, 56, (g) => {
    rbox(g, 0, 8, 144, 48, PAL.walnut, PAL.walnutDeep);
    // Countertop overhang with honey-wood sheen
    rbox(g, 0, 5, 144, 9, PAL.honey, PAL.walnutDeep);
    rect(g, PAL.honeyLight, 2, 6, 140, 3);
    rect(g, PAL.walnutDark, 2, 13, 140, 2); // overhang shadow
    // Cabinet panels with brass pulls
    for (let x = 8; x < 140; x += 34) {
      rbox(g, x, 19, 28, 31, PAL.walnutDark, PAL.walnutDeep);
      rect(g, PAL.walnut, x + 2, 21, 24, 27);
      rect(g, PAL.honeyDark, x + 3, 22, 22, 1, 0.5);
      rect(g, PAL.gold, x + 21, 33, 3, 4); // brass handle
    }
    // Pastry cloche with tiny golden taiyaki on the counter
    oval(g, 96, 6, 10, 6, PAL.glassLight, 0.7);
    rect(g, PAL.gold, 91, 4, 10, 3);
    rect(g, PAL.creamWarm, 85, 6, 22, 2);
    // Stacked cream mugs
    rbox(g, 118, 1, 8, 6, PAL.creamWarm, PAL.outlineSoft);
    rbox(g, 128, 1, 8, 6, PAL.dustyPinkLight, PAL.outlineSoft);
  });

  // Rounded espresso/steamer machine on the counter.
  make(scene, TEX.coffeeMachine, 32, 36, (g) => {
    rbox(g, 1, 0, 30, 36, PAL.steel, PAL.outlineSoft);
    rect(g, PAL.creamWarm, 3, 1, 26, 2);
    rect(g, PAL.steelDark, 2, 4, 28, 6);
    rect(g, PAL.terracotta, 23, 5, 4, 3); // warm indicator
    rect(g, PAL.gold, 7, 5, 5, 4); // pressure gauge
    rect(g, PAL.creamWarm, 8, 6, 3, 2);
    rbox(g, 6, 14, 20, 14, PAL.walnutDeep, PAL.outline); // brew bay
    rect(g, PAL.steelDark, 8, 28, 16, 3); // drip tray
    rbox(g, 12, 21, 8, 7, PAL.creamWarm, PAL.outlineSoft); // warm cup
  });

  // --- Cat-Height Furniture (Midground: tinted outlines + rounded curves + grounding shadows) ---
  // Tuna bar: rounded honey-wood low table with wood grain & fish plate.
  make(scene, TEX.table, 56, 30, (g) => {
    oval(g, 28, 27, 25, 3, PAL.outline, 0.18);
    // Curved sturdy legs
    rbox(g, 5, 11, 6, 17, PAL.walnut, PAL.walnutDeep);
    rect(g, PAL.walnutDark, 9, 12, 1, 15);
    rbox(g, 45, 11, 6, 17, PAL.walnut, PAL.walnutDeep);
    rect(g, PAL.walnutDark, 49, 12, 1, 15);
    // Under-apron
    rect(g, PAL.walnutDark, 10, 11, 36, 3);
    // Rounded tabletop
    rbox(g, 0, 0, 56, 13, PAL.honey, PAL.walnutDeep);
    rect(g, PAL.honeyLight, 2, 1, 52, 4);
    rect(g, PAL.honeyDark, 2, 9, 52, 3);
    // Tiny ceramic saucer with fish accent
    oval(g, 28, 5, 7, 3, PAL.creamWarm);
    rect(g, PAL.terracotta, 24, 4, 6, 2);
    rect(g, PAL.terracotta, 30, 4, 2, 1);
  });

  // Plush rounded cat stool with tufted dusty-pink cushion.
  make(scene, TEX.chair, 22, 18, (g) => {
    oval(g, 11, 16, 9, 2, PAL.outline, 0.18);
    rect(g, PAL.walnutDeep, 3, 8, 4, 9);
    rect(g, PAL.walnut, 4, 8, 2, 8);
    rect(g, PAL.walnutDeep, 15, 8, 4, 9);
    rect(g, PAL.walnut, 16, 8, 2, 8);
    rbox(g, 0, 0, 22, 10, PAL.dustyPink, PAL.outlineSoft);
    rect(g, PAL.dustyPinkLight, 2, 1, 18, 3);
    rect(g, PAL.creamWarm, 4, 2, 14, 1);
    rect(g, PAL.dustyPinkDark, 2, 7, 18, 2);
  });

  // Raised dining shelf: rounded walnut perch with decorative brackets and two quilted cushions.
  make(scene, TEX.shelf, 80, 42, (g) => {
    oval(g, 40, 39, 34, 3, PAL.outline, 0.18);
    // Posts & brackets
    rbox(g, 8, 17, 6, 23, PAL.walnut, PAL.walnutDeep);
    rbox(g, 66, 17, 6, 23, PAL.walnut, PAL.walnutDeep);
    rect(g, PAL.walnutDark, 14, 18, 6, 4);
    rect(g, PAL.walnutDark, 60, 18, 6, 4);
    // Rounded shelf plank
    rbox(g, 0, 10, 80, 9, PAL.walnut, PAL.walnutDeep);
    rect(g, PAL.honey, 2, 11, 76, 3);
    rect(g, PAL.honeyLight, 3, 11, 74, 1);
    // Two plump quilted pillows
    rbox(g, 8, 3, 24, 9, PAL.dustyPink, PAL.outlineSoft);
    rect(g, PAL.dustyPinkLight, 10, 4, 20, 2);
    rect(g, PAL.creamWarm, 19, 6, 2, 2);
    rbox(g, 48, 3, 24, 9, PAL.dustyPink, PAL.outlineSoft);
    rect(g, PAL.dustyPinkLight, 50, 4, 20, 2);
    rect(g, PAL.creamWarm, 59, 6, 2, 2);
  });

  // Knitted igloo bed: cosy cream dome with stitched ribbing and shaded interior.
  make(scene, TEX.iglooBack, 64, 42, (g) => {
    oval(g, 32, 40, 30, 3, PAL.outline, 0.18);
    for (let y = 0; y < 40; y++) {
      const t = (39 - y) / 39;
      const half = Math.round(Math.sqrt(Math.max(0, 1 - t * t)) * 31);
      if (half <= 0) continue;
      rect(g, PAL.outlineSoft, 32 - half, y, half * 2, 1);
      if (half > 2) {
        const shade = y > 30 ? PAL.creamShade : y % 6 < 1 ? PAL.creamShade : y < 10 ? PAL.creamWarm : PAL.cream;
        rect(g, shade, 33 - half, y, half * 2 - 2, 1);
      }
    }
    // Arched entry opening
    for (let y = 14; y < 40; y++) {
      const half = Math.round(Math.sqrt(Math.max(0, 1 - ((39 - y) / 25) ** 2)) * 17);
      if (half > 0) rect(g, PAL.walnutDeep, 32 - half, y, half * 2, 1);
    }
    // Soft plush trim around opening
    rect(g, PAL.creamWarm, 24, 13, 16, 2);
  });
  make(scene, TEX.iglooFront, 64, 8, (g) => {
    rbox(g, 2, 0, 60, 8, PAL.creamShade, PAL.outlineSoft);
    rect(g, PAL.creamWarm, 4, 1, 56, 2);
  });

  // Sunny window perch: rounded wooden shelf with soft cream pad and brackets.
  make(scene, TEX.perch, 48, 14, (g) => {
    rect(g, PAL.walnutDeep, 6, 8, 4, 6);
    rect(g, PAL.walnutDeep, 38, 8, 4, 6);
    rbox(g, 0, 0, 48, 9, PAL.honey, PAL.walnutDeep);
    rect(g, PAL.creamWarm, 3, 1, 42, 3);
    rect(g, PAL.honeyDark, 2, 6, 44, 2);
  });

  // Scratching post: rounded base, sisal rope wrap, plush dusty-pink top, dangling pom-pom toy.
  make(scene, TEX.post, 26, 42, (g) => {
    oval(g, 13, 40, 11, 2, PAL.outline, 0.18);
    rbox(g, 1, 34, 24, 7, PAL.walnut, PAL.walnutDeep);
    rect(g, PAL.honey, 3, 35, 20, 2);
    // Sisal trunk
    rect(g, PAL.walnutDeep, 9, 8, 8, 26);
    rect(g, PAL.honey, 10, 8, 6, 26);
    for (let y = 10; y < 34; y += 3) rect(g, PAL.honeyDark, 10, y, 6, 1);
    rect(g, PAL.honeyLight, 11, 8, 2, 26);
    // Plush top pad
    rbox(g, 3, 0, 20, 9, PAL.dustyPink, PAL.outlineSoft);
    rect(g, PAL.dustyPinkLight, 5, 1, 16, 2);
    // Dangling pom-pom toy
    rect(g, PAL.creamShade, 20, 9, 1, 8);
    oval(g, 20, 18, 3, 3, PAL.terracottaLight);
    rect(g, PAL.creamWarm, 19, 17, 1, 1);
  });

  // Aquarium ("fish TV"): glowing glass tank with pebbles, plants, bright fish and bubbles.
  make(scene, TEX.aquarium, 42, 36, (g) => {
    oval(g, 21, 34, 16, 2, PAL.outline, 0.18);
    rbox(g, 5, 25, 32, 10, PAL.walnut, PAL.walnutDeep);
    rect(g, PAL.honey, 7, 26, 28, 2);
    rbox(g, 2, 0, 38, 25, PAL.glassLight, PAL.outlineSoft);
    rect(g, PAL.glass, 4, 8, 34, 15);
    rect(g, PAL.sky, 4, 15, 34, 8);
    // Sandy bottom & pebbles
    rect(g, PAL.honeyLight, 4, 21, 34, 2);
    rect(g, PAL.honeyDark, 10, 21, 3, 1);
    rect(g, PAL.honeyDark, 26, 21, 4, 1);
    // Seaweed
    rect(g, PAL.sage, 7, 14, 2, 7);
    rect(g, PAL.sageLight, 9, 16, 2, 5);
    rect(g, PAL.sage, 33, 12, 2, 9);
    // Little orange & gold fish
    rect(g, PAL.terracottaLight, 13, 12, 5, 3);
    rect(g, PAL.terracotta, 18, 13, 2, 1);
    rect(g, PAL.gold, 24, 16, 5, 2);
    rect(g, PAL.terracottaLight, 22, 16, 2, 1);
    // Bubbles & glass reflection
    rect(g, PAL.creamWarm, 15, 9, 1, 1);
    rect(g, PAL.creamWarm, 29, 11, 1, 1);
    rect(g, PAL.creamWarm, 5, 3, 2, 12, 0.6);
  });

  // Cat tree balcony: rounded two-tier sisal tower with curved plush balcony bed.
  make(scene, TEX.catTree, 38, 54, (g) => {
    oval(g, 19, 52, 16, 3, PAL.outline, 0.18);
    rbox(g, 2, 44, 34, 9, PAL.walnut, PAL.walnutDeep);
    rect(g, PAL.honey, 4, 45, 30, 2);
    // Sisal trunk
    rect(g, PAL.walnutDeep, 15, 14, 8, 30);
    rect(g, PAL.honey, 16, 14, 6, 30);
    for (let y = 16; y < 44; y += 3) rect(g, PAL.honeyDark, 16, y, 6, 1);
    rect(g, PAL.honeyLight, 17, 14, 2, 30);
    // Mid step
    rbox(g, 2, 25, 18, 7, PAL.honey, PAL.walnutDeep);
    rect(g, PAL.creamWarm, 4, 26, 14, 2);
    // Top plush balcony bed
    rbox(g, 2, 5, 34, 11, PAL.dustyPink, PAL.outlineSoft);
    rect(g, PAL.dustyPinkLight, 4, 6, 30, 3);
    rect(g, PAL.creamWarm, 6, 8, 26, 3);
    // Dangling toy
    rect(g, PAL.creamShade, 30, 16, 1, 7);
    oval(g, 30, 24, 3, 3, PAL.gold);
  });

  // Cat-grass planter: rounded ceramic pot with layered vibrant cat-grass blades.
  make(scene, TEX.catGrass, 28, 30, (g) => {
    oval(g, 14, 28, 10, 2, PAL.outline, 0.18);
    rbox(g, 4, 16, 20, 12, PAL.terracotta, PAL.outlineSoft);
    rect(g, PAL.terracottaLight, 6, 18, 3, 8);
    rect(g, PAL.terracottaDark, 19, 18, 3, 8);
    rbox(g, 2, 13, 24, 5, PAL.cream, PAL.outlineSoft);
    rect(g, PAL.creamWarm, 4, 14, 20, 1);
    // Layered rounded grass blades
    for (let x = 5; x <= 21; x += 3) {
      const h = 8 + ((x * 5) % 4);
      rect(g, PAL.sageDark, x, 13 - h, 3, h);
      rect(g, PAL.sage, x + 1, 13 - h, 2, h - 1);
      rect(g, PAL.sageLight, x + 1, 13 - h, 1, 3);
    }
  });

  // Pillowy rounded soft cushion with piped rim and center tuft.
  make(scene, TEX.cushion, 34, 16, (g) => {
    oval(g, 17, 14, 15, 2, PAL.outline, 0.18);
    oval(g, 17, 9, 15, 6, PAL.outlineSoft);
    oval(g, 17, 9, 14, 5, PAL.dustyPink);
    oval(g, 16, 7, 11, 3, PAL.dustyPinkLight);
    rect(g, PAL.creamWarm, 10, 5, 12, 1);
    rect(g, PAL.dustyPinkDark, 15, 8, 4, 2); // center tuft dimple
    rect(g, PAL.terracotta, 16, 7, 2, 2); // button
  });

  // Woven kissaten rug with subtle diamond motif and soft pixel fringe (no dark outer border).
  make(scene, TEX.rug, 120, 44, (g) => {
    // Fringe on left & right ends
    for (let y = 3; y < 41; y += 3) {
      rect(g, PAL.creamShade, 0, y, 4, 2);
      rect(g, PAL.creamShade, 116, y, 4, 2);
    }
    rbox(g, 4, 1, 112, 42, PAL.terracotta, PAL.terracottaDark);
    rect(g, PAL.terracottaLight, 6, 3, 108, 38);
    rect(g, PAL.cream, 9, 6, 102, 32);
    rect(g, PAL.dustyPinkLight, 13, 10, 94, 24);
    rect(g, PAL.dustyPink, 15, 12, 90, 20);
    // Woven diamond pattern
    for (let x = 22; x < 100; x += 14) {
      rect(g, PAL.creamWarm, x, 20, 6, 4);
      rect(g, PAL.terracotta, x + 2, 21, 2, 2);
    }
  });

  // Rounded terracotta food & water bowls with soft shading and grounding shadow.
  const bowl = (key: string, fill: number | null, fillDark: number, level: 'half' | 'full' | 'empty') =>
    make(scene, key, 22, 13, (g) => {
      oval(g, 11, 11, 9, 2, PAL.outline, 0.2);
      rbox(g, 1, 5, 20, 7, PAL.terracotta, PAL.outlineSoft);
      rect(g, PAL.terracottaLight, 3, 6, 5, 4);
      rect(g, PAL.terracottaDark, 16, 6, 3, 4);
      rbox(g, 0, 2, 22, 4, PAL.creamWarm, PAL.outlineSoft); // rim
      rect(g, PAL.walnutDeep, 2, 3, 18, 2); // inside
      if (fill !== null && level !== 'empty') {
        rect(g, fill, 2, 3, 18, 2);
        if (level === 'full') {
          rect(g, fill, 4, 2, 14, 1);
          rect(g, fillDark, 6, 3, 2, 1);
          rect(g, fillDark, 12, 3, 2, 1);
          rect(g, PAL.creamWarm, 8, 2, 3, 1, 0.6); // sheen
        } else {
          rect(g, fillDark, 8, 4, 2, 1);
        }
      }
    });
  bowl(TEX.bowlEmpty, null, 0, 'empty');
  bowl(TEX.bowlFoodHalf, PAL.walnut, PAL.walnutDark, 'half');
  bowl(TEX.bowlFoodFull, PAL.walnut, PAL.walnutDark, 'full');
  bowl(TEX.bowlWaterHalf, PAL.glass, PAL.glassLight, 'half');
  bowl(TEX.bowlWaterFull, PAL.glass, PAL.glassLight, 'full');

  // Warm pleated hanging kissaten lamp.
  make(scene, TEX.lamp, 20, 26, (g) => {
    rect(g, PAL.walnutDeep, 9, 0, 2, 9); // cord
    rect(g, PAL.gold, 7, 8, 6, 2); // brass cap
    rbox(g, 2, 10, 16, 11, PAL.lampGlow, PAL.walnutDeep);
    rect(g, PAL.creamWarm, 4, 11, 5, 8);
    rect(g, PAL.gold, 13, 11, 3, 8);
    oval(g, 10, 22, 4, 2, PAL.creamWarm); // glowing bulb
  });
}
