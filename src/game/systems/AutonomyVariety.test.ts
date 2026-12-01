import { describe, expect, it } from 'vitest';
import { Autonomy, pickWaypoint, type AutonomyContext, type AutoOutput } from './Autonomy';
import { pointInRect } from './geometry';
import { CATS, NEUTRAL_TRAITS, type CatTraits } from '../data/cats';
import { OBSTACLES, WALK_BOUNDS } from '../data/cafeLayout';
import { TUNING } from '../tuning';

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
const STEP = 50;
const START = { x: 180, y: 340 };
const make = (traits: Partial<CatTraits>, seed = 1, start = START, delay = 0) =>
  new Autonomy(TUNING.autonomy, { ...NEUTRAL_TRAITS, ...traits }, layout, start, mulberry32(seed), TUNING.needs, delay);

const run = (a: Autonomy, ms: number, ctx?: AutonomyContext, t0 = 0): AutoOutput[] => {
  const outs: AutoOutput[] = [];
  for (let e = 0; e <= ms; e += STEP) outs.push(a.update(t0 + e, false, ctx));
  return outs;
};
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** The distinct speeds of each walk in a run (one per walk). */
const walkSpeeds = (outs: AutoOutput[]): number[] => {
  const speeds: number[] = [];
  outs.forEach((o, i) => {
    if (o.state === 'walk' && (i === 0 || outs[i - 1].state !== 'walk')) speeds.push(o.speed);
  });
  return speeds;
};

describe('pace: cats walk at different speeds', () => {
  it('a brisk cat covers ground faster than an unhurried one', () => {
    const topSpeed = (pace: number) => Math.max(...run(make({ pace }), 120_000).map((o) => o.speed));
    expect(topSpeed(1.5)).toBeGreaterThan(topSpeed(0.65) * 2);
  });

  it('a walk is never faster than his pace allows, and the position really moves at that speed', () => {
    const outs = run(make({ pace: 1.5 }), 120_000);
    for (let i = 1; i < outs.length; i++) {
      const d = Math.hypot(outs[i].x - outs[i - 1].x, outs[i].y - outs[i - 1].y);
      // (on the frame a walk ends he has just moved but is already sitting, so allow for the previous frame's speed)
      expect(d).toBeLessThanOrEqual((Math.max(outs[i].speed, outs[i - 1].speed) * STEP) / 1000 + 0.01);
    }
    expect(outs.some((o) => o.speed > 0)).toBe(true);
  });

  it('is exactly the standard pace for a cat with nothing special about him', () => {
    const speeds = walkSpeeds(run(make({}), 200_000));
    expect(speeds.length).toBeGreaterThan(0);
    for (const s of speeds) expect(s).toBe(TUNING.autonomy.walkSpeed);
  });

  it('each walk varies a little, by the amount he varies', () => {
    const speeds = walkSpeeds(run(make({ paceJitter: 0.25 }), 600_000));
    expect(new Set(speeds.map((s) => s.toFixed(3))).size).toBeGreaterThan(3);
    for (const s of speeds) {
      expect(s).toBeGreaterThanOrEqual(TUNING.autonomy.walkSpeed * 0.75 - 1e-9);
      expect(s).toBeLessThanOrEqual(TUNING.autonomy.walkSpeed * 1.25 + 1e-9);
    }
  });
});

describe('wandering style: cats take different paths', () => {
  it('a homebody never sets off further than his range in one walk', () => {
    const outs = run(make({ wanderRange: 90 }), 600_000);
    let from = { x: START.x, y: START.y };
    outs.forEach((o, i) => {
      if (o.state === 'walk' && o.target && (i === 0 || outs[i - 1].state !== 'walk')) {
        from = { x: outs[i - 1]?.x ?? START.x, y: outs[i - 1]?.y ?? START.y };
        expect(Math.hypot(o.target.x - from.x, o.target.y - from.y)).toBeLessThanOrEqual(90 + 1e-6);
      }
    });
    expect(walkSpeeds(outs).length).toBeGreaterThan(3);
  });

  it('a cat drawn to his favourite spot stays nearer to it than one who is not', () => {
    const home = { x: 90, y: 312 };
    const avgDistance = (homePull: number) => mean([1, 2, 3, 4].flatMap((seed) => run(make({ homePull }, seed, home), 600_000).map((o) => Math.hypot(o.x - home.x, o.y - home.y))));
    expect(avgDistance(0.9)).toBeLessThan(avgDistance(0) * 0.8);
  });

  it('keeps the destination clear of other cats and of where they are heading', () => {
    const others = [{ x: 250, y: 400 }, { x: 120, y: 520 }, { x: 300, y: 330 }];
    const targets = run(make({}, 5), 900_000, { hunger: 0.3, food: null, water: null, others })
      .filter((o) => o.target)
      .map((o) => o.target!);
    expect(targets.length).toBeGreaterThan(5);
    for (const t of targets) for (const o of others) expect(Math.hypot(t.x - o.x, t.y - o.y)).toBeGreaterThanOrEqual(TUNING.autonomy.avoidDist);
  });

  it('pickWaypoint with no style behaves as it always did', () => {
    const a = pickWaypoint(START, layout, 50, mulberry32(9));
    const b = pickWaypoint(START, layout, 50, mulberry32(9), 16, {});
    expect(a).toEqual(b);
  });

  it('still stays in the café and out of the furniture', () => {
    for (const traits of CATS.map((c) => c.traits)) {
      for (const o of run(make(traits, 3), 400_000)) {
        expect(pointInRect(WALK_BOUNDS, o.x, o.y)).toBe(true);
        for (const ob of OBSTACLES) expect(pointInRect(ob, o.x, o.y)).toBe(false);
      }
    }
  });
});

describe('sitting style and staggered starts', () => {
  it('a restless cat spends less time sitting between things than a placid one', () => {
    const sitShare = (sitScale: number) => mean([1, 2, 3].map((seed) => {
      const outs = run(make({ sitScale, activity: 0.0001, sleepiness: 0 }, seed), 300_000); // only sitting, so the length of sits shows
      return outs.filter((o) => o.state === 'sit').length / outs.length;
    }));
    // with nothing else to do he always sits; what changes is how often he gets round to deciding: check decisions instead
    expect(sitShare(0.6)).toBeGreaterThan(0.99);
    const decisions = (sitScale: number) => {
      const a = make({ sitScale, activity: 1.3 }, 2);
      return run(a, 300_000).filter((o, i, all) => i > 0 && o.state === 'walk' && all[i - 1].state !== 'walk').length;
    };
    expect(decisions(0.6)).toBeGreaterThan(decisions(1.5));
  });

  it('does not move until its start delay is up, so cats made together do not set off together', () => {
    const firstMove = (delay: number) => run(make({ activity: 1.6 }, 4, START, delay), 120_000).findIndex((o) => o.state !== 'sit') * STEP;
    expect(firstMove(0)).toBeGreaterThanOrEqual(0);
    expect(firstMove(6000)).toBeGreaterThanOrEqual(6000);
    expect(firstMove(6000)).toBeGreaterThan(firstMove(0));
  });

  it('three cats created at the same moment, with staggered delays, set off at different times', () => {
    const starts = CATS.map((c, i) => run(new Autonomy(TUNING.autonomy, c.traits, layout, c.start, mulberry32(10 + i), TUNING.needs, i * 2200), 120_000).findIndex((o) => o.state === 'walk') * STEP);
    expect(starts.every((s) => s >= 0)).toBe(true);
    expect(new Set(starts).size).toBe(3);
  });
});

describe('the actual cats move differently', () => {
  const stats = (traits: CatTraits, home: { x: number; y: number }) => {
    const all = [1, 2, 3, 4, 5].map((seed) => run(new Autonomy(TUNING.autonomy, traits, layout, home, mulberry32(seed), TUNING.needs), 900_000));
    const flat = all.flat();
    return {
      walkSpeed: mean(walkSpeeds(all[0].concat(all[1], all[2]))),
      walking: flat.filter((o) => o.state === 'walk').length / flat.length,
      roam: mean(flat.map((o) => Math.hypot(o.x - home.x, o.y - home.y))),
    };
  };
  const [mochi, yuki, kuro] = CATS.map((c) => stats(c.traits, c.start));

  it('Kuro is quicker than Mochi, who is quicker than Yuki', () => {
    expect(kuro.walkSpeed).toBeGreaterThan(mochi.walkSpeed);
    expect(mochi.walkSpeed).toBeGreaterThan(yuki.walkSpeed);
  });

  it('Kuro spends the most time on the move, and Yuki the least', () => {
    expect(kuro.walking).toBeGreaterThan(mochi.walking);
    expect(mochi.walking).toBeGreaterThan(yuki.walking);
  });

  it('Kuro roams widely; Yuki stays near her window', () => {
    expect(kuro.roam).toBeGreaterThan(yuki.roam * 1.5);
    expect(kuro.roam).toBeGreaterThan(mochi.roam);
  });
});
