import { describe, expect, it } from 'vitest';
import { Autonomy, pickWaypoint, pickWeighted, type AutoOutput } from './Autonomy';
import { pointInRect, segmentIntersectsRect } from './geometry';
import { MOCHI_START, OBSTACLES, WALK_BOUNDS } from '../data/cafeLayout';
import { NEUTRAL_TRAITS, type CatTraits } from '../data/cats';
import { TUNING } from '../tuning';

/** Small seeded generator so tests are deterministic. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const layout = { bounds: WALK_BOUNDS, obstacles: OBSTACLES };
const traits: CatTraits = { ...NEUTRAL_TRAITS, rollChancePerSec: 0.6, activity: 1.3, sleepiness: 0.8 };
const STEP = 50;

function make(seed: number, t: CatTraits = traits, energy?: number): Autonomy {
  const a = new Autonomy(TUNING.autonomy, t, layout, MOCHI_START, mulberry32(seed));
  if (energy !== undefined) a.energy = energy;
  return a;
}

/** Run for `ms`, recording every output. */
function run(a: Autonomy, t0: number, ms: number, busy = false): AutoOutput[] {
  const outs: AutoOutput[] = [];
  for (let e = 0; e <= ms; e += STEP) outs.push(a.update(t0 + e, busy));
  return outs;
}

describe('geometry', () => {
  const r = { x: 10, y: 10, w: 20, h: 20 };
  it('detects points and segments against a rectangle', () => {
    expect(pointInRect(r, 15, 15)).toBe(true);
    expect(pointInRect(r, 5, 15)).toBe(false);
    expect(segmentIntersectsRect(0, 20, 40, 20, r)).toBe(true); // straight through
    expect(segmentIntersectsRect(0, 0, 40, 5, r)).toBe(false); // passes above
    expect(segmentIntersectsRect(12, 12, 14, 14, r)).toBe(true); // entirely inside
    expect(segmentIntersectsRect(0, 0, 0, 40, r)).toBe(false); // vertical, left of it
  });
});

describe('pickWeighted', () => {
  it('follows the weights', () => {
    expect(pickWeighted([1, 1, 2], 0.1)).toBe(0);
    expect(pickWeighted([1, 1, 2], 0.3)).toBe(1);
    expect(pickWeighted([1, 1, 2], 0.9)).toBe(2);
    expect(pickWeighted([0, 0, 0], 0.5)).toBe(0);
  });
});

describe('pickWaypoint', () => {
  it('only picks reachable, unobstructed spots inside the walkable area', () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 300; i++) {
      const wp = pickWaypoint(MOCHI_START, layout, 50, rng);
      if (!wp) continue;
      expect(pointInRect(WALK_BOUNDS, wp.x, wp.y)).toBe(true);
      expect(Math.hypot(wp.x - MOCHI_START.x, wp.y - MOCHI_START.y)).toBeGreaterThanOrEqual(50);
      for (const o of OBSTACLES) {
        expect(pointInRect(o, wp.x, wp.y)).toBe(false);
        expect(segmentIntersectsRect(MOCHI_START.x, MOCHI_START.y, wp.x, wp.y, o)).toBe(false);
      }
    }
  });
});

describe('Autonomy', () => {
  it('starts out sitting and then wanders about the café', () => {
    const outs = run(make(1), 0, 120_000);
    expect(outs[0].state).toBe('sit');
    expect(outs.some((o) => o.state === 'walk')).toBe(true);
    const moved = outs.some((o) => Math.hypot(o.x - MOCHI_START.x, o.y - MOCHI_START.y) > 30);
    expect(moved).toBe(true);
  });

  it('stays in the walkable area and never stands in or walks through furniture', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      for (const o of run(make(seed), 0, 300_000)) {
        expect(pointInRect(WALK_BOUNDS, o.x, o.y)).toBe(true);
        for (const ob of OBSTACLES) expect(pointInRect(ob, o.x, o.y)).toBe(false);
      }
    }
  });

  it('faces the way he is walking', () => {
    const a = make(3);
    let prev = a.update(0, false);
    let checked = 0;
    for (let t = STEP; t < 200_000 && checked < 50; t += STEP) {
      const o = a.update(t, false);
      const dx = o.x - prev.x;
      if (o.state === 'walk' && Math.abs(dx) > 0.2) {
        expect(o.facing).toBe(dx > 0 ? 1 : -1);
        checked++;
      }
      prev = o;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('walks at the configured speed', () => {
    const outs = run(make(2), 0, 120_000);
    for (let i = 1; i < outs.length; i++) {
      const d = Math.hypot(outs[i].x - outs[i - 1].x, outs[i].y - outs[i - 1].y);
      expect(d).toBeLessThanOrEqual((TUNING.autonomy.walkSpeed * STEP) / 1000 + 0.01);
    }
  });

  it('naps, and a nap restores his energy', () => {
    const outs = run(make(4, traits, 0.15), 0, 120_000); // very tired
    const sleepIdx = outs.findIndex((o) => o.state === 'sleep');
    expect(sleepIdx).toBeGreaterThanOrEqual(0);
    const during = outs.filter((o) => o.state === 'sleep');
    expect(during[during.length - 1].energy).toBeGreaterThan(during[0].energy);
  });

  it('walking tires him out', () => {
    const outs = run(make(5, { ...traits, sleepiness: 0 }), 0, 60_000);
    expect(outs[outs.length - 1].energy).toBeLessThan(TUNING.autonomy.startEnergy);
  });

  it('a tired cat is far more likely to nap than a rested one', () => {
    const napsFor = (energy: number) => {
      let naps = 0;
      for (let seed = 1; seed <= 30; seed++) {
        const a = make(seed, traits, energy);
        // freeze energy so only the first decision matters
        const first = run(a, 0, TUNING.autonomy.sitMaxMs + 500).find((o) => o.state !== 'sit');
        if (first?.state === 'sleep') naps++;
      }
      return naps;
    };
    expect(napsFor(0.15)).toBeGreaterThan(napsFor(0.95));
  });

  it('a cat with no appetite for wandering never walks', () => {
    const couch: CatTraits = { ...traits, activity: 0 };
    const outs = run(make(6, couch), 0, 200_000);
    expect(outs.every((o) => o.state !== 'walk')).toBe(true);
  });

  it('stops and stays put the moment he is touched', () => {
    const a = make(1);
    const outs = run(a, 0, 120_000);
    const walkAt = outs.findIndex((o) => o.state === 'walk');
    expect(walkAt).toBeGreaterThanOrEqual(0);
    const t = walkAt * STEP;
    const touched = a.update(t + STEP, true);
    expect(touched.state).toBe('sit');
    const after = run(a, t + 2 * STEP, 5000, true);
    expect(after.every((o) => o.x === touched.x && o.y === touched.y && o.state === 'sit')).toBe(true);
  });

  it('wakes up when touched, and stays put briefly before resuming his routine', () => {
    const a = make(4, traits, 0.15);
    const outs = run(a, 0, 120_000);
    const sleepAt = outs.findIndex((o) => o.state === 'sleep');
    expect(sleepAt).toBeGreaterThanOrEqual(0);
    const t = sleepAt * STEP;
    expect(a.update(t + STEP, true).state).toBe('sit'); // woken
    const grace = run(a, t + 2 * STEP, TUNING.autonomy.busyGraceMs - 300, false);
    expect(grace.every((o) => o.state === 'sit')).toBe(true); // still settling
  });
});
