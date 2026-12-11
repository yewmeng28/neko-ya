import Phaser from 'phaser';
import { PAL } from './palette';

/**
 * Handcrafted pixel props for the kitchen: butcher-block cutting board, santoku knife, marbled fish & meat,
 * copper-rimmed glass saucepot, ceramic milk jug, glass teapot, teacup, donburi bowl, konro grill with glowing embers,
 * retro mixer, cast-iron taiyaki press, and golden waffle fish cake.
 * Preserves exact vessel dimensions used by StationArt so all animations align pixel-perfectly.
 */
export const K = {
  board: 'k-board',
  knife: 'k-knife',
  slice: (item: string) => `k-slice-${item}`,
  fillet: (item: string) => `k-fillet-${item}`,
  pot: 'k-pot',
  jug: 'k-jug',
  kettle: 'k-kettle',
  cup: 'k-cup',
  bowl: 'k-bowl',
  grill: 'k-grill',
  flame: (n: number) => `k-flame-${n}`,
  mixer: 'k-mixer',
  ironBottom: 'k-iron-bottom',
  ironTop: 'k-iron-top',
  taiyaki: 'k-taiyaki',
  whisk: 'k-whisk',
  ladle: 'k-ladle',
  leaf: 'k-leaf',
  grass: 'k-grass',
  grain: 'k-grain',
} as const;

/** What each sliceable thing looks like: its meat, its lighter marbling, and its darker edge. */
export const MEAT: Record<string, { base: number; light: number; dark: number; seared: number }> = {
  tuna: { base: 0xc84b5e, light: 0xe68494, dark: 0x8f2f42, seared: 0x7a3a2a },
  salmon: { base: 0xf28c5e, light: 0xfbd0b4, dark: 0xc2603a, seared: 0x9a5a34 },
  chicken: { base: 0xf2d4a8, light: 0xfbf0d8, dark: 0xc89e6c, seared: 0xa8703a },
};

/** The colours of the liquids and leaves. */
export const LIQUID = { milk: 0xf8f2e8, broth: 0xe2aa62, rice: 0xf4eed8, tea: 0xb09f4c, grass: 0x8fae7e, smoothie: 0xa0cb8d, water: 0xcfe6ea } as const;

type G = Phaser.GameObjects.Graphics;
type Draw = (g: G) => void;

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: Draw): void {
  if (scene.textures.exists(key)) return;
  const g = scene.add.graphics({ x: 0, y: 0 });
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

const rect = (g: G, c: number, x: number, y: number, w: number, h: number, alpha = 1) => {
  g.fillStyle(c, alpha);
  g.fillRect(x, y, w, h);
};

/** Rounded glass vessel: chamfered bottom corners, double specular shine, transparent interior for animated liquids. */
const glass = (g: G, x: number, y: number, w: number, h: number, rim: number = PAL.steel) => {
  rect(g, PAL.outlineSoft, x, y, 1, h - 1); // left wall
  rect(g, PAL.outlineSoft, x + w - 1, y, 1, h - 1); // right wall
  rect(g, PAL.outlineSoft, x + 1, y + h - 1, w - 2, 1); // rounded base
  rect(g, PAL.creamWarm, x + 2, y + 3, 1, h - 7, 0.85); // bright left reflection
  rect(g, PAL.glassLight, x + 4, y + 4, 1, h - 9, 0.45); // secondary gleam
  rect(g, PAL.outline, x - 1, y, w + 2, 1); // rim top
  rect(g, rim, x - 1, y + 1, w + 2, 2); // rounded rim band
  rect(g, PAL.creamWarm, x, y + 1, Math.max(2, Math.floor(w / 2)), 1, 0.6); // rim shine
};

export function generateKitchenTextures(scene: Phaser.Scene): void {
  // --- Food: rounded butcher-block cutting board, santoku knife, marbled fish & meat ---
  make(scene, K.board, 46, 8, (g) => {
    rect(g, PAL.walnutDeep, 1, 1, 44, 7);
    rect(g, PAL.walnutDeep, 0, 2, 46, 5);
    rect(g, PAL.honeyLight, 1, 2, 44, 3);
    rect(g, PAL.honey, 1, 5, 44, 2);
    rect(g, PAL.creamWarm, 3, 2, 18, 1, 0.55); // top sheen
    // Butcher-block wood grain strips
    rect(g, PAL.honeyDark, 11, 2, 1, 5);
    rect(g, PAL.honeyDark, 23, 2, 1, 5);
    rect(g, PAL.honeyDark, 35, 2, 1, 5);
    rect(g, PAL.walnut, 6, 4, 4, 1, 0.5);
    rect(g, PAL.walnut, 28, 3, 5, 1, 0.5);
  });

  // Santoku chef's knife: riveted walnut handle, brass bolster, tapered gleam blade.
  make(scene, K.knife, 9, 26, (g) => {
    rect(g, PAL.walnutDeep, 3, 0, 3, 1);
    rect(g, PAL.walnutDeep, 2, 1, 5, 8);
    rect(g, PAL.walnut, 3, 1, 3, 7);
    rect(g, PAL.honeyDark, 3, 2, 1, 5); // handle highlight
    rect(g, PAL.gold, 4, 3, 1, 1); // brass rivets
    rect(g, PAL.gold, 4, 6, 1, 1);
    rect(g, PAL.gold, 2, 8, 5, 1); // bolster
    rect(g, PAL.outline, 1, 9, 7, 15);
    rect(g, PAL.outline, 2, 24, 5, 1);
    rect(g, PAL.outline, 3, 25, 3, 1);
    rect(g, PAL.steel, 2, 9, 5, 14);
    rect(g, PAL.steel, 3, 23, 3, 1);
    rect(g, PAL.creamWarm, 2, 10, 1, 13); // razor edge gleam
    rect(g, PAL.glassLight, 3, 11, 1, 10);
    rect(g, PAL.steelDark, 6, 10, 1, 13); // spine shade
  });

  for (const [item, c] of Object.entries(MEAT)) {
    // Whole fish (tuna, salmon) with marbled sheen, curved tail & eye; plump drumstick for chicken.
    make(scene, K.fillet(item), 32, 14, (g) => {
      const fish = item !== 'chicken';
      const inside = (x: number, y: number): boolean => {
        if (fish) {
          const body = ((x - 13) / 12.5) ** 2 + ((y - 7) / 5.6) ** 2 <= 1;
          const tail = x >= 23 && x <= 30 && Math.abs(y - 7) <= (x - 22) * 0.75 && Math.abs(y - 7) >= (x - 23) * 0.18;
          const fin = x >= 9 && x <= 16 && y >= 1 && y <= 2 + (x - 9) * 0.3;
          return body || tail || fin;
        }
        const meat = ((x - 11) / 10) ** 2 + ((y - 7) / 6) ** 2 <= 1;
        const bone = x >= 19 && x <= 27 && y >= 6 && y <= 8;
        const knob = ((x - 28) ** 2 + (y - 5.5) ** 2 <= 5) || ((x - 28) ** 2 + (y - 9.5) ** 2 <= 5);
        return meat || bone || knob;
      };
      for (let y = 0; y < 14; y++) {
        for (let x = 0; x < 32; x++) {
          if (!inside(x, y)) continue;
          const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
          let colour: number = edge ? PAL.outlineSoft : c.base;
          if (!edge) {
            if (!fish && x >= 19) colour = x >= 26 ? PAL.creamWarm : PAL.creamShade;
            else if (y <= 4) colour = fish && y <= 3 ? c.light : c.base;
            else if (y >= 10) colour = c.dark;
            // Subtle glossy marbling & fish scales
            if (fish && x > 9 && x < 22 && (x + y) % 5 === 0 && y > 3 && y < 10) colour = c.light;
            if (fish && x >= 24) colour = c.dark;
            if (fish && x === 8 && y >= 4 && y <= 10) colour = c.dark; // gill curve
            if (fish && x === 4 && y === 6) colour = PAL.outline; // eye
            if (fish && x === 5 && y === 5) colour = PAL.creamWarm; // eye shine
            if (!fish && x < 16 && y <= 4) colour = c.light;
          }
          rect(g, colour, x, y, 1, 1);
        }
      }
    });
    // Rounded sashimi / meat slice (9x11) with diagonal marbling.
    make(scene, K.slice(item), 9, 11, (g) => {
      rect(g, PAL.outlineSoft, 2, 0, 5, 11);
      rect(g, PAL.outlineSoft, 1, 1, 7, 9);
      rect(g, PAL.outlineSoft, 0, 2, 9, 7);
      rect(g, c.base, 2, 1, 5, 9);
      rect(g, c.base, 1, 2, 7, 7);
      rect(g, c.light, 2, 2, 4, 1);
      rect(g, c.light, 2, 5, 3, 1);
      rect(g, c.light, 4, 7, 2, 1);
      rect(g, c.dark, 2, 9, 5, 1);
      rect(g, c.dark, 7, 3, 1, 5);
    });
  }

  // --- Drinks: copper-trimmed glass saucepot, ceramic jug, rounded glass teapot, teacup, donburi bowl, retro mixer ---
  make(scene, K.pot, 44, 26, (g) => {
    glass(g, 2, 3, 30, 22, PAL.honey);
    // Warm copper base band
    rect(g, PAL.terracotta, 3, 22, 28, 2);
    rect(g, PAL.terracottaLight, 4, 22, 12, 1);
    // Wooden grip handle
    rect(g, PAL.walnutDeep, 32, 8, 11, 4);
    rect(g, PAL.walnut, 33, 9, 9, 2);
    rect(g, PAL.honey, 34, 9, 6, 1);
    rect(g, PAL.walnutDeep, 41, 8, 3, 7);
    rect(g, PAL.walnut, 42, 9, 1, 5);
  });

  make(scene, K.jug, 16, 20, (g) => {
    rect(g, PAL.outlineSoft, 3, 2, 9, 18);
    rect(g, PAL.outlineSoft, 2, 3, 11, 16);
    rect(g, PAL.creamWarm, 3, 3, 9, 16);
    rect(g, PAL.cream, 6, 3, 6, 16);
    rect(g, PAL.creamShade, 3, 16, 9, 3);
    rect(g, PAL.glassLight, 4, 4, 1, 10);
    // Curved spout
    rect(g, PAL.outlineSoft, 0, 1, 4, 3);
    rect(g, PAL.creamWarm, 1, 2, 2, 1);
    // Rounded handle
    rect(g, PAL.outlineSoft, 13, 5, 3, 9);
    rect(g, PAL.cream, 13, 6, 2, 7);
    rect(g, PAL.walnutDark, 13, 7, 1, 5, 0.25);
    // Kissaten terracotta & gold stripe
    rect(g, PAL.terracotta, 3, 9, 9, 2);
    rect(g, PAL.gold, 3, 11, 9, 1);
  });

  make(scene, K.kettle, 40, 30, (g) => {
    glass(g, 6, 8, 24, 20, PAL.honey);
    // Rounded walnut lid & brass knob
    rect(g, PAL.walnutDeep, 8, 4, 20, 4);
    rect(g, PAL.walnut, 9, 5, 18, 3);
    rect(g, PAL.honeyLight, 10, 5, 10, 1);
    rect(g, PAL.walnutDeep, 16, 1, 4, 3);
    rect(g, PAL.gold, 17, 1, 2, 2);
    // Curved spout
    rect(g, PAL.outlineSoft, 0, 12, 7, 4);
    rect(g, PAL.glassLight, 1, 13, 5, 2);
    // Rounded wooden handle
    rect(g, PAL.walnutDeep, 30, 9, 8, 2);
    rect(g, PAL.walnutDeep, 36, 10, 2, 12);
    rect(g, PAL.walnutDeep, 30, 21, 8, 2);
    rect(g, PAL.honey, 31, 10, 5, 1);
  });

  make(scene, K.cup, 18, 16, (g) => {
    glass(g, 2, 3, 12, 11, PAL.creamWarm);
    rect(g, PAL.outlineSoft, 14, 6, 3, 2);
    rect(g, PAL.outlineSoft, 16, 7, 1, 4);
    rect(g, PAL.outlineSoft, 14, 11, 3, 1);
    // Rounded ceramic saucer
    rect(g, PAL.outlineSoft, 1, 14, 14, 2);
    rect(g, PAL.creamWarm, 1, 14, 14, 1);
    rect(g, PAL.creamShade, 3, 15, 10, 1);
  });

  make(scene, K.bowl, 26, 12, (g) => {
    rect(g, PAL.outlineSoft, 1, 0, 24, 3);
    rect(g, PAL.creamWarm, 1, 1, 24, 1);
    rect(g, PAL.outlineSoft, 1, 3, 24, 7);
    rect(g, PAL.outlineSoft, 3, 10, 20, 1);
    rect(g, PAL.outlineSoft, 6, 11, 14, 1);
    rect(g, PAL.cream, 2, 3, 22, 6);
    rect(g, PAL.creamWarm, 3, 3, 10, 4);
    rect(g, PAL.terracotta, 2, 5, 22, 2); // ceramic wave stripe
    rect(g, PAL.creamWarm, 5, 5, 2, 1);
    rect(g, PAL.creamWarm, 12, 5, 2, 1);
    rect(g, PAL.creamWarm, 19, 5, 2, 1);
    rect(g, PAL.creamShade, 4, 9, 18, 1);
  });

  make(scene, K.mixer, 20, 26, (g) => {
    glass(g, 3, 5, 14, 13, PAL.walnut);
    // Measurement ticks on glass
    rect(g, PAL.creamWarm, 14, 8, 2, 1, 0.7);
    rect(g, PAL.creamWarm, 14, 11, 2, 1, 0.7);
    // Rounded lid & cap
    rect(g, PAL.walnutDeep, 2, 2, 16, 3);
    rect(g, PAL.walnut, 3, 3, 14, 2);
    rect(g, PAL.terracottaLight, 8, 0, 4, 2);
    rect(g, PAL.outlineSoft, 7, 18, 6, 2);
    // Retro rounded terracotta base with brass dial
    rect(g, PAL.outlineSoft, 1, 19, 18, 7);
    rect(g, PAL.outlineSoft, 0, 20, 20, 5);
    rect(g, PAL.terracotta, 1, 20, 18, 5);
    rect(g, PAL.terracottaLight, 2, 20, 16, 1);
    rect(g, PAL.terracottaDark, 2, 24, 16, 1);
    rect(g, PAL.gold, 14, 21, 3, 3); // dial
    rect(g, PAL.creamWarm, 15, 22, 1, 1);
  });

  // --- Konro grill with warm glowing embers & teardrop pixel flames ---
  make(scene, K.grill, 56, 16, (g) => {
    rect(g, PAL.walnutDeep, 1, 0, 54, 4);
    rect(g, PAL.steelDark, 2, 1, 52, 2);
    rect(g, PAL.steel, 3, 1, 50, 1); // grate sheen
    for (let x = 4; x < 54; x += 5) {
      rect(g, PAL.outline, x, 3, 1, 5);
      rect(g, PAL.steel, x + 1, 3, 1, 4, 0.35);
    }
    // Glowing charcoal ember bar
    rect(g, PAL.terracottaDark, 5, 7, 46, 2);
    rect(g, PAL.terracottaLight, 9, 7, 8, 1);
    rect(g, PAL.gold, 24, 7, 10, 1);
    rect(g, PAL.terracottaLight, 40, 7, 7, 1);
    // Sturdy angled legs
    rect(g, PAL.outline, 2, 8, 4, 8);
    rect(g, PAL.outline, 50, 8, 4, 8);
    rect(g, PAL.steelDark, 3, 8, 2, 7);
    rect(g, PAL.steelDark, 51, 8, 2, 7);
  });
  for (let n = 0; n < 2; n++) {
    make(scene, K.flame(n), 10, 12, (g) => {
      const h = n === 0 ? 11 : 9;
      rect(g, PAL.terracotta, 4, 12 - h, 2, h);
      rect(g, PAL.terracottaLight, 3, 12 - h + 2, 4, h - 2);
      rect(g, PAL.terracotta, 2, 12 - h + 4, 6, h - 4);
      rect(g, PAL.gold, 3, 12 - h + 4, 4, h - 4);
      rect(g, PAL.lampGlow, 4, 12 - h + 6, 2, h - 6);
      rect(g, PAL.creamWarm, 4, 10, 2, 2);
      if (n === 1) rect(g, PAL.gold, 4, 1, 2, 2);
    });
  }

  // --- Snack: rounded cast-iron taiyaki mould & plump crispy waffle fish cake ---
  make(scene, K.ironBottom, 44, 12, (g) => {
    rect(g, PAL.outline, 1, 2, 42, 10);
    rect(g, PAL.outline, 0, 3, 44, 8);
    rect(g, PAL.steelDark, 1, 3, 42, 8);
    rect(g, PAL.steel, 2, 3, 40, 2);
    rect(g, PAL.outline, 6, 5, 32, 4); // fish-shaped mould cavity
    rect(g, PAL.walnutDeep, 7, 6, 30, 2);
    // Rounded wooden grip stub
    rect(g, PAL.walnutDeep, 35, 0, 9, 3);
    rect(g, PAL.walnut, 36, 1, 7, 1);
  });
  make(scene, K.ironTop, 44, 10, (g) => {
    rect(g, PAL.outline, 1, 0, 42, 10);
    rect(g, PAL.outline, 0, 1, 44, 8);
    rect(g, PAL.steel, 2, 1, 40, 6);
    rect(g, PAL.glassLight, 3, 1, 22, 1, 0.5);
    rect(g, PAL.steelDark, 2, 7, 40, 2);
    rect(g, PAL.outline, 6, 3, 32, 3);
    rect(g, PAL.steelDark, 7, 4, 30, 1);
    rect(g, PAL.walnutDeep, 0, 0, 7, 4);
    rect(g, PAL.walnut, 1, 1, 5, 2);
  });
  make(scene, K.taiyaki, 36, 16, (g) => {
    // Plump, crispy waffle-textured taiyaki fish cake (pale cream base so StationArt tints it golden).
    rect(g, PAL.outlineSoft, 8, 1, 18, 14);
    rect(g, PAL.outlineSoft, 4, 3, 26, 10);
    rect(g, PAL.outlineSoft, 2, 5, 30, 6);
    rect(g, PAL.outlineSoft, 28, 4, 6, 8);
    rect(g, PAL.outlineSoft, 31, 2, 4, 12); // curved tail fin
    rect(g, PAL.creamWarm, 8, 2, 18, 12);
    rect(g, PAL.creamWarm, 4, 4, 25, 8);
    rect(g, PAL.creamWarm, 3, 6, 28, 4);
    rect(g, PAL.cream, 29, 5, 4, 6);
    rect(g, PAL.cream, 32, 3, 2, 10);
    // Crisp waffle underside & fin shading
    rect(g, PAL.creamShade, 8, 12, 18, 2);
    rect(g, PAL.creamShade, 14, 2, 6, 1); // dorsal ridge
    // Cute smiling eye & waffle scale criss-cross
    rect(g, PAL.outline, 6, 6, 2, 2);
    rect(g, PAL.creamWarm, 6, 6, 1, 1);
    for (let y = 4; y < 12; y += 2) {
      for (let x = 13; x < 24; x += 3) {
        rect(g, PAL.creamShade, x, y, 2, 1);
      }
    }
  });

  // --- Tools and bits ---
  make(scene, K.whisk, 8, 24, (g) => {
    rect(g, PAL.walnutDeep, 3, 0, 2, 10);
    rect(g, PAL.honey, 3, 1, 1, 8);
    rect(g, PAL.outlineSoft, 1, 10, 6, 13);
    rect(g, PAL.outlineSoft, 2, 23, 4, 1);
    rect(g, PAL.steel, 2, 11, 1, 11);
    rect(g, PAL.steel, 5, 11, 1, 11);
    rect(g, PAL.glassLight, 3, 11, 2, 11);
  });
  make(scene, K.ladle, 10, 26, (g) => {
    rect(g, PAL.walnutDeep, 4, 0, 2, 17);
    rect(g, PAL.honey, 4, 1, 1, 15);
    rect(g, PAL.outlineSoft, 1, 16, 8, 8);
    rect(g, PAL.outlineSoft, 0, 17, 10, 6);
    rect(g, PAL.steel, 1, 17, 8, 5);
    rect(g, PAL.glassLight, 2, 17, 4, 2);
    rect(g, PAL.steelDark, 2, 21, 6, 2);
  });
  make(scene, K.leaf, 7, 7, (g) => {
    rect(g, PAL.sageDark, 1, 1, 5, 5);
    rect(g, PAL.sage, 2, 1, 4, 4);
    rect(g, PAL.sageLight, 3, 2, 2, 1);
    rect(g, PAL.sageDark, 2, 4, 3, 1);
    rect(g, PAL.sage, 0, 3, 2, 2);
  });
  make(scene, K.grass, 5, 10, (g) => {
    rect(g, PAL.sage, 2, 0, 1, 10);
    rect(g, PAL.sageLight, 2, 0, 1, 3);
    rect(g, PAL.sageDark, 1, 3, 1, 7);
    rect(g, PAL.sage, 3, 4, 1, 6);
  });
  make(scene, K.grain, 3, 3, (g) => {
    rect(g, PAL.creamWarm, 0, 0, 3, 2);
    rect(g, PAL.creamShade, 0, 2, 3, 1);
  });
}
