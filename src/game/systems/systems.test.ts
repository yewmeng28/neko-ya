import { describe, expect, it } from 'vitest';
import { facingToward } from './facing';
import { frameRectToWorld, hitLocalRect, hitWorldRect, rectContains, worldToFrame } from './hit';
import { ellipseOutlineRows } from '../art/shapes';
import { TUNING } from '../tuning';

describe('facingToward', () => {
  it('faces the side the target is on', () => {
    expect(facingToward(100, 150, -1, 4)).toBe(1);
    expect(facingToward(100, 50, 1, 4)).toBe(-1);
  });

  it('keeps the current facing for touches right over the cat', () => {
    expect(facingToward(100, 103, -1, 4)).toBe(-1);
    expect(facingToward(100, 97, 1, 4)).toBe(1);
  });
});

describe('cat hit areas', () => {
  it('pads the frame on every side', () => {
    expect(hitLocalRect(32, 8)).toEqual({ x: -8, y: -8, w: 48, h: 48 });
  });

  it('is much bigger than the cat, so touches need not be precise', () => {
    const r = hitWorldRect(180, 340, 2, 32, TUNING.hitPadding);
    expect(r.w).toBeGreaterThanOrEqual(64); // never smaller than a comfortable fingertip
    expect(r.h).toBeGreaterThanOrEqual(64);
  });

  it('is anchored at the feet (origin bottom-centre)', () => {
    const r = hitWorldRect(180, 340, 2, 32, 8);
    expect(r).toEqual({ x: 132, y: 260, w: 96, h: 96 });
    expect(rectContains(r, 180, 338)).toBe(true); // at his feet
    expect(rectContains(r, 180, 290)).toBe(true); // at his head
    expect(rectContains(r, 180, 200)).toBe(false); // well above him
    expect(rectContains(r, 100, 320)).toBe(false); // well to the side
  });
});

describe('world <-> frame coordinates', () => {
  it('maps a cat facing right at 2x', () => {
    // cat feet at (180, 340): frame centre-bottom (16, 32)
    expect(worldToFrame(180, 340, 180, 340, 2, 1, 32)).toEqual({ x: 16, y: 32 });
    expect(worldToFrame(200, 300, 180, 340, 2, 1, 32)).toEqual({ x: 26, y: 12 });
  });

  it('mirrors x when the cat faces left', () => {
    expect(worldToFrame(200, 300, 180, 340, 2, -1, 32)).toEqual({ x: 6, y: 12 });
  });

  it('frameRectToWorld agrees with worldToFrame for both facings', () => {
    const rect = { x: 12, y: 2, w: 16, h: 10 };
    for (const facing of [1, -1] as const) {
      const w = frameRectToWorld(rect, 180, 340, 2, facing, 32);
      // the centre of the world rect must map back to the centre of the frame rect
      const back = worldToFrame(w.x + w.w / 2, w.y + w.h / 2, 180, 340, 2, facing, 32);
      expect(back.x).toBeCloseTo(rect.x + rect.w / 2);
      expect(back.y).toBeCloseTo(rect.y + rect.h / 2);
    }
  });
});

describe('ellipseOutlineRows', () => {
  it('is a closed, left-right symmetric 1px outline', () => {
    const rows = ellipseOutlineRows(30, 9);
    expect(rows).toHaveLength(9);
    for (const row of rows) {
      expect(row).toHaveLength(30);
      expect(row).toBe([...row].reverse().join(''));
    }
    expect(rows[0]).toContain('#');
    expect(rows[8]).toContain('#');
    // The middle row has just the two ends set, so the ring is hollow.
    expect(rows[4].match(/#/g)?.length).toBeLessThanOrEqual(4);
  });
});
