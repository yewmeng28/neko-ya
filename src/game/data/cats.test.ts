import { describe, expect, it } from 'vitest';
import { CATS, catDef, traitsFor } from './cats';
import { catColours } from '../art/furPalette';
import { contrast } from '../art/colour';
import { PAL } from '../art/palette';
import { OBSTACLES, WALK_BOUNDS } from './cafeLayout';
import { pointInRect } from '../systems/geometry';

describe('cat definitions', () => {
  it('has Mochi, Yuki and Kuro, with unique ids', () => {
    expect(CATS.map((c) => c.id)).toEqual(['mochi', 'yuki', 'kuro']);
    expect(new Set(CATS.map((c) => c.id)).size).toBe(CATS.length);
  });

  it('looks a cat up by id, and refuses unknown ones loudly', () => {
    expect(catDef('yuki').name).toBe('Yuki');
    expect(traitsFor('kuro')).toBe(catDef('kuro').traits);
    expect(() => catDef('nobody')).toThrow(/Unknown cat/);
  });

  it.each(CATS.map((c) => [c.id, c] as const))('%s has complete, sensible data', (_id, c) => {
    expect(c.name.length).toBeGreaterThan(0);
    expect(c.personality.length).toBeGreaterThan(10);
    expect(c.favourite.treat && c.favourite.toy && c.favourite.activity).toBeTruthy();
    const t = c.traits;
    expect(t.rollChancePerSec).toBeGreaterThanOrEqual(0);
    expect(t.rollChancePerSec).toBeLessThanOrEqual(1);
    for (const v of [t.comfortGain, t.activity, t.sleepiness]) {
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThanOrEqual(2.5);
    }
  });

  it('starts every cat somewhere he can stand, with room to spare between cats', () => {
    for (const c of CATS) {
      expect(pointInRect(WALK_BOUNDS, c.start.x, c.start.y), `${c.id} inside the walkable area`).toBe(true);
      for (const o of OBSTACLES) expect(pointInRect(o, c.start.x, c.start.y), `${c.id} clear of furniture`).toBe(false);
    }
    for (const a of CATS)
      for (const b of CATS) {
        if (a.id >= b.id) continue;
        expect(Math.hypot(a.start.x - b.start.x, a.start.y - b.start.y), `${a.id} and ${b.id} start apart`).toBeGreaterThan(70);
      }
  });

  it('gives the cats genuinely different personalities, in the directions the GDD describes', () => {
    const [mochi, yuki, kuro] = CATS.map((c) => c.traits);
    expect(mochi.rollChancePerSec).toBeGreaterThan(yuki.rollChancePerSec); // Mochi rolls over often; Yuki needs trust
    expect(yuki.comfortGain).toBeLessThan(mochi.comfortGain); // she warms up slowly
    expect(yuki.sleepiness).toBeGreaterThan(mochi.sleepiness); // she loves a nap
    expect(kuro.activity).toBeGreaterThan(mochi.activity); // he is curious and restless
    expect(kuro.activity).toBeGreaterThan(yuki.activity);
  });
});

describe('cat colours', () => {
  it('uses the shared look when a cat overrides nothing', () => {
    const c = catColours({ base: 1, light: 2, dark: 3 });
    expect(c).toMatchObject({ o: PAL.outline, b: 1, l: 2, d: 3, c: PAL.cream, e: PAL.outline, h: PAL.cream, p: PAL.dustyPink });
  });

  it('applies a cat\'s own overrides', () => {
    const c = catColours({ base: 1, light: 2, dark: 3, cream: 4, eye: 5, outline: 6 });
    expect(c).toMatchObject({ o: 6, c: 4, e: 5 });
  });

  it('eyes follow a custom outline unless they have their own colour', () => {
    expect(catColours({ base: 1, light: 2, dark: 3, outline: 6 }).e).toBe(6);
  });

  it('gives each cat a clearly different coat', () => {
    for (const a of CATS)
      for (const b of CATS) {
        if (a.id >= b.id) continue;
        expect(contrast(a.fur.base, b.fur.base), `${a.id} vs ${b.id} coat`).toBeGreaterThan(1.4);
      }
  });

  // These guard the real readability risks: a black cat's eyes vanishing into his fur, and any cat's
  // silhouette blurring into the floor.
  it.each(CATS.map((c) => [c.id, c] as const))('%s stays readable', (_id, c) => {
    const col = catColours(c.fur);
    expect(contrast(col.e, col.b), 'eyes against fur').toBeGreaterThan(3);
    expect(contrast(col.o, PAL.honey), 'outline against the floor').toBeGreaterThan(3);
    expect(contrast(col.d, col.b), 'markings against fur').toBeGreaterThan(1.15);
  });
});
