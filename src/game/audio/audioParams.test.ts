import { describe, expect, it } from 'vitest';
import { busGain, clamp01, purrParams, PURR_THRESHOLD } from './audioParams';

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

describe('bus gain', () => {
  it('follows the volume, clamped, and is zero when muted', () => {
    expect(busGain(0.5, false)).toBe(0.5);
    expect(busGain(2, false)).toBe(1);
    expect(busGain(-1, false)).toBe(0);
    expect(busGain(0.8, true)).toBe(0);
    expect(clamp01(0.3)).toBe(0.3);
  });
});
