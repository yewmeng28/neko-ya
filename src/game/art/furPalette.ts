import { PAL } from './palette';

/** Coat pattern overlaid on the shared 32x32 cat template during atlas build. */
export type CoatPattern = 'tabby' | 'calico' | 'tuxedo' | 'siamese' | 'tortie' | 'solid';

/**
 * A cat's colours. The fur ramp is required; the rest default to the shared look (cream chest and paws,
 * dark chocolate outline, dark eyes). A cat overrides them where that is what makes it readable or
 * distinctive: a black cat needs light eyes and a darker outline, a white cat a whiter chest.
 * Pink (nose, ears) and the mouth colours are shared by every cat.
 */
export interface FurPalette {
  base: number;
  light: number;
  dark: number;
  /** Muzzle, chest, belly and paws. */
  cream?: number;
  /** Eye colour. The 'shine' pixel stays cream. */
  eye?: number;
  /** Outline colour. */
  outline?: number;
  /** Optional coat pattern (defaults to classic tabby). */
  pattern?: CoatPattern;
}

/** Linearly blend two 24-bit RGB hex colours (`t` in 0..1). Pure. */
export function mixHex(a: number, b: number, t: number): number {
  const k = Math.min(1, Math.max(0, t));
  const r = Math.round(((a >> 16) & 255) * (1 - k) + ((b >> 16) & 255) * k);
  const g = Math.round(((a >> 8) & 255) * (1 - k) + ((b >> 8) & 255) * k);
  const bl = Math.round((a & 255) * (1 - k) + (b & 255) * k);
  return (r << 16) | (g << 8) | bl;
}

/** The colour for each character in the frame text (see art/frames.ts) for one cat. Pure, so it can be tested. */
export function catColours(fur: FurPalette): Record<string, number> {
  return {
    o: fur.outline ?? PAL.outline,
    b: fur.base,
    l: fur.light,
    d: fur.dark,
    c: fur.cream ?? PAL.cream,
    p: PAL.dustyPink,
    e: fur.eye ?? fur.outline ?? PAL.outline,
    h: PAL.cream,
    r: PAL.mouth,
    t: PAL.tongue,
  };
}

/**
 * Compute the final shaded RGB colour for one pixel of a cat frame: applies the cat's coat pattern
 * (calico patches, tuxedo coat, Siamese points, tortie dappling, solid or tabby) plus directional
 * top-left kissaten lighting and soft underbelly shading so every cat reads as plump and rounded.
 * Pure (no Phaser).
 */
export function shadeCatPixel(
  frame: string[],
  x: number,
  y: number,
  fur: FurPalette,
  colours: Record<string, number>,
): number | undefined {
  const ch = frame[y]?.[x];
  if (!ch || ch === '.') return undefined;

  const up = frame[y - 1]?.[x] ?? '.';
  const down = frame[y + 1]?.[x] ?? '.';
  const upLeft = frame[y - 1]?.[x - 1] ?? '.';

  // Eyes, shine, nose/ear pink, mouth, and outer silhouette keep their crisp colours.
  if (ch === 'o' || ch === 'e' || ch === 'h' || ch === 'p' || ch === 'r' || ch === 't') {
    return colours[ch];
  }

  const pattern = fur.pattern ?? 'tabby';

  // Cream muzzle, chest, belly & paws.
  if (ch === 'c') {
    let col = colours.c;
    if (pattern === 'siamese' && y <= 14) {
      col = mixHex(col, fur.dark, 0.55); // soft chocolate face point
    } else if (down === 'o' && up === 'c') {
      col = mixHex(col, PAL.creamShade, 0.35); // gentle underside rounding
    }
    return col;
  }

  // Coat fur ('b', 'l', 'd')
  let col = colours[ch];
  if (pattern === 'solid' || pattern === 'tuxedo') {
    if (ch === 'd') col = fur.base;
  } else if (pattern === 'calico') {
    col = 0xf5ebd6; // warm calico cream base
    const orangePatch = (x - 11) ** 2 + (y - 17) ** 2 < 32 || (x >= 18 && y <= 10);
    const darkPatch = (x - 20) ** 2 + (y - 18) ** 2 < 24 || (x <= 9 && y >= 18);
    if (darkPatch) col = 0x4d3528;
    else if (orangePatch) col = 0xdf8943;
  } else if (pattern === 'siamese') {
    const point = y <= 9 || x <= 8 || y >= 27;
    col = point ? fur.dark : ch === 'l' ? fur.light : fur.base;
  } else if (pattern === 'tortie') {
    const dapple = (x * 7 + y * 13) % 11;
    if (ch === 'd') col = fur.dark;
    else if (dapple < 3) col = fur.light;
    else col = fur.base;
  }

  // Directional 2.5D kissaten lighting (top-left sunlit rim, warm lower-contour shade).
  if (ch === 'b' || ch === 'l') {
    if (up === 'o' || upLeft === 'o') {
      col = mixHex(col, pattern === 'calico' ? PAL.creamWarm : fur.light, 0.45);
    } else if (down === 'o' && up !== 'o') {
      col = mixHex(col, fur.dark, 0.32);
    }
  }
  return col;
}
