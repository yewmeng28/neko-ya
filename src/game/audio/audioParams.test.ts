import { describe, expect, it } from 'vitest';
import { busGain, clamp01, pickVariant, purrParams, purrSampleParams, PURR_THRESHOLD } from './audioParams';

describe('purrParams', () => {
  it('is silent below the threshold and for no petting', () => {
    expect(purrParams(0).gain).toBe(0);
    expect(purrParams(PURR_THRESHOLD / 2).gain).toBe(0);
    expect(purrParams(0).breathGain).toBe(0);
  });

  it('starts quiet and gets louder, brighter and deeper as intensity rises', () => {
    const soft = purrParams(0.25);
    const mid = purrParams(0.6);
    const strong = purrParams(1);
    expect(soft.gain).toBeGreaterThan(0);
    expect(soft.gain).toBeLessThan(0.15); // the first touch is a whisper
    expect(mid.gain).toBeGreaterThan(soft.gain);
    expect(strong.gain).toBeGreaterThan(mid.gain);
    expect(strong.cutoffHz).toBeGreaterThan(soft.cutoffHz);
    expect(strong.lfoDepth).toBeGreaterThan(soft.lfoDepth);
    expect(strong.breathGain).toBeGreaterThan(soft.breathGain);
  });

  it('stays in sensible ranges, including for out-of-range input', () => {
    for (const i of [-1, 0, 0.1, 0.5, 1, 5]) {
      const p = purrParams(i);
      expect(p.gain).toBeGreaterThanOrEqual(0);
      expect(p.gain).toBeLessThanOrEqual(0.5);
      expect(p.lfoHz).toBeGreaterThanOrEqual(22);
      expect(p.lfoHz).toBeLessThanOrEqual(27); // a real purr is about 25 Hz
      expect(p.lfoDepth).toBeLessThanOrEqual(1);
    }
    expect(purrParams(5)).toEqual(purrParams(1));
  });
});

describe('purrSampleParams: shaping a recorded purr', () => {
  it('is silent below the threshold', () => {
    expect(purrSampleParams(0).gain).toBe(0);
    expect(purrSampleParams(PURR_THRESHOLD / 2).gain).toBe(0);
  });

  it('gets louder, brighter and a little faster as he enjoys it more', () => {
    const soft = purrSampleParams(0.25);
    const strong = purrSampleParams(1);
    expect(soft.gain).toBeGreaterThan(0);
    expect(soft.gain).toBeLessThan(0.45); // the first touch is gentle
    expect(strong.gain).toBeGreaterThan(soft.gain);
    expect(strong.cutoffHz).toBeGreaterThan(soft.cutoffHz);
    expect(strong.rate).toBeGreaterThan(soft.rate);
  });

  it('keeps the speed change subtle, so it still sounds like the same real purr', () => {
    for (const i of [0.05, 0.3, 0.6, 1, 5]) {
      const r = purrSampleParams(i).rate;
      expect(r).toBeGreaterThanOrEqual(0.9);
      expect(r).toBeLessThanOrEqual(1.1);
    }
  });

  it('stays in range for out-of-range input', () => {
    expect(purrSampleParams(9)).toEqual(purrSampleParams(1));
    expect(purrSampleParams(-3).gain).toBe(0);
  });
});

describe('pickVariant', () => {
  it('never picks the same recording twice in a row, for any dice', () => {
    for (const count of [2, 3, 5]) {
      for (let last = 0; last < count; last++) {
        for (let r = 0; r < 1; r += 0.01) {
          const p = pickVariant(count, last, r);
          expect(p).not.toBe(last);
          expect(p).toBeGreaterThanOrEqual(0);
          expect(p).toBeLessThan(count);
        }
      }
    }
  });

  it('can pick every other recording', () => {
    const seen = new Set<number>();
    for (let r = 0; r < 1; r += 0.01) seen.add(pickVariant(4, 1, r));
    expect([...seen].sort()).toEqual([0, 2, 3]);
  });

  it('copes with one recording, none, and no previous pick', () => {
    expect(pickVariant(1, 0, 0.5)).toBe(0);
    expect(pickVariant(0, -1, 0.5)).toBe(0);
    const first = new Set<number>();
    for (let r = 0; r < 1; r += 0.01) first.add(pickVariant(3, -1, r));
    expect([...first].sort()).toEqual([0, 1, 2]);
  });
});

describe('bus gain', () => {
  it('follows the volume, clamped, and is zero when muted', () => {
    expect(busGain(0.5, false)).toBe(0.5);
    expect(busGain(2, false)).toBe(1);
    expect(busGain(-1, false)).toBe(0);
    expect(busGain(0.8, true)).toBe(0);
    expect(clamp01(0.3)).toBe(0.3);
  });
});
