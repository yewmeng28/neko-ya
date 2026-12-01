import { beforeEach, describe, expect, it } from 'vitest';
import { getCatState, resetCatStates } from './catState';
import { clampPan } from '../systems/zoom';

describe('cat state', () => {
  beforeEach(resetCatStates);

  it('is created from the defaults the first time', () => {
    const s = getCatState('mochi', { x: 180, y: 340, energy: 0.8 });
    expect(s).toEqual({ x: 180, y: 340, energy: 0.8, facing: 1, comfort: 0, friendship: 0, hunger: 0.3, happiness: 0.7 });
  });

  it('is the same object afterwards, so changes survive scene changes', () => {
    getCatState('mochi', { x: 180, y: 340, energy: 0.8 }).comfort = 0.7;
    // a later scene asks again, with different (ignored) defaults
    const again = getCatState('mochi', { x: 0, y: 0, energy: 0 });
    expect(again.comfort).toBe(0.7);
    expect(again.x).toBe(180);
  });

  it('keeps cats separate', () => {
    getCatState('mochi', { x: 1, y: 1, energy: 1 }).comfort = 0.5;
    expect(getCatState('yuki', { x: 2, y: 2, energy: 1 }).comfort).toBe(0);
  });
});

describe('clampPan', () => {
  it('leaves a centred cat alone', () => {
    expect(clampPan(180, 320, 3, 360, 640)).toEqual({ x: 180, y: 320 });
  });

  it('keeps the zoomed window inside the world for a cat near the walls', () => {
    // at 3x the camera sees 120 x 213 px, so its centre must stay 60 / 106.5 px from the edges
    expect(clampPan(40, 300, 3, 360, 640)).toEqual({ x: 60, y: 300 });
    expect(clampPan(350, 320, 3, 360, 640)).toEqual({ x: 300, y: 320 });
    expect(clampPan(180, 20, 3, 360, 640)).toEqual({ x: 180, y: 640 / 6 });
    expect(clampPan(180, 630, 3, 360, 640)).toEqual({ x: 180, y: 640 - 640 / 6 });
  });
});
