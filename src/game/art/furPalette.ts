import { PAL } from './palette';

/** Cat colours. Pure (no Phaser), so it can be tested and used anywhere.  */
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
