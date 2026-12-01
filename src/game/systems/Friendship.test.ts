import { describe, expect, it } from 'vitest';
import { addFriendship, addPoints, heartsOf, MAX_HEARTS, maxPoints, trustOf } from './Friendship';
import { TUNING } from '../tuning';

const cfg = TUNING.friendship;

describe('friendship', () => {
  it('counts whole hearts and progress towards the next', () => {
    expect(heartsOf(0, cfg)).toEqual({ hearts: 0, progress: 0 });
    expect(heartsOf(cfg.pointsPerHeart / 2, cfg)).toEqual({ hearts: 0, progress: 0.5 });
    expect(heartsOf(cfg.pointsPerHeart * 2.25, cfg)).toEqual({ hearts: 2, progress: 0.25 });
  });

  it('tops out at five full hearts', () => {
    expect(heartsOf(maxPoints(cfg), cfg)).toEqual({ hearts: MAX_HEARTS, progress: 0 });
    expect(heartsOf(maxPoints(cfg) * 3, cfg).hearts).toBe(MAX_HEARTS);
    expect(heartsOf(-10, cfg).hearts).toBe(0);
  });

  it('turns hearts into trust from 0 to 1', () => {
    expect(trustOf(0, cfg)).toBe(0);
    expect(trustOf(maxPoints(cfg) / 2, cfg)).toBeCloseTo(0.5);
    expect(trustOf(maxPoints(cfg), cfg)).toBe(1);
    expect(trustOf(maxPoints(cfg) * 9, cfg)).toBe(1);
  });

  it('is earned by petting, faster when it is more intense', () => {
    const gentle = addFriendship(0, 0.3, 10_000, cfg);
    const keen = addFriendship(0, 1, 10_000, cfg);
    expect(gentle).toBeGreaterThan(0);
    expect(keen).toBeGreaterThan(gentle);
  });

  it('is not earned by barely touching', () => {
    expect(addFriendship(5, cfg.minIntensity - 0.01, 60_000, cfg)).toBe(5);
    expect(addFriendship(5, 0, 60_000, cfg)).toBe(5);
  });

  it('a gift of points (a treat) adds directly, and also stops at five hearts', () => {
    expect(addPoints(10, cfg.pointsPerHeart / 2, cfg)).toBe(10 + cfg.pointsPerHeart / 2);
    expect(addPoints(maxPoints(cfg) - 1, 50, cfg)).toBe(maxPoints(cfg));
  });

  it('cannot exceed five hearts', () => {
    expect(addFriendship(maxPoints(cfg) - 0.1, 1, 60_000, cfg)).toBe(maxPoints(cfg));
  });

  it('a first heart takes a minute or two of good petting: reachable, not instant', () => {
    let p = 0;
    let seconds = 0;
    while (heartsOf(p, cfg).hearts < 1) {
      p = addFriendship(p, 1, 1000, cfg);
      seconds++;
    }
    expect(seconds).toBeGreaterThan(30);
    expect(seconds).toBeLessThan(120);
  });
});
