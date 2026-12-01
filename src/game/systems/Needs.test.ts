import { describe, expect, it } from 'vitest';
import { NEUTRAL_HUNGER, activityFactor, afterDrink, afterMeal, afterPetting, afterTreat, comfortFactor, foodDrive, tickNeeds } from './Needs';
import { TUNING } from '../tuning';

const cfg = TUNING.needs;

describe('needs over time', () => {
  it('a cat gets hungrier as the game is played, slowly: about a quarter of an hour from full to very hungry', () => {
    let n = { hunger: 0, happiness: 0.7 };
    for (let s = 0; s < 15 * 60; s++) n = tickNeeds(n, 1000, cfg);
    expect(n.hunger).toBeGreaterThan(0.85);
    expect(n.hunger).toBeLessThanOrEqual(1);
    let after5 = { hunger: 0, happiness: 0.7 };
    for (let s = 0; s < 5 * 60; s++) after5 = tickNeeds(after5, 1000, cfg);
    expect(after5.hunger).toBeLessThan(0.45); // five minutes in, he is nowhere near hungry
  });

  it('never goes past very hungry', () => {
    expect(tickNeeds({ hunger: 1, happiness: 0.5 }, 1e9, cfg).hunger).toBe(1);
  });

  it('happiness fades if he is left alone, but never below the floor', () => {
    let n = { hunger: 0.2, happiness: 0.9 };
    for (let s = 0; s < 3600; s++) n = tickNeeds(n, 1000, cfg);
    expect(n.happiness).toBe(cfg.happinessFloor);
    expect(n.happiness).toBeGreaterThan(0);
  });

  it('does not lift a cat who is already below the floor (it only stops him falling)', () => {
    expect(tickNeeds({ hunger: 0, happiness: 0.1 }, 60_000, cfg).happiness).toBe(0.1);
  });

  it('does nothing when no time passes', () => {
    const n = { hunger: 0.4, happiness: 0.6 };
    expect(tickNeeds(n, 0, cfg)).toEqual(n);
  });
});

describe('things that help', () => {
  const n = { hunger: 0.8, happiness: 0.4 };

  it('a meal relieves hunger and nothing else', () => {
    expect(afterMeal(n, cfg)).toEqual({ hunger: 0.8 - cfg.eatRelief, happiness: 0.4 });
    expect(afterMeal({ hunger: 0.1, happiness: 0.4 }, cfg).hunger).toBe(0);
  });

  it('a treat relieves some hunger and cheers him up', () => {
    const t = afterTreat(n, cfg);
    expect(t.hunger).toBeCloseTo(0.8 - cfg.treatRelief);
    expect(t.happiness).toBeCloseTo(0.4 + cfg.treatHappiness);
    expect(afterTreat({ hunger: 0, happiness: 0.98 }, cfg).happiness).toBe(1);
  });

  it('a drink cheers him a little', () => {
    expect(afterDrink(n, cfg).happiness).toBeCloseTo(0.4 + cfg.drinkHappiness);
  });

  it('petting makes him happier, more when it is more intense', () => {
    const gentle = afterPetting(n, 0.3, 10_000, cfg).happiness;
    const keen = afterPetting(n, 1, 10_000, cfg).happiness;
    expect(gentle).toBeGreaterThan(0.4);
    expect(keen).toBeGreaterThan(gentle);
    expect(afterPetting(n, 1, 1e9, cfg).happiness).toBe(1);
  });
});

describe('how needs shape behaviour (moods, not obligations)', () => {
  it('a hungry cat is less keen to wander than a full one, but never unwilling', () => {
    expect(activityFactor(0)).toBeGreaterThan(activityFactor(1));
    expect(activityFactor(1)).toBeGreaterThan(0.5);
    expect(activityFactor(0)).toBeLessThan(1.5);
    expect(activityFactor(NEUTRAL_HUNGER)).toBe(1); // unchanged at the usual starting hunger
  });

  it('a happy cat warms up to petting faster, a glum one a little slower, and neutral is exactly 1', () => {
    expect(comfortFactor(1)).toBeGreaterThan(comfortFactor(0));
    expect(comfortFactor(0.5)).toBe(1);
    expect(comfortFactor(0)).toBeGreaterThan(0.7);
  });

  it('the drive to find food only appears when he is getting hungry, and grows as he does', () => {
    expect(foodDrive(0, cfg)).toBe(0);
    expect(foodDrive(0.3, cfg)).toBe(0);
    expect(foodDrive(cfg.hungryAt, cfg)).toBeGreaterThan(0.2);
    expect(foodDrive(0.9, cfg)).toBeGreaterThan(foodDrive(cfg.hungryAt, cfg));
    expect(foodDrive(1, cfg)).toBe(1);
  });
});
