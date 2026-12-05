import Phaser from 'phaser';
import { PAL } from './palette';

/**
 * Pixel props for the kitchen: the fish and meat that are sliced and seared, the milk jug and glass saucepot, the teapot and cup,
 * the grill and its flames, the mixer, and the taiyaki iron. Code-drawn on the pixel grid and palette-limited like the other
 * placeholders, so real sprites can later replace them under the same keys. Textures are drawn at 1x and shown scaled up.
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
  tuna: { base: 0xc2485a, light: 0xdd7384, dark: 0x8f2f42, seared: 0x7a3a2a },
  salmon: { base: 0xf08a5d, light: 0xf8c4a4, dark: 0xc2603a, seared: 0x9a5a34 },
  chicken: { base: 0xefd0a2, light: 0xf8e6c8, dark: 0xc8a070, seared: 0xa8703a },
};

/** The colours of the liquids and leaves. */
export const LIQUID = { milk: 0xf6f0e6, broth: 0xe0a860, rice: 0xf0ead0, tea: 0xa89a4a, grass: 0x8fae7e, smoothie: 0x9cc58a, water: 0xcfe6ea } as const;

type G = Phaser.GameObjects.Graphics;
type Draw = (g: G) => void;

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: Draw): void {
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

/** An empty glass vessel: an outline with a transparent inside, so liquid drawn behind it shows through. */
const glass = (g: G, x: number, y: number, w: number, h: number, rim: number = PAL.steel) => {
  rect(g, PAL.outline, x, y, 1, h); // left wall
  rect(g, PAL.outline, x + w - 1, y, 1, h); // right wall
  rect(g, PAL.outline, x, y + h - 1, w, 1); // base
  rect(g, PAL.glassLight, x + 1, y + 2, 1, h - 5); // a little shine
  rect(g, rim, x - 1, y, w + 2, 2); // rim
  rect(g, PAL.outline, x - 1, y, w + 2, 1);
};

export function generateKitchenTextures(scene: Phaser.Scene): void {
  // --- Food: a cutting board, a knife, and a fillet and slice of each meat ---
  make(scene, K.board, 46, 8, (g) => {
    rect(g, PAL.outline, 0, 1, 46, 7);
    rect(g, PAL.honeyLight, 1, 2, 44, 4);
    rect(g, PAL.honey, 1, 6, 44, 1);
    rect(g, PAL.walnut, 6, 3, 8, 1); // grain
    rect(g, PAL.walnut, 28, 4, 10, 1);
  });

  // Held upright: handle at the top, blade below it with its edge on the left.
  make(scene, K.knife, 9, 26, (g) => {
    rect(g, PAL.outline, 2, 0, 5, 9);
    rect(g, PAL.walnutDark, 3, 1, 3, 7);
    rect(g, PAL.steelDark, 3, 8, 5, 1); // bolster
    rect(g, PAL.outline, 1, 9, 7, 16);
    rect(g, PAL.steel, 2, 9, 5, 15);
    rect(g, PAL.glassLight, 3, 10, 1, 12); // highlight
    rect(g, PAL.steelDark, 6, 10, 1, 14);
    rect(g, PAL.outline, 2, 25, 4, 1);
  });

  for (const [item, c] of Object.entries(MEAT)) {
    // The thing that gets sliced, 32x14: a whole fish (tuna, salmon) with tail, eye and gill; a drumstick for chicken.
    make(scene, K.fillet(item), 32, 14, (g) => {
      const fish = item !== 'chicken';
      const inside = (x: number, y: number): boolean => {
        if (fish) {
          const body = ((x - 13) / 12.5) ** 2 + ((y - 7) / 5.6) ** 2 <= 1;
          const tail = x >= 23 && x <= 30 && Math.abs(y - 7) <= (x - 22) * 0.75 && Math.abs(y - 7) >= (x - 23) * 0.18;
          const fin = x >= 9 && x <= 15 && y >= 0 && y <= 2 + (x - 9) * 0.3 && y >= 1;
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
          let colour: number = edge ? PAL.outline : c.base;
          if (!edge) {
            if (!fish && x >= 19) colour = x >= 26 ? PAL.cream : PAL.creamShade; // the bone
            else if (y <= 4) colour = fish && y <= 3 ? c.light : c.base;
            else if (y >= 10) colour = c.dark;
            if (fish && x >= 24) colour = c.dark; // the tail
            if (fish && x === 8) colour = c.dark; // gill
            if (fish && x === 4 && y === 6) colour = PAL.outline; // eye
            if (fish && x === 5 && y === 6) colour = PAL.cream;
          }
          rect(g, colour, x, y, 1, 1);
        }
      }
    });
    // One slice, 9x11, seen from the cut face.
    make(scene, K.slice(item), 9, 11, (g) => {
      rect(g, PAL.outline, 1, 0, 7, 11);
      rect(g, PAL.outline, 0, 2, 9, 7);
      rect(g, c.base, 2, 1, 5, 9);
      rect(g, c.base, 1, 3, 7, 5);
      rect(g, c.light, 3, 2, 3, 1);
      rect(g, c.light, 2, 5, 2, 1);
      rect(g, c.dark, 2, 9, 5, 1);
    });
  }

  // --- Drinks: a glass saucepot, a milk jug, a glass teapot, a cup, a bowl, a mixer ---
  make(scene, K.pot, 44, 26, (g) => {
    glass(g, 2, 3, 30, 22);
    rect(g, PAL.outline, 32, 8, 10, 4); // handle
    rect(g, PAL.steelDark, 33, 9, 8, 2);
    rect(g, PAL.outline, 41, 8, 3, 8);
    rect(g, PAL.steelDark, 42, 9, 1, 6);
  });

  make(scene, K.jug, 16, 20, (g) => {
    rect(g, PAL.outline, 2, 2, 11, 18);
    rect(g, PAL.cream, 3, 3, 9, 16);
    rect(g, PAL.creamShade, 3, 16, 9, 3);
    rect(g, PAL.glassLight, 4, 4, 1, 10);
    rect(g, PAL.outline, 0, 0, 4, 3); // spout
    rect(g, PAL.cream, 1, 1, 2, 1);
    rect(g, PAL.outline, 13, 5, 3, 10); // handle
    rect(g, PAL.cream, 14, 6, 1, 8);
    rect(g, PAL.terracotta, 4, 9, 7, 2); // a band
  });

  make(scene, K.kettle, 40, 30, (g) => {
    glass(g, 6, 8, 24, 20);
    rect(g, PAL.steelDark, 8, 4, 20, 4); // lid
    rect(g, PAL.outline, 8, 3, 20, 1);
    rect(g, PAL.outline, 16, 0, 4, 3); // knob
    rect(g, PAL.outline, 0, 12, 7, 3); // spout
    rect(g, PAL.steel, 1, 13, 5, 1);
    rect(g, PAL.outline, 30, 9, 8, 2); // handle
    rect(g, PAL.outline, 36, 9, 2, 14);
    rect(g, PAL.outline, 30, 21, 8, 2);
  });

  make(scene, K.cup, 18, 16, (g) => {
    glass(g, 2, 3, 12, 12);
    rect(g, PAL.outline, 14, 6, 3, 2); // handle
    rect(g, PAL.outline, 16, 6, 1, 6);
    rect(g, PAL.outline, 14, 11, 3, 1);
    rect(g, PAL.outline, 0, 14, 16, 2); // saucer
    rect(g, PAL.cream, 1, 14, 14, 1);
  });

  make(scene, K.bowl, 26, 12, (g) => {
    rect(g, PAL.outline, 0, 0, 26, 3);
    rect(g, PAL.cream, 1, 1, 24, 1);
    rect(g, PAL.outline, 1, 3, 24, 8);
    rect(g, PAL.cream, 2, 3, 22, 7);
    rect(g, PAL.glass, 2, 4, 22, 1);
    rect(g, PAL.creamShade, 3, 8, 20, 2);
    rect(g, PAL.outline, 6, 11, 14, 1);
  });

  make(scene, K.mixer, 20, 26, (g) => {
    glass(g, 3, 5, 14, 13, PAL.steelDark);
    rect(g, PAL.steelDark, 2, 2, 16, 3); // lid
    rect(g, PAL.outline, 2, 1, 16, 1);
    rect(g, PAL.terracotta, 8, 0, 4, 2); // button cap
    rect(g, PAL.outline, 7, 18, 6, 2); // blade housing
    rect(g, PAL.outline, 0, 19, 20, 7); // base
    rect(g, PAL.terracotta, 1, 20, 18, 5);
    rect(g, PAL.dustyPink, 1, 20, 18, 1);
    rect(g, PAL.cream, 15, 22, 2, 2); // knob
  });

  // --- Grill: a grate on legs, and two frames of flame ---
  make(scene, K.grill, 56, 16, (g) => {
    rect(g, PAL.outline, 0, 0, 56, 4);
    rect(g, PAL.steelDark, 1, 1, 54, 2);
    for (let x = 3; x < 54; x += 5) rect(g, PAL.outline, x, 3, 1, 5); // bars
    rect(g, PAL.outline, 2, 8, 3, 8);
    rect(g, PAL.outline, 51, 8, 3, 8);
    rect(g, PAL.steelDark, 3, 8, 1, 8);
    rect(g, PAL.steelDark, 52, 8, 1, 8);
  });
  for (let n = 0; n < 2; n++) {
    make(scene, K.flame(n), 10, 12, (g) => {
      const h = n === 0 ? 11 : 9;
      rect(g, PAL.terracotta, 3, 12 - h, 4, h);
      rect(g, PAL.terracotta, 2, 12 - h + 3, 6, h - 3);
      rect(g, PAL.honey, 3, 12 - h + 4, 4, h - 4);
      rect(g, PAL.lampGlow, 4, 12 - h + 6, 2, h - 6);
      if (n === 1) rect(g, PAL.honeyLight, 4, 1, 2, 3);
    });
  }

  // --- Snack: the taiyaki iron (two plates), and a finished fish cake ---
  make(scene, K.ironBottom, 44, 12, (g) => {
    rect(g, PAL.outline, 0, 2, 44, 10);
    rect(g, PAL.steelDark, 1, 3, 42, 8);
    rect(g, PAL.steel, 1, 3, 42, 1);
    rect(g, PAL.outline, 5, 4, 34, 5); // the fish-shaped hollow
    rect(g, PAL.walnutDark, 6, 5, 32, 3);
    rect(g, PAL.outline, 38, 5, 6, 1);
    rect(g, PAL.outline, 36, 0, 8, 2); // handle stub
    rect(g, PAL.walnut, 37, 0, 6, 1);
  });
  make(scene, K.ironTop, 44, 10, (g) => {
    rect(g, PAL.outline, 0, 0, 44, 10);
    rect(g, PAL.steel, 1, 1, 42, 8);
    rect(g, PAL.steelDark, 1, 7, 42, 2);
    rect(g, PAL.outline, 5, 3, 34, 4);
    rect(g, PAL.steelDark, 6, 4, 32, 2);
    rect(g, PAL.walnut, 0, 0, 6, 3); // handle
  });
  make(scene, K.taiyaki, 36, 16, (g) => {
    // A fish-shaped cake, drawn pale so it can be tinted from batter to golden-brown.
    rect(g, PAL.outline, 7, 2, 20, 12);
    rect(g, PAL.outline, 3, 4, 28, 8);
    rect(g, PAL.outline, 27, 5, 7, 6);
    rect(g, PAL.outline, 30, 2, 5, 12); // tail
    rect(g, PAL.cream, 8, 3, 18, 10);
    rect(g, PAL.cream, 4, 5, 26, 6);
    rect(g, PAL.cream, 28, 6, 5, 4);
    rect(g, PAL.cream, 31, 3, 3, 10);
    rect(g, PAL.creamShade, 8, 11, 18, 2); // underside
    rect(g, PAL.outline, 6, 6, 2, 2); // eye
    for (let y = 4; y < 12; y += 2) rect(g, PAL.creamShade, 14, y, 8, 1); // scales
  });

  // --- Tools and bits ---
  make(scene, K.whisk, 8, 24, (g) => {
    rect(g, PAL.outline, 3, 0, 2, 10);
    rect(g, PAL.steel, 3, 1, 1, 8);
    rect(g, PAL.outline, 1, 10, 6, 14);
    rect(g, PAL.steel, 2, 11, 1, 11);
    rect(g, PAL.steel, 5, 11, 1, 11);
    rect(g, PAL.steelDark, 3, 11, 2, 12);
  });
  make(scene, K.ladle, 10, 26, (g) => {
    rect(g, PAL.outline, 4, 0, 2, 17);
    rect(g, PAL.walnut, 4, 1, 1, 15);
    rect(g, PAL.outline, 0, 16, 10, 8);
    rect(g, PAL.steel, 1, 17, 8, 5);
    rect(g, PAL.steelDark, 1, 21, 8, 2);
  });
  make(scene, K.leaf, 7, 7, (g) => {
    rect(g, PAL.outline, 1, 1, 5, 5);
    rect(g, PAL.sage, 2, 1, 4, 4);
    rect(g, PAL.sageDark, 2, 4, 3, 1);
    rect(g, PAL.sage, 0, 3, 2, 2);
  });
  make(scene, K.grass, 5, 10, (g) => {
    rect(g, PAL.sage, 2, 0, 1, 10);
    rect(g, PAL.sageDark, 1, 3, 1, 7);
    rect(g, PAL.sage, 3, 4, 1, 6);
  });
  make(scene, K.grain, 3, 3, (g) => {
    rect(g, PAL.cream, 0, 0, 3, 2);
    rect(g, PAL.creamShade, 0, 2, 3, 1);
  });
}
