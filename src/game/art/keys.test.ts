import { describe, expect, it } from 'vitest';
import { TEX } from './keys';
import { PAL } from './palette';

describe('art registry', () => {
  it('has unique texture keys', () => {
    const values = Object.values(TEX);
    expect(new Set(values).size).toBe(values.length);
  });

  it('keeps palette colours unique and within 24-bit range', () => {
    const values = Object.values(PAL);
    expect(new Set(values).size).toBe(values.length);
    for (const v of values) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(0xffffff);
    }
  });
});
